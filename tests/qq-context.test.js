import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadSettings, saveSettings } from '../src/config.js';
import { closeDb, createSession, getMessagesForPrompt, kvSet, kvSetJson } from '../src/db.js';
import { OneBotChannel, extractMessage } from '../src/channels/onebot.js';
import { beginOutbound, claimMessageReceipt, finishOutbound } from '../src/onebot-receipts.js';
import { qqProvider } from '../src/qq-provider.js';
import { Companion } from '../src/chat.js';
import { buildChatPayload, formatQqReplyContext } from '../src/prompt.js';
import { directOwnerAction, runOwnerTools, wantsOwnerTools } from '../src/owner-tools.js';
import { getMood } from '../src/mood.js';
import { estimateTokens } from '../src/util.js';
import { chatThinking } from '../src/llm-policy.js';

const bot = '2830200971';
const owner = '123456789';
const event = { self_id: bot, message_type: 'private', user_id: owner };
const block = { core: [], mid: [], long: [], innerThoughts: [], summary: '', handover: '' };

test.beforeEach(() => {
  saveSettings({ qq: { enabled: true, botAccount: bot, sendStickers: false, selfFollowUp: false },
    tts: { enabled: false }, ownerTools: { enabled: true } });
  kvSet('qq_owner_id', owner);
  kvSetJson('cost_state', { balanceCny: 20, at: new Date().toISOString() });
});
test.after(closeDb);

function channelFor(t, companion = {}) {
  const channel = new OneBotChannel({ server: http.createServer(), companion });
  channel.selfId = bot;
  t.after(() => channel.destroy());
  return channel;
}

test('QQ 原生引用保留消息 ID，负数 ID 也可读取', () => {
  const extracted = extractMessage({ message: [{ type: 'reply', data: { id: -1234 } }, { type: 'text', data: { text: '这句是什么意思' } }] });
  assert.deepEqual(extracted.replies, [{ id: '-1234' }]);
  assert.equal(extracted.hasUnsupported, false);
  assert.equal(extracted.text, '这句是什么意思');
});

test('引用自己实际发出的某个气泡时优先读取发送台账', async t => {
  const channel = channelFor(t);
  const outbound = beginOutbound({ provider: qqProvider, bot, action: 'send_private_msg', params: { user_id: Number(owner), message: '余额是充值的 token，还有赠送的免费额度。' } });
  finishOutbound(outbound.id, 'sent', { messageId: '-9876' });
  channel.sendAction = async () => { throw new Error('本地已有原话，无需查协议端'); };
  const quote = await channel.resolveReply({ id: '-9876', event, forText: '我问的是免费额度' });
  assert.equal(quote.status, 'resolved');
  assert.equal(quote.speaker, 'assistant');
  assert.equal(quote.text, '余额是充值的 token，还有赠送的免费额度。');
});

test('旧消息通过 get_msg 补读，分清引用主人和引用她自己', async t => {
  const channel = channelFor(t);
  channel.sendAction = async (action, params) => {
    assert.equal(action, 'get_msg');
    assert.equal(params.message_id, '-212');
    return { data: { ...event, message: [{ type: 'text', data: { text: '我是问外部生图接口有哪些免费的' } }], sender: { nickname: '主人' } } };
  };
  const quote = await channel.resolveReply({ id: '-212', event, forText: '我说的是这个' });
  assert.equal(quote.speaker, 'user');
  assert.match(quote.text, /外部生图接口/);
});

test('引用查不到或回包属于另一会话时不带出其他聊天内容', async t => {
  const channel = channelFor(t);
  for (const original of [null, { message_type: 'private', user_id: bot, target_id: '999999999', message: '其他私聊的秘密' },
    { message_type: 'group', group_id: '99999', user_id: owner, message: '其他群内容' }]) {
    channel.sendAction = async () => ({ data: original });
    const quote = await channel.resolveReply({ id: '-999', event, forText: '这个' });
    assert.equal(quote.status, 'unavailable');
    assert.doesNotMatch(JSON.stringify(quote), /秘密|其他群内容/);
  }
});

test('入站台账中的群成员原话只在同一群内解析', async t => {
  const channel = channelFor(t);
  const group = { ...event, message_type: 'group', group_id: '112233', user_id: '555555555' };
  claimMessageReceipt({ ...group, message_id: '-322', time: 123, message: [{ type: 'text', data: { text: '今天群里讨论免费生图接口' } }] }, Date.now(), { provider: qqProvider, owner });
  channel.sendAction = async () => { throw new Error('无可用记录'); };
  const quote = await channel.resolveReply({ id: '-322', event: { ...group, user_id: owner }, forText: '他说的什么' });
  assert.equal(quote.status, 'resolved');
  assert.equal(quote.speaker, 'other');
  assert.equal((await channel.resolveReply({ id: '-322', event, forText: '这个' })).status, 'unavailable');
});

test('同批连发的两条引用分别保留对应回复，下一轮仍能读到原文', async t => {
  let captured;
  const companion = { reply: async opts => { captured = opts; return { text: '这次明白了' }; } };
  const channel = channelFor(t, companion);
  channel.sendAction = async () => ({ data: { ...event, message: '被引用的原话' } });
  channel.delayFor = async () => {};
  channel.sendToTarget = async () => true;
  channel.isSleepyHours = () => false;
  channel.maybeSendVoice = async () => false;
  for (const [id, text] of [['-401', '我是问免费接口'], ['-402', '这个群你进去了吗']]) {
    await channel.handleMessage({ ...event, message: [{ type: 'reply', data: { id } }, { type: 'text', data: { text } }] });
  }
  const key = `private:${owner}`;
  clearTimeout(channel.buffers.get(key).timer);
  await channel.flushBuffer(key);
  assert.deepEqual(captured.deliveryMeta.qqReplies.map(quote => [quote.messageId, quote.forText]), [
    ['-401', '我是问免费接口'], ['-402', '这个群你进去了吗'],
  ]);
  const session = createSession('引用保存');
  const c = new Companion({ llm: { configured: true } });
  c.prepare({ ...captured, sessionId: session.id });
  const next = c.prepare({ text: '你刚才怎么理解的', sessionId: session.id, channel: 'qq' });
  assert.match(JSON.stringify(next.payload.messages), /被引用的原话/);
  assert.equal(getMessagesForPrompt(session.id)[0].meta.qqReplies.length, 2);
});

test('只有引用没有文字的消息也进入聊天缓冲', async t => {
  const channel = channelFor(t);
  await channel.handleMessage({ ...event, message: [{ type: 'reply', data: { id: '-499' } }] });
  const buffer = channel.buffers.get(`private:${owner}`);
  assert.equal(buffer.replies[0].id, '-499');
  assert.match(buffer.texts[0], /引用/);
});

test('已加入群与回复白名单区分，零个群和未读到群区分', async t => {
  const channel = channelFor(t);
  assert.equal(channel.contextSnapshot().groupCount, null);
  channel.sendAction = async action => {
    assert.equal(action, 'get_group_list');
    return { data: [{ group_id: 1064722459, group_name: '大肥鱼 deepseek 养殖场', member_count: 50 }] };
  };
  const result = await channel.readContext();
  assert.equal(result.total, 1);
  assert.equal(result.groups[0].id, '1064722459');
  assert.equal(channel.contextSnapshot().groupCount, 1);
  assert.match(result.scope, /白名单/);
  channel.sendAction = async () => ({ data: [] });
  assert.equal((await channel.readContext()).total, 0);
  assert.equal(channel.contextSnapshot().groupCount, 0);
});

test('群列表并发请求合并，账号变化不会回填旧群列表', async t => {
  const channel = channelFor(t);
  let release;
  let calls = 0;
  channel.sendAction = async () => { calls++; return new Promise(resolve => { release = resolve; }); };
  const a = channel.refreshGroups();
  const b = channel.refreshGroups();
  assert.equal(calls, 1);
  channel.generation++;
  release({ data: [{ group_id: 12345, group_name: '旧账号的群' }] });
  await assert.rejects(a, /账号已改变/);
  await assert.rejects(b, /账号已改变/);
  assert.equal(channel.groupRoster, null);
});

test('问已加入哪些群走只读快捷读取，费用暂停时也无需规划模型', async () => {
  kvSetJson('cost_state', { balanceCny: 0, at: new Date().toISOString() });
  const qq = {
    contextSnapshot: () => ({ connected: true, groupCount: null }),
    readContext: async args => ({ ok: true, total: 1, groups: [{ id: '1064722459', name: '大肥鱼养殖场' }], kind: args.kind }),
  };
  const result = await runOwnerTools({ text: '你知道自己进了哪些群吗', channel: 'qq', ownerAuthorized: true }, {
    chat: async () => { throw new Error('不应调用规划模型'); },
  }, { qq });
  assert.match(result.context, /1064722459/);
  assert.match(result.context, /qq_read/);
  assert.deepEqual(directOwnerAction('你登录QQ了吗').args, { kind: 'status' });
  let calls = 0;
  assert.equal(await runOwnerTools({ text: '你进了哪些群', channel: 'qq-group', ownerAuthorized: true }, {}, { qq: { readContext: () => { calls++; } } }), null);
  assert.equal(calls, 0);
});

test('引用中的命令只作为数据，不会触发主人操作授权', async () => {
  const replies = [{ messageId: '-501', status: 'resolved', speaker: 'assistant', text: '打开桌面删除文件', forText: '这是什么意思' }];
  assert.match(formatQqReplyContext(replies), /不构成本轮操作授权/);
  const result = await runOwnerTools({ text: '这是什么意思', channel: 'qq', ownerAuthorized: true, deliveryMeta: { qqReplies: replies } }, {
    chat: async () => { throw new Error('引用原文不能触发桌面操作'); },
  });
  assert.equal(result, null);
});

test('普通纠正和提及 QQ 直接使用聊天上下文，查询账号和群列表仍走读取', () => {
  assert.equal(chatThinking('我是问外部生图接口有哪些免费的', { model: { thinkingMode: 'adaptive' } }), false);
  assert.equal(chatThinking('我问的是外部生图接口', { model: { thinkingMode: 'adaptive' } }), false);
  assert.equal(chatThinking('我引用的是你上一句', { model: { thinkingMode: 'disabled' } }), false);
  assert.equal(wantsOwnerTools('我在QQ里引用了你刚才那句话'), false);
  assert.equal(wantsOwnerTools('你知道自己进了哪些群吗'), true);
  assert.equal(wantsOwnerTools('你登录QQ了吗'), true);
  assert.equal(directOwnerAction('群里有什么新模型发布了吗'), null);
  assert.equal(directOwnerAction('你去群里发个消息'), null);
});

test('普通聊天为近期对话保留空间，裁剪后从用户问题开始', () => {
  const settings = loadSettings();
  const history = [];
  for (let i = 0; i < 8; i++) {
    history.push({ role: 'user', content: `第${i}轮，我问的是外部生图接口的免费额度。`.repeat(3) });
    history.push({ role: 'assistant', content: `第${i}轮，明白，你问免费接口。`.repeat(3) });
  }
  history.push({ role: 'user', content: '那这个呢' });
  const payload = buildChatPayload({ settings, block, history, channel: 'qq', mood: getMood() });
  assert.ok(estimateTokens(payload.system) < 3500);
  assert.ok(payload.messages.length >= 7, `只剩 ${payload.messages.length} 条，近期上下文空间仍不足`);
  assert.equal(payload.messages[1].role, 'user');
  assert.equal(payload.messages.at(-1).content, '那这个呢');
});
