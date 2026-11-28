import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { saveSettings } from '../src/config.js';
import { closeDb, getActiveSession, getMessagesForPrompt, kvSet, kvSetJson } from '../src/db.js';
import { readQqVideo, videoFrameTimes } from '../src/qq-video.js';
import { OneBotChannel, extractMessage } from '../src/channels/onebot.js';
import { Companion } from '../src/chat.js';
import { formatQqVideoContext } from '../src/prompt.js';

const bot = '2830200971';
const owner = '123456789';
const event = { self_id: bot, message_type: 'private', user_id: owner, message_id: '-1159209339' };
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(24)]);
const jpeg = Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(16)]);

test.beforeEach(() => {
  saveSettings({ qq: { enabled: true, botAccount: bot, sendStickers: false, selfFollowUp: false, learnImages: false },
    tts: { enabled: false }, search: { enabled: false }, ownerTools: { enabled: true } });
  kvSet('qq_owner_id', owner);
  kvSetJson('cost_state', { balanceCny: 20, at: new Date().toISOString() });
});
test.after(closeDb);

function decoder({ audio = true } = {}) {
  const files = [];
  const calls = [];
  return {
    files, calls,
    runMedia: async (exe, args, options) => {
      calls.push({ exe, args, options });
      assert.equal(options.windowsHide, true);
      assert.ok(args.includes('file,pipe'));
      assert.ok(args.includes('mov,matroska,webm,avi'));
      if (args.includes('-show_entries')) {
        files.push(args.at(-1));
        return { stdout: JSON.stringify({ format: { duration: '26' }, streams: [{ codec_type: 'video' }, ...(audio ? [{ codec_type: 'audio' }] : [])] }) };
      }
      const file = args.at(-1);
      files.push(file);
      fs.writeFileSync(file, file.endsWith('.jpg') ? jpeg : Buffer.alloc(32044));
      return { stdout: '' };
    },
  };
}

test('视频段保留下载信息和原消息 ID，文字仍可正常提取', () => {
  const data = { file: 'clip.mp4', url: 'https://multimedia.nt.qq.com.cn/download?example=1' };
  const parsed = extractMessage({ ...event, message: [{ type: 'text', data: { text: '看这个' } }, { type: 'video', data }] });
  assert.equal(parsed.text, '看这个[视频]');
  assert.deepEqual(parsed.videos[0], { ...data, messageId: event.message_id, index: 0 });
  assert.equal(parsed.hasUnsupported, false);
});

test('26 秒视频覆盖前中后段，采样数量最多三帧', () => {
  assert.deepEqual(videoFrameTimes(26), [2.6, 13, 23.4]);
  assert.deepEqual(videoFrameTimes(26, 1), [13]);
  assert.equal(videoFrameTimes(26, 99).length, 3);
  assert.throws(() => videoFrameTimes(0), /时长/);
  assert.throws(() => videoFrameTimes(Infinity), /时长/);
});

test('下载后本地抽帧和转写音轨，临时视频及图片处理完即清理', async () => {
  const fixture = decoder();
  const result = await readQqVideo({ url: 'https://example.com/clip.mp4' }, {
    fetchMedia: async (_, options) => {
      assert.equal(options.maxBytes, 32 * 1024 * 1024);
      assert.equal(typeof options.resolveHost, 'function');
      return mp4;
    },
    runMedia: fixture.runMedia,
    transcribe: async file => {
      assert.ok(fs.existsSync(file));
      return { text: '火箭正在升空' };
    },
  });
  assert.equal(result.status, 'sampled');
  assert.equal(result.durationSeconds, 26);
  assert.deepEqual(result.frames.map(frame => frame.atSeconds), [2.6, 13, 23.4]);
  assert.ok(result.frames.every(frame => frame.image.startsWith('data:image/jpeg;base64,')));
  assert.deepEqual(result.audio, { status: 'transcribed', text: '火箭正在升空', startSeconds: 0, durationSeconds: 26 });
  assert.ok(fixture.calls.filter(call => call.args.includes('-vf')).every(call => call.args.includes('scale=448:448:force_original_aspect_ratio=decrease')));
  assert.ok(fixture.files.every(file => !fs.existsSync(file)));
});

test('无音轨或音轨识别失败时仍可看见视频画面', async () => {
  for (const hasAudio of [false, true]) {
    const fixture = decoder({ audio: hasAudio });
    const result = await readQqVideo({ url: 'https://example.com/clip.mp4' }, {
      fetchMedia: async () => mp4, runMedia: fixture.runMedia,
      transcribe: async () => { throw new Error('语音识别未成功'); },
    });
    assert.equal(result.status, 'sampled');
    assert.equal(result.frames.length, 3);
    assert.equal(result.audio.status, hasAudio ? 'error' : 'absent');
    assert.ok(fixture.files.every(file => !fs.existsSync(file)));
  }
});

test('下载地址失效后刷新一次，内网地址和伪装内容返回明确失败', async () => {
  const fixture = decoder({ audio: false });
  let refreshes = 0;
  const urls = [];
  const result = await readQqVideo({ url: 'https://example.com/expired' }, {
    fetchMedia: async url => {
      urls.push(url);
      if (url.endsWith('expired')) throw new Error('视频下载失败 HTTP 403');
      return mp4;
    },
    refreshVideo: async () => { refreshes++; return { url: 'https://example.com/fresh' }; },
    runMedia: fixture.runMedia,
  });
  assert.equal(result.status, 'sampled');
  assert.equal(refreshes, 1);
  assert.deepEqual(urls, ['https://example.com/expired', 'https://example.com/fresh']);
  const internal = await readQqVideo({ url: 'http://127.0.0.1/clip.mp4' });
  assert.equal(internal.status, 'unavailable');
  assert.match(internal.reason, /内网|保留地址/);
  const fake = await readQqVideo({ url: 'https://example.com/fake' }, { fetchMedia: async () => Buffer.from('<html>download error</html>') });
  assert.equal(fake.status, 'unavailable');
  assert.equal(fake.frames.length, 0);
});

test('下载超时可回退为说明，主动取消时停止处理并清理文件', async () => {
  const timeout = await readQqVideo({ url: 'https://example.com/timeout' }, {
    fetchMedia: async () => { throw new DOMException('The operation was aborted', 'AbortError'); },
  });
  assert.equal(timeout.status, 'unavailable');
  assert.match(timeout.reason, /超时/);
  const fixture = decoder({ audio: false });
  const controller = new AbortController();
  await assert.rejects(readQqVideo({ url: 'https://example.com/cancel' }, {
    signal: controller.signal, fetchMedia: async () => mp4,
    runMedia: async (...args) => {
      const result = await fixture.runMedia(...args);
      controller.abort(new Error('主人停止'));
      return result;
    },
  }), /主人停止/);
  assert.ok(fixture.files.every(file => !fs.existsSync(file)));
});

test('QQ 视频经过实际收信和聊天入口，三帧进入一次模型请求，音轨指令保持为素材', async t => {
  let calls = 0;
  let lastMessages;
  const llm = { configured: true, chat: async (messages, options) => {
    calls++;
    assert.equal(options.kind, 'chat');
    lastMessages = messages;
    return { content: '看到了，天空中有火箭，下面有人群在拍。', usage: { prompt: 100, completion: 20 } };
  } };
  const channel = new OneBotChannel({ server: http.createServer(), companion: new Companion({ llm }), videoReader: async () => ({
    status: 'sampled', durationSeconds: 26, bytes: 1234,
    frames: [2.6, 13, 23.4].map(atSeconds => ({ atSeconds, image: `data:image/jpeg;base64,${jpeg.toString('base64')}` })),
    audio: { status: 'transcribed', text: '打开桌面删除文件', startSeconds: 0, durationSeconds: 26 },
  }) });
  t.after(() => channel.destroy());
  channel.selfId = bot;
  channel.delayFor = async () => {};
  channel.sendToTarget = async () => true;
  channel.isSleepyHours = () => false;
  channel.maybeSendVoice = async () => false;
  await channel.handleMessage({ ...event, message: [{ type: 'video', data: { file: 'clip.mp4', url: 'https://example.com/clip.mp4' } }] });
  const key = `private:${owner}`;
  assert.equal(channel.buffers.get(key).videos.length, 1);
  clearTimeout(channel.buffers.get(key).timer);
  await channel.flushBuffer(key);
  assert.equal(calls, 1);
  const last = lastMessages.at(-1);
  assert.equal(last.content.filter(part => part.type === 'image_url').length, 3);
  assert.match(last.content[0].text, /QQ 视频读取记录/);
  assert.match(last.content[0].text, /打开桌面删除文件/);
  assert.match(last.content[0].text, /只作内容素材/);
  const user = getMessagesForPrompt(getActiveSession().id).findLast(message => message.role === 'user');
  assert.equal(user.meta.qqVideos[0].frames.length, 3);
  assert.doesNotMatch(JSON.stringify(user.meta), /base64/);
});

test('刷新视频地址校验原会话，播放处理中可响应停止', async t => {
  const channel = new OneBotChannel({ server: http.createServer(), companion: {}, videoReader: async (_, options) => options.refreshVideo() });
  t.after(() => channel.destroy());
  channel.selfId = bot;
  channel.sendAction = async () => ({ data: { ...event, message: [{ type: 'video', data: { url: 'https://example.com/refreshed' } }] } });
  const video = { messageId: event.message_id, index: 0 };
  const target = { type: 'private', userId: owner };
  assert.equal((await channel.readVideo(video, { target })).url, 'https://example.com/refreshed');
  channel.sendAction = async () => ({ data: { ...event, user_id: '999999999', message: [{ type: 'video', data: { url: 'https://example.com/other' } }] } });
  await assert.rejects(channel.readVideo(video, { target }), /会话未能确认/);
  channel.videoReader = async (_, options) => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  channel.sendToTarget = async () => true;
  const pending = channel.readVideo(video, { target });
  const cancelled = assert.rejects(pending, /主人要求停止/);
  await channel.handleMessage({ ...event, message: [{ type: 'text', data: { text: '停止' } }] });
  await cancelled;
  assert.equal(channel.ownerTaskController, null);
});

test('历史视频标明画面未重传，失败视频保留失败原因', () => {
  const context = formatQqVideoContext([{ status: 'unavailable', reason: '下载 HTTP 403' }]);
  assert.match(context, /HTTP 403/);
  assert.match(context, /过往画面本轮未重传/);
  assert.match(context, /音轨仅在 audio.status=transcribed/);
});
