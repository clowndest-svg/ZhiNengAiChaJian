import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { saveSettings } from '../src/config.js';
import { closeDb, kvSet, kvSetJson } from '../src/db.js';
import { OneBotChannel } from '../src/channels/onebot.js';
import { Companion, parseStickerHint } from '../src/chat.js';
import { beginOutbound, claimMessageReceipt, finishOutbound, recentQqReplyMessages } from '../src/onebot-receipts.js';
import { qqProvider } from '../src/qq-provider.js';

const bot = '2830200971';
const owner = '123456789';
const privateTarget = { type: 'private', userId: owner };
const event = (id, text, extra = {}) => ({ self_id: bot, message_type: 'private', user_id: owner,
  message_id: id, message: [{ type: 'text', data: { text } }], ...extra });

test.beforeEach(() => {
  saveSettings({ qq: { enabled: true, botAccount: bot, sendStickers: false, selfFollowUp: false },
    ownerTools: { enabled: true }, tts: { enabled: false }, search: { enabled: false } });
  kvSet('qq_owner_id', owner);
  kvSetJson('cost_state', { balanceCny: 20, at: new Date().toISOString() });
});
test.after(closeDb);

function channelFor(t, companion = {}) {
  const channel = new OneBotChannel({ server: http.createServer(), companion });
  channel.selfId = bot;
  channel.delayFor = async () => {};
  channel.betweenBubbles = async () => {};
  channel.isSleepyHours = () => false;
  channel.maybeSendVoice = async () => false;
  t.after(() => channel.destroy());
  return channel;
}

test('选择引用与表情、语音标记一起解析，正文保持干净', () => {
  assert.deepEqual(parseStickerHint('我接你前面那句。[[reply:q2]][[voice]]'), {
    text: '我接你前面那句。', hint: null, voice: true, replyTo: 'q2',
  });
  assert.equal(parseStickerHint('嗯。[[reply:q1]][[reply:q2]]').replyTo, 'q1');
  assert.equal(parseStickerHint('嗯。[[reply:999999]]').text, '嗯。');
  assert.equal(parseStickerHint('嗯。[[reply:999999]]').replyTo, undefined);
});

test('候选消息仅来自同一账号与会话，包含自己实际发送的消息', t => {
  for (const message of [event('-101', '当前私聊'), event('-102', '另一个私聊', { user_id: '999999999' }),
    event('-103', '别的群', { message_type: 'group', group_id: '11111' }), event('-104', '另一账号', { self_id: '1234567890' })]) {
    claimMessageReceipt(message, Date.now(), { provider: qqProvider, owner });
  }
  const outgoing = beginOutbound({ provider: qqProvider, bot, action: 'send_private_msg', params: { user_id: owner, message: '我自己发的那句' } });
  finishOutbound(outgoing.id, 'sent', { messageId: '-105' });
  const messages = recentQqReplyMessages({ provider: qqProvider, bot, target: privateTarget });
  assert.ok(messages.some(message => message.id === '-101'));
  assert.ok(messages.some(message => message.id === '-105' && message.speaker === 'assistant'));
  assert.ok(messages.every(message => !['-102', '-103', '-104'].includes(message.id)));
  const channel = channelFor(t);
  const choices = channel.replyCandidates({ target: privateTarget, inboundMessages: [{ id: '-200', text: '本轮消息', speaker: 'user' }] });
  assert.equal(choices[0].id, '-200');
  assert.equal(choices[0].ref, 'q1');
  assert.ok(choices.length <= 6);
  assert.ok(choices.every(choice => choice.text.length <= 80));
});

test('私聊与群聊发送原生 reply 段，语音也可附带引用', async t => {
  const channel = channelFor(t);
  const calls = [];
  channel.sendAction = async (action, params) => { calls.push({ action, params }); return { data: { message_id: 1 } }; };
  await channel.sendToTarget(privateTarget, '接这句', { replyTo: '-123' });
  await channel.sendToTarget({ type: 'group', groupId: '1064722459' }, '群里接这句', { replyTo: '-124' });
  await channel.sendRecordToTarget(privateTarget, 'test.wav', { replyTo: '-125' });
  assert.equal(calls[0].action, 'send_private_msg');
  assert.equal(calls[1].action, 'send_group_msg');
  assert.deepEqual(calls.map(call => call.params.message[0]), ['-123', '-124', '-125'].map(id => ({ type: 'reply', data: { id } })));
  assert.equal(calls[2].params.message[1].type, 'record');
});

test('模型在一次正常聊天请求中自主选择引用，长回复只在首个气泡引用', async t => {
  let modelCalls = 0;
  const companion = new Companion({ llm: { configured: true, chat: async (messages, options) => {
    modelCalls++;
    assert.equal(options.kind, 'chat');
    const last = messages.at(-1).content;
    assert.match(last, /本轮可选择引用回复/);
    assert.match(last, /q1/);
    assert.match(last, /可以自己决定是否引用/);
    return { content: '这句我看明白了。\n\n接着说下一件。[[reply:q1]]', usage: { prompt: 200, completion: 30 } };
  } } });
  const channel = channelFor(t, companion);
  const calls = [];
  channel.sendAction = async (action, params) => { calls.push(params.message); return { data: { message_id: calls.length } }; };
  await channel.handleMessage(event('-300', '我想聊刚才那件事'));
  const key = `private:${owner}`;
  clearTimeout(channel.buffers.get(key).timer);
  await channel.flushBuffer(key);
  assert.equal(modelCalls, 1);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0][0], { type: 'reply', data: { id: '-300' } });
  assert.equal(calls[1][0].type, 'text');
  assert.doesNotMatch(JSON.stringify(calls), /\[\[reply/);
});

test('选择更早的一句、不引用、虚构编号都按模型结果正确处理', async t => {
  for (const reference of ['q2', null, 'q99']) {
    let selectedMessage;
    const channel = channelFor(t, { reply: async opts => {
      assert.equal(opts.deliveryMeta.qqReplyCandidates[1].id, '-402');
      return { text: '明白了', replyTo: reference };
    } });
    channel.sendAction = async (_, params) => { selectedMessage = params.message; return { data: { message_id: 1 } }; };
    channel.buffers.set('private:selection', {
      target: privateTarget, texts: ['前一句', '后一句'], images: [], voices: [], guest: false,
      inboundMessages: [{ id: '-402', text: '前一句' }, { id: '-401', text: '后一句' }],
    });
    await channel.flushBuffer('private:selection');
    assert.equal(selectedMessage[0].type, reference === 'q2' ? 'reply' : 'text');
    if (reference === 'q2') assert.equal(selectedMessage[0].data.id, '-402');
  }
});

test('引用目标被撤回时发送普通正文，投递状态未知时停止重发', async t => {
  const channel = channelFor(t);
  let calls = 0;
  channel.sendAction = async (_, params) => {
    calls++;
    if (calls === 1) throw new Error('reply message not found');
    assert.equal(params.message[0].type, 'text');
    return { data: { message_id: 'confirmed' } };
  };
  const delivered = await channel.sendToTarget(privateTarget, '正文还在', { replyTo: '-500' });
  assert.equal(delivered.replyFallback, true);
  assert.equal(calls, 2);
  calls = 0;
  channel.sendAction = async () => { calls++; throw Object.assign(new Error('reply delivery unknown'), { code: 'DELIVERY_UNKNOWN' }); };
  await assert.rejects(channel.sendToTarget(privateTarget, '正文', { replyTo: '-501' }), { code: 'DELIVERY_UNKNOWN' });
  assert.equal(calls, 1);
});
