#!/usr/bin/env node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SRC_DIR, '..');
const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'bizhi-companion', version: '1.0.0' };

for (const fn of ['log', 'info', 'warn', 'error', 'debug']) {
  console[fn] = (...args) => {
    try {
      process.stderr.write(`[bizhi-mcp] ${args.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ')}\n`);
    } catch {
      // ignore
    }
  };
}

function loadDotEnvValue(key) {
  if (process.env.BIZHI_TEST_MODE === '1') return '';
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return '';
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      let name = trimmed.slice(0, eq).trim();
      if (name.startsWith('export ')) name = name.slice(7).trim();
      if (name !== key) continue;
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      return val;
    }
  } catch {
    return '';
  }
  return '';
}

function resolvePort() {
  const raw = process.env.BIZHI_MCP_PORT || process.env.PORT || loadDotEnvValue('PORT') || '7788';
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n <= 65535 ? n : 7788;
}

function resolveDataDir() {
  return process.env.BIZHI_DATA_DIR ? path.resolve(process.env.BIZHI_DATA_DIR) : path.join(ROOT, 'data');
}

const PORT = resolvePort();
const BASE_URL = `http://127.0.0.1:${PORT}`;
const INTERNAL_TOKEN = (process.env.BIZHI_INTERNAL_TOKEN || '').trim() || crypto.randomBytes(24).toString('hex');
const SAMPLING_TOKEN = crypto.randomBytes(24).toString('hex');

let framingMode = 'line'; // 'line' | 'lsp'
let clientCapabilities = {};
let daemonChild = null;
let daemonPromise = null;
let samplingServer = null;
let samplingUrl = '';
let shuttingDown = false;
let serverSeq = 1;
const pendingClientRequests = new Map();

function writeRpc(payload) {
  const json = JSON.stringify(payload);
  if (framingMode === 'lsp') {
    const bytes = Buffer.byteLength(json, 'utf8');
    process.stdout.write(`Content-Length: ${bytes}\r\n\r\n${json}`);
  } else {
    process.stdout.write(`${json}\n`);
  }
}

function sendResponse(id, result) {
  writeRpc({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  writeRpc({ jsonrpc: '2.0', id, error: { code, message, ...(data !== undefined ? { data } : {}) } });
}

function requestClient(method, params, timeoutMs = 110000) {
  return new Promise((resolve, reject) => {
    const id = `srv-${serverSeq++}`;
    const timer = setTimeout(() => {
      pendingClientRequests.delete(id);
      reject(new Error(`宿主 Agent 请求超时（${method}）`));
    }, timeoutMs);
    timer.unref?.();
    pendingClientRequests.set(id, { resolve, reject, timer });
    writeRpc({ jsonrpc: '2.0', id, method, params });
  });
}

function flattenSamplingResult(result) {
  if (!result) return '';
  if (typeof result.content === 'string') return result.content;
  if (Array.isArray(result.content)) {
    return result.content.map((part) => (part?.type === 'text' ? part.text : '')).filter(Boolean).join('\n');
  }
  if (result.content?.type === 'text') return String(result.content.text || '');
  return '';
}

function convertTurnsForSampling(messages = []) {
  const out = [];
  for (const msg of messages) {
    if (!msg || !['user', 'assistant'].includes(msg.role)) continue;
    if (typeof msg.content === 'string') {
      out.push({ role: msg.role, content: { type: 'text', text: msg.content } });
    } else if (Array.isArray(msg.content)) {
      const textParts = msg.content.filter((p) => p?.type === 'text' && p.text).map((p) => p.text).join('\n');
      const imgPart = msg.content.find((p) => p?.type === 'image_url' && p.image_url?.url);
      if (imgPart && /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.test(imgPart.image_url.url)) {
        const [, mimeType, data] = imgPart.image_url.url.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (textParts) out.push({ role: msg.role, content: { type: 'text', text: textParts } });
        out.push({ role: msg.role, content: { type: 'image', data, mimeType } });
      } else {
        out.push({ role: msg.role, content: { type: 'text', text: textParts || '[图片消息]' } });
      }
    }
  }
  if (!out.length) out.push({ role: 'user', content: { type: 'text', text: '请回应。' } });
  return out;
}

async function startSamplingBridge() {
  if (samplingServer) return samplingUrl;
  samplingServer = http.createServer(async (req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST' || req.url !== '/sample') return reply(404, { ok: false, error: 'Not found' });
    if (req.headers.authorization !== `Bearer ${SAMPLING_TOKEN}`) return reply(401, { ok: false, error: 'Unauthorized' });
    if (!clientCapabilities?.sampling) {
      return reply(501, { ok: false, code: 'SAMPLING_UNSUPPORTED', error: '当前宿主 Agent 客户端未声明 MCP sampling 能力' });
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch {
      return reply(400, { ok: false, error: 'Invalid JSON' });
    }
    try {
      const result = await requestClient('sampling/createMessage', {
        messages: convertTurnsForSampling(body.messages),
        ...(body.systemPrompt ? { systemPrompt: String(body.systemPrompt) } : {}),
        maxTokens: Math.max(128, Math.min(8000, Number(body.maxTokens) || 1400)),
        temperature: Number.isFinite(Number(body.temperature)) ? Number(body.temperature) : 0.9,
        includeContext: 'none',
      });
      const content = flattenSamplingResult(result).trim();
      return reply(200, { ok: true, content, model: String(result?.model || 'agent-mcp-sampling') });
    } catch (error) {
      const unsupported = /method not found|not supported|unsupported|-32601/i.test(String(error?.message || ''));
      return reply(unsupported ? 501 : 502, {
        ok: false,
        code: unsupported ? 'SAMPLING_UNSUPPORTED' : 'SAMPLING_FAILED',
        error: String(error?.message || error),
      });
    }
  });
  await new Promise((resolve) => samplingServer.listen(0, '127.0.0.1', resolve));
  const addr = samplingServer.address();
  samplingUrl = `http://127.0.0.1:${addr.port}/sample`;
  return samplingUrl;
}

async function probeHealth(timeoutMs = 1200) {
  try {
    const res = await fetch(`${BASE_URL}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureDaemon() {
  if (shuttingDown) throw new Error('MCP 服务正在关闭');
  if (await probeHealth(800)) return { attached: !daemonChild, url: BASE_URL };
  if (daemonPromise) return daemonPromise;
  daemonPromise = (async () => {
    await startSamplingBridge();
    if (await probeHealth(800)) return { attached: true, url: BASE_URL };
    const dataDir = resolveDataDir();
    const logDir = path.join(dataDir, 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const logFile = path.join(logDir, 'mcp-daemon.out');
    const logFd = fs.openSync(logFile, 'a');
    const childEnv = {
      ...process.env,
      PORT: String(PORT),
      OPEN_BROWSER: '0',
      BIZHI_QQ_PROVIDER: (process.env.BIZHI_QQ_PROVIDER || loadDotEnvValue('BIZHI_QQ_PROVIDER') || 'snowluma').trim(),
      BIZHI_INTERNAL_TOKEN: INTERNAL_TOKEN,
      BIZHI_MCP_SAMPLING_URL: samplingUrl,
      BIZHI_MCP_SAMPLING_TOKEN: SAMPLING_TOKEN,
    };
    const child = spawn(
      process.execPath,
      ['--import', './tools/project-env.mjs', 'src/index.js'],
      {
        cwd: ROOT,
        windowsHide: true,
        detached: false,
        stdio: ['ignore', logFd, logFd],
        env: childEnv,
      },
    );
    fs.closeSync(logFd);
    daemonChild = child;
    let exitedEarly = null;
    child.once('exit', (code, sig) => {
      if (daemonChild === child) daemonChild = null;
      exitedEarly = `code=${code} signal=${sig || ''}`;
    });
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      if (exitedEarly) {
        let tail = '';
        try { tail = fs.readFileSync(logFile, 'utf8').split(/\r?\n/).slice(-10).join('\n'); } catch { /* ignore */ }
        throw new Error(`BiZhi 守护进程启动后立即退出（${exitedEarly}）\n${tail}`);
      }
      if (await probeHealth(800)) return { attached: false, url: BASE_URL, pid: child.pid };
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error('等待 BiZhi 服务就绪超时（18s）');
  })();
  try {
    return await daemonPromise;
  } finally {
    daemonPromise = null;
  }
}

async function stopDaemon() {
  const child = daemonChild;
  daemonChild = null;
  if (child && child.exitCode === null) {
    try {
      await fetch(`${BASE_URL}/api/shutdown`, {
        method: 'POST',
        headers: { 'x-bizhi-internal-token': INTERNAL_TOKEN },
        signal: AbortSignal.timeout(1500),
      });
    } catch {
      // ignore
    }
    const exited = await new Promise((resolve) => {
      if (child.exitCode !== null) return resolve(true);
      const timer = setTimeout(() => resolve(false), 1800);
      child.once('exit', () => { clearTimeout(timer); resolve(true); });
    });
    if (!exited && child.exitCode === null) {
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 600);
        child.once('exit', () => { clearTimeout(timer); resolve(); });
      });
      if (child.exitCode === null) {
        try { child.kill('SIGKILL'); } catch { /* ignore */ }
      }
    }
  }
  if (samplingServer) {
    await new Promise((resolve) => samplingServer.close(() => resolve()));
    samplingServer = null;
  }
}

async function api(pathname, { method = 'GET', body = undefined, headers = {}, timeoutMs = 120000 } = {}) {
  await ensureDaemon();
  const reqHeaders = {
    'x-bizhi-internal-token': INTERNAL_TOKEN,
    ...headers,
  };
  let payload;
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${pathname}`, {
    method,
    headers: reqHeaders,
    body: payload,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || data?.reason || `HTTP ${res.status}`);
  }
  return data;
}

function loadLocalImageDataUrls(imagePaths = []) {
  const out = [];
  const mimeMap = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
  for (const item of imagePaths || []) {
    const raw = String(item || '').trim();
    if (!raw) continue;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw)) {
      out.push(raw);
      continue;
    }
    const file = path.resolve(ROOT, raw);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`图片文件不存在：${raw}`);
    const stat = fs.statSync(file);
    if (stat.size > 7 * 1024 * 1024) throw new Error(`图片超过 7MB 上限：${raw}`);
    const ext = path.extname(file).toLowerCase();
    const mime = mimeMap[ext] || 'image/png';
    out.push(`data:${mime};base64,${fs.readFileSync(file).toString('base64')}`);
  }
  return out;
}

const TOOLS = [
  {
    name: 'bizhi_status',
    description: '获取 BiZhi（小知）完整运行状态：AI 模型路由（Agent/API）、情绪、记忆数、费用熔断、QQ 连接、小红书/X/抖音/空间状态、Agent 远程收件箱与健康告警。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'bizhi_service_control',
    description: '控制 BiZhi 本地守护进程与诊断：健康检查、重启服务、开关 QQ 维护模式、查看思考/事件/日志、查询余额与费用统计、测试模型连通性。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['health', 'restart', 'maintenance_on', 'maintenance_off', 'logs', 'thoughts', 'events', 'balance', 'costs', 'model_test'] },
        lines: { type: 'integer', description: 'logs 行数（默认 120）' },
        logFile: { type: 'string', enum: ['app', 'out'], description: 'app=每日脱敏日志, out=标准输出日志' },
        days: { type: 'integer', description: 'costs 统计天数（默认 7）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_settings_get',
    description: '读取 BiZhi 全部设置（替代网页设置页）：支持按分区查看 companion/model/memory/search/proactive/social/qq/ui/presence/ownerTools/cost/tts/sentinel/persona/momLetter 或 all。',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['all', 'companion', 'model', 'memory', 'search', 'proactive', 'social', 'qq', 'ui', 'presence', 'ownerTools', 'cost', 'tts', 'sentinel', 'persona', 'momLetter'],
          description: '要读取的设置分区，默认 all',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_settings_update',
    description: '在 Agent 内直接修改任意 BiZhi 设置、人设（persona.md）、交心信（mom-letter.md）或异机哨兵配置，无需打开网页控制台。支持 patch 合并更新，自动带 revision 防并发覆盖。',
    inputSchema: {
      type: 'object',
      properties: {
        patch: { type: 'object', description: '要合并写入的设置对象，如 {"model":{"backend":"auto"},"qq":{"whitelist":["123456"]}}' },
        section: { type: 'string', description: '可选快捷分区名（配合 values 使用），如 qq / model / social / presence / tts / cost / ownerTools' },
        values: { type: 'object', description: '当指定 section 时，写入该分区的字段对象' },
        persona: { type: 'string', description: '可选：更新完整人设文本（config/persona.md）' },
        momLetter: { type: 'string', description: '可选：更新交心信文本（config/mom-letter.md）' },
        sentinel: { type: 'object', description: '可选：更新异机哨兵配置 {mode, enabled, host, user, keyFile}' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_chat',
    description: '与小知进行对话（写入共享长期记忆，自动携带三层记忆、潮汐语境、心情、主人工具与联网检索结果）。',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: '发送给小知的消息内容' },
        images: { type: 'array', items: { type: 'string' }, description: '可选：本地图片路径或 data:image/... base64 URL 列表（最多 4 张）' },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_messages',
    description: '查看当前或指定会话的聊天记录与会话列表。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['messages', 'sessions'], description: '默认 messages' },
        sessionId: { type: 'string', description: '可选会话 ID' },
        limit: { type: 'integer', description: '返回条数（10..200）' },
        before: { type: 'integer', description: '分页游标：早于该消息 ID' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_companion_action',
    description: '手动触发小知的日常主动/记忆整理行为：主动问候、写日记、写周记、睡前做梦、压缩记忆、写交接信开启新会话、重排计划或重试失败反思。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['proactive', 'daily', 'weekly', 'dream', 'compact', 'handover', 'reset_schedule', 'retry_reflections'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_memory',
    description: '管理三层记忆（core 核心档案 / mid 重点记忆 / long 长期周记交接信）与日记/周记/交接信文件。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['overview', 'list', 'search', 'add', 'update', 'delete', 'list_letters', 'read_letter'] },
        layer: { type: 'string', enum: ['core', 'mid', 'long'] },
        query: { type: 'string', description: '搜索关键词' },
        id: { type: 'integer', description: '记忆 ID（update/delete 必填）' },
        content: { type: 'string', description: '记忆正文（add/update 必填）' },
        importance: { type: 'integer', description: '重要度 1..5（add 可选，默认 5）' },
        tags: { type: 'array', items: { type: 'string' }, description: '标签列表' },
        expectedUpdatedAt: { type: 'string', description: '并发校验用原 updated_at（update 可选）' },
        letterName: { type: 'string', description: '信件文件名（read_letter 必填）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_self_notes',
    description: '查看小知在事后反思中自己写下并修改的「自我档案」，查看修改历史或清空重写。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['get', 'versions', 'clear'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_intentions',
    description: '查看或手动完成小知的「惦记清单」。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'complete'] },
        id: { type: 'string', description: '事项 ID（complete 必填）' },
        note: { type: 'string', description: '完成备注' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_presence',
    description: '查看陪伴状态（神经递质 5 项水平、大脑真实计数、感官记忆、摄像头/念话预算）、查看记忆遗忘曲线、清空感官记忆或重置神经递质到基线。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['state', 'curve', 'clear_senses', 'reset_neuro'] },
        memoryId: { type: 'integer', description: 'memory id（curve 必填）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_voice',
    description: '管理 TTS 语音、本地 Matcha/Piper、ASR 语音识别与 RVC 二次变声：查看引擎与音色列表、朗读测试、选择与预览 RVC 音色。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['setup', 'speak', 'preview', 'rvc_preview', 'rvc_select', 'echo'] },
        text: { type: 'string', description: '朗读或试听文本' },
        voice: { type: 'string', description: '音色 ID' },
        rate: { type: 'string' },
        pitch: { type: 'string' },
        model: { type: 'string', description: 'RVC 模型 ID' },
        enabled: { type: 'boolean', description: '是否启用 RVC 变声' },
        transpose: { type: 'integer', description: 'RVC 升降调（-24..24）' },
        f0: { type: 'string', enum: ['harvest', 'pm', 'crepe', 'rmvpe', 'mfcc'] },
        indexRate: { type: 'number' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_qq_manage',
    description: '全功能管理 QQ 通道（SnowLuma / NapCat）：连接状态、能力探测、入站/出站投递台账与人工核对、绑定/重置主人 QQ、启停 QQ、直接向主人或白名单群发消息、发测试语音/表情/截图。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['setup', 'health', 'capabilities', 'versions_check', 'journal', 'resolve_journal', 'bind_owner', 'reset_owner', 'restart_qr', 'stop', 'send_owner', 'send_group', 'test_message', 'test_voice', 'test_sticker', 'test_face', 'notify_test', 'notify_toggle', 'screenshot', 'clear_learned_images'],
        },
        text: { type: 'string', description: '发送文本或测试语音文本' },
        userId: { type: 'string', description: '主人 QQ 号（bind_owner 手动绑定时用）' },
        groupId: { type: 'string', description: '目标 QQ 群号（send_group 时用）' },
        manual: { type: 'boolean', description: 'bind_owner 是否手动指定' },
        kind: { type: 'string', enum: ['inbox', 'outbox', 'cost'], description: 'resolve_journal 类型' },
        id: { type: 'string', description: 'resolve_journal 记录 ID' },
        resolution: { type: 'string', description: 'inbox: completed|discarded; outbox: confirmed|not_sent' },
        actualCostCny: { type: 'number', description: 'kind=cost 时的实际费用（元）' },
        enabled: { type: 'boolean', description: 'notify_toggle 开关' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_qq_agent_inbox',
    description: '查看并处理主人从 QQ 远程发给宿主 Agent 的指令收件箱（如 QQ 发来 /agent ... 或“让agent...”）：列出待处理指令、回复并自动发回主人 QQ、或忽略任务。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'reply', 'dismiss'] },
        status: { type: 'string', enum: ['all', 'pending', 'running', 'replied', 'failed', 'dismissed'] },
        id: { type: 'string', description: '任务 ID（reply/dismiss 必填）' },
        reply: { type: 'string', description: '回复文本（reply 必填）' },
        sendToQq: { type: 'boolean', description: 'reply 时是否同步发回主人 QQ（默认 true）' },
        reason: { type: 'string', description: 'dismiss 原因' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_social_posts',
    description: '管理多平台公开动态创作：工作区汇总、动态列表、AI 生成动态草稿、搜索 AI 资讯选题、生成评论建议、批准/标记已发/发布空间说说/删除、合成抖音口播视频。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['workspace', 'list', 'generate', 'news', 'comments', 'approve', 'mark_posted', 'publish_qzone', 'render_video', 'video_tasks', 'delete'] },
        kind: { type: 'string', enum: ['qzone', 'xhs', 'douyin'] },
        topic: { type: 'string' },
        sourceUrl: { type: 'string' },
        context: { type: 'string', description: '生成评论的目标文案' },
        platform: { type: 'string', enum: ['douyin', 'xhs'] },
        id: { type: 'integer', description: '动态 ID' },
        url: { type: 'string', description: 'mark_posted 外部链接' },
        note: { type: 'string', description: 'mark_posted 备注' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_qzone',
    description: '操作 QQ 空间：状态、验证 Cookie、读取说说动态、保存/清空/从协议端导入 Cookie、起草评论回复、发送评论回复、运行自动回复。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'verify', 'feed', 'save_cookie', 'clear_cookie', 'import_napcat', 'draft_reply', 'send_reply', 'auto_reply_run'] },
        refresh: { type: 'boolean', description: 'feed 是否强制刷新' },
        cookie: { type: 'string', description: 'save_cookie 传入 Cookie 字符串' },
        tid: { type: 'string' },
        content: { type: 'string' },
        commentId: { type: 'string' },
        replyUin: { type: 'string' },
        postUin: { type: 'string' },
        postContent: { type: 'string' },
        comment: { type: 'object' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_xhs',
    description: '操作小红书全链路自动化：状态、限额、账号资料、登录/验证/登出/关闭窗口、读取推荐与活动、运行逛帖/回评、图文笔记填稿/发布/存草稿、私信读取/起草/发送/绑定主人、生成周报与改门面草稿。',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['status', 'budget', 'profile', 'login', 'verify', 'logout', 'close', 'feed', 'activity', 'images', 'run_browse', 'run_reply', 'note_preview', 'note_publish', 'note_stash', 'note_leave', 'dm_read', 'dm_draft', 'dm_send', 'dm_bind_owner', 'report', 'profile_draft'],
        },
        images: { type: 'array', items: { type: 'string' } },
        title: { type: 'string' },
        body: { type: 'string' },
        confirm: { type: 'boolean', description: '真实发布/发私信前必须显式确认 true' },
        target: { type: 'string' },
        text: { type: 'string' },
        mode: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_x',
    description: '操作 X（推特）浏览器自动化：状态、登录窗口、验证、关闭、读时间线/推文回复/关注图、点赞/转推/回复、起草并发布推文（须在编辑器 15 分钟内逐字核对）、私信与关注草稿、运行自动任务。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'login', 'verify', 'close', 'read', 'act', 'draft', 'publish', 'dm_draft', 'follow_locate', 'run', 'gate'] },
        mode: { type: 'string', enum: ['timeline', 'self', 'thread', 'follow-graph'] },
        tab: { type: 'string' },
        keyword: { type: 'string' },
        limit: { type: 'integer' },
        href: { type: 'string' },
        kind: { type: 'string', enum: ['like', 'retweet', 'reply', 'post', 'dm', 'follow'] },
        text: { type: 'string' },
        topic: { type: 'string' },
        sourceUrl: { type: 'string' },
        fillId: { type: 'string' },
        handle: { type: 'string' },
        step: { type: 'string', enum: ['explore', 'browse', 'replies'] },
        ignoreCounts: { type: 'boolean' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_douyin',
    description: '操作抖音自动化：登录绑定、读推荐/本人作品、读评论收件箱、起草/发送/核对评论回复（真发需 BIZHI_DOUYIN_REPLY_ENABLED=1）、开关评论监听/自动回复/自动刷视频、查看与生成视频理解笔记（画面帧+SenseVoice音轨）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['connect', 'videos', 'own_videos', 'comments', 'comment_inbox', 'reply_draft', 'reply_send', 'reply_clear', 'reply_resolve', 'monitor_toggle', 'auto_reply_toggle', 'browse_toggle', 'video_notes', 'understand'] },
        login: { type: 'boolean' },
        video: { type: 'object' },
        videoId: { type: 'string' },
        commentId: { type: 'string' },
        text: { type: 'string' },
        draftId: { type: 'string' },
        delivered: { type: 'boolean' },
        enabled: { type: 'boolean' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_search',
    description: '查看联网搜索配置与当日配额，或执行一次网页搜索/链接正文读取（带隐私闸门）。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'test'] },
        query: { type: 'string', description: '搜索词或待读取 URL（action=test 时必填）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_owner_tasks',
    description: '查看、查询详情或停止正在运行的主人工具任务，并查看当前能力边界。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'get', 'cancel'] },
        id: { type: 'string', description: '任务 ID（get/cancel 必填）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_desktop',
    description: '受控的 Windows 桌面操作（须在设置开启 ownerTools.enabled 与 ownerTools.desktop）：截图、列出窗口、聚焦、点击、滚动、输入文本、按键、打开网页或应用。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['screenshot', 'windows', 'focus', 'click', 'scroll', 'type', 'key', 'open_url', 'open_app'] },
        window: { type: 'string' },
        x: { type: 'integer' },
        y: { type: 'integer' },
        button: { type: 'string', enum: ['left', 'right', 'double'] },
        text: { type: 'string' },
        key: { type: 'string' },
        amount: { type: 'integer' },
        url: { type: 'string' },
        app: { type: 'string', enum: ['notepad', 'calculator', 'settings', 'explorer'] },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_sentinel',
    description: '管理异机哨兵（心跳报平安 + SQLite/人设/记忆打包 SSH 备份）：查看状态、更新配置或立即执行一次心跳/备份。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'configure', 'heartbeat', 'backup'] },
        mode: { type: 'string', enum: ['local', 'server'] },
        enabled: { type: 'boolean' },
        host: { type: 'string' },
        user: { type: 'string' },
        keyFile: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'bizhi_open_panel',
    title: '小知 BiZhi 控制台',
    description: '在 Antigravity 桌面端右侧边栏或主侧边栏打开「小知 BiZhi」可视化控制台与设置面板（可直接在面板内修改全部设置、人设、记忆、QQ 与社交开关）。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    _meta: {
      ui: { resourceUri: 'ui://bizhi/panel.html' },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: '小知 BiZhi' },
          { type: 'global', title: '小知 BiZhi' },
        ],
      },
    },
  },
];

const RESOURCES = [
  { uri: 'bizhi://status', name: 'BiZhi Runtime Status', description: '小知当前完整运行状态、情绪、QQ 与社交健康摘要', mimeType: 'application/json' },
  { uri: 'bizhi://settings', name: 'BiZhi Settings', description: 'BiZhi 完整配置（脱敏 API Key）', mimeType: 'application/json' },
  { uri: 'bizhi://persona', name: 'BiZhi Persona', description: '当前角色人设文本（config/persona.md）', mimeType: 'text/markdown' },
  { uri: 'bizhi://self-notes', name: 'BiZhi Self Notes', description: '小知自己写下的自我档案', mimeType: 'application/json' },
  { uri: 'bizhi://memory/overview', name: 'BiZhi Memory Overview', description: '三层记忆总览与信件列表', mimeType: 'application/json' },
  {
    uri: 'ui://bizhi/panel.html',
    name: '小知 BiZhi 可视化控制面板',
    description: 'Antigravity MCP App 侧边栏控制与全量设置面板',
    mimeType: 'text/html;profile=mcp-app',
    _meta: { ui: { prefersBorder: false } },
  },
];

async function runTool(name, args = {}) {
  switch (name) {
    case 'bizhi_status':
      return api('/api/status');

    case 'bizhi_service_control': {
      switch (args.action) {
        case 'health':
          return api('/api/health');
        case 'restart': {
          await stopDaemon();
          return ensureDaemon();
        }
        case 'maintenance_on':
          return api('/api/qq/maintenance', { method: 'POST', body: { enabled: true } });
        case 'maintenance_off':
          return api('/api/qq/maintenance', { method: 'POST', body: { enabled: false } });
        case 'logs':
          return api(`/api/logs/server?file=${encodeURIComponent(args.logFile === 'out' ? 'out' : 'app')}&lines=${Math.max(20, Math.min(400, Number(args.lines) || 120))}`);
        case 'thoughts':
          return api('/api/logs/thoughts');
        case 'events':
          return api('/api/events');
        case 'balance':
          return api('/api/balance');
        case 'costs':
          return api(`/api/costs?days=${Math.max(1, Math.min(90, Number(args.days) || 7))}`);
        case 'model_test':
          return api('/api/model/test', { method: 'POST', body: {} });
        default:
          throw new Error(`未知服务动作：${args.action}`);
      }
    }

    case 'bizhi_settings_get': {
      const section = args.section || 'all';
      if (section === 'momLetter') return api('/api/mom-letter');
      if (section === 'sentinel') return api('/api/sentinel');
      const data = await api('/api/settings');
      if (section === 'persona') return { persona: data.persona };
      if (section === 'all') {
        const [mom, sentinel] = await Promise.all([
          api('/api/mom-letter').catch(() => ({ content: '' })),
          api('/api/sentinel').catch(() => ({ status: null })),
        ]);
        return { ...data, momLetter: mom.content, sentinel: sentinel.status };
      }
      return { section, value: data.settings?.[section], revision: data.revision };
    }

    case 'bizhi_settings_update': {
      const results = {};
      let patch = args.patch && typeof args.patch === 'object' ? args.patch : null;
      if (!patch && args.section && args.values && typeof args.values === 'object') {
        patch = { [args.section]: args.values };
      }
      if (patch && Object.keys(patch).length) {
        const current = await api('/api/settings');
        results.settings = await api('/api/settings', {
          method: 'PUT',
          headers: { 'if-match': current.revision },
          body: patch,
        });
      }
      if (typeof args.persona === 'string') {
        results.persona = await api('/api/persona', { method: 'PUT', body: { persona: args.persona } });
      }
      if (typeof args.momLetter === 'string') {
        results.momLetter = await api('/api/mom-letter', { method: 'PUT', body: { content: args.momLetter } });
      }
      if (args.sentinel && typeof args.sentinel === 'object') {
        results.sentinel = await api('/api/sentinel/config', { method: 'POST', body: args.sentinel });
      }
      if (!Object.keys(results).length) {
        throw new Error('请至少提供 patch、section+values、persona、momLetter 或 sentinel 之一');
      }
      return { ok: true, ...results };
    }

    case 'bizhi_chat': {
      const images = loadLocalImageDataUrls(args.images || []);
      return api('/api/chat', {
        method: 'POST',
        body: { text: String(args.text || ''), images },
        timeoutMs: 180000,
      });
    }

    case 'bizhi_messages': {
      if (args.action === 'sessions') return api('/api/sessions');
      const q = new URLSearchParams();
      if (args.sessionId) q.set('sessionId', String(args.sessionId));
      if (args.limit) q.set('limit', String(args.limit));
      if (args.before) q.set('before', String(args.before));
      return api(`/api/messages${q.toString() ? `?${q}` : ''}`);
    }

    case 'bizhi_companion_action': {
      const map = {
        proactive: '/api/actions/proactive',
        daily: '/api/actions/daily',
        weekly: '/api/actions/weekly',
        dream: '/api/actions/dream',
        compact: '/api/actions/compact',
        handover: '/api/actions/handover',
        reset_schedule: '/api/actions/reset-schedule',
        retry_reflections: '/api/reflection/retry',
      };
      const endpoint = map[args.action];
      if (!endpoint) throw new Error(`未知动作：${args.action}`);
      return api(endpoint, { method: 'POST', body: {} });
    }

    case 'bizhi_memory': {
      switch (args.action) {
        case 'overview':
          return api(`/api/memory/overview${args.query ? `?q=${encodeURIComponent(args.query)}` : ''}`);
        case 'list':
        case 'search': {
          const q = new URLSearchParams();
          if (args.layer) q.set('layer', args.layer);
          if (args.query) q.set('q', args.query);
          return api(`/api/memories${q.toString() ? `?${q}` : ''}`);
        }
        case 'add':
          return api('/api/memories', {
            method: 'POST',
            body: { layer: args.layer || 'core', content: args.content, importance: args.importance, tags: args.tags },
          });
        case 'update':
          return api(`/api/memories/${Number(args.id)}`, {
            method: 'PUT',
            body: { content: args.content, expectedUpdatedAt: args.expectedUpdatedAt },
          });
        case 'delete':
          return api(`/api/memories/${Number(args.id)}`, { method: 'DELETE' });
        case 'list_letters':
          return api('/api/letters');
        case 'read_letter':
          return api(`/api/letters/${encodeURIComponent(String(args.letterName || ''))}`);
        default:
          throw new Error(`未知记忆动作：${args.action}`);
      }
    }

    case 'bizhi_self_notes': {
      if (args.action === 'clear') return api('/api/self-notes/clear', { method: 'POST', body: {} });
      return api(`/api/self-notes${args.action === 'versions' ? '?versions=1' : ''}`);
    }

    case 'bizhi_intentions': {
      if (args.action === 'list') return { intentions: (await api('/api/status')).intentions || [] };
      return api('/api/intentions/complete', { method: 'POST', body: { id: args.id, note: args.note || '' } });
    }

    case 'bizhi_presence': {
      if (args.action === 'state') return api('/api/presence/state');
      if (args.action === 'curve') return api(`/api/presence/curve?id=${Number(args.memoryId)}`);
      if (args.action === 'clear_senses') return api('/api/presence/senses', { method: 'DELETE' });
      if (args.action === 'reset_neuro') return api('/api/presence/neuro/reset', { method: 'POST', body: {} });
      throw new Error(`未知陪伴动作：${args.action}`);
    }

    case 'bizhi_voice': {
      switch (args.action) {
        case 'setup':
          return api('/api/voice/setup');
        case 'speak':
          return api('/api/voice/speak', { method: 'POST', body: { text: args.text } });
        case 'preview':
          return api('/api/voice/preview', { method: 'POST', body: { text: args.text, voice: args.voice, rate: args.rate, pitch: args.pitch } });
        case 'rvc_preview':
          return api('/api/voice/rvc/preview', { method: 'POST', body: { model: args.model, text: args.text } });
        case 'rvc_select':
          return api('/api/voice/rvc/select', {
            method: 'POST',
            body: { model: args.model, enabled: args.enabled, transpose: args.transpose, f0: args.f0, indexRate: args.indexRate },
          });
        case 'echo':
          return api('/api/voice/echo', { method: 'POST', body: { text: args.text } });
        default:
          throw new Error(`未知语音动作：${args.action}`);
      }
    }

    case 'bizhi_qq_manage': {
      switch (args.action) {
        case 'setup': return api('/api/qq/setup');
        case 'health': return api('/api/qq/health');
        case 'capabilities': return api('/api/qq/capabilities/check', { method: 'POST', body: {} });
        case 'versions_check': return api('/api/qq/versions/check', { method: 'POST', body: {} });
        case 'journal': return api('/api/qq/journal');
        case 'resolve_journal':
          return api('/api/qq/journal/resolve', { method: 'POST', body: { kind: args.kind, id: args.id, resolution: args.resolution, actualCostCny: args.actualCostCny } });
        case 'bind_owner':
          return api('/api/qq/bind-owner', { method: 'POST', body: { userId: args.userId, manual: args.manual ?? Boolean(args.userId) } });
        case 'reset_owner': return api('/api/qq/reset-owner', { method: 'POST', body: {} });
        case 'restart_qr': return api('/api/qq/qr/restart', { method: 'POST', body: {} });
        case 'stop': return api('/api/qq/stop', { method: 'POST', body: {} });
        case 'send_owner': return api('/api/qq/send', { method: 'POST', body: { targetType: 'owner', text: args.text } });
        case 'send_group': return api('/api/qq/send', { method: 'POST', body: { targetType: 'group', groupId: args.groupId, text: args.text } });
        case 'test_message': return api('/api/qq/test', { method: 'POST', body: {} });
        case 'test_voice': return api('/api/qq/test-voice', { method: 'POST', body: { text: args.text } });
        case 'test_sticker': return api('/api/qq/test-sticker', { method: 'POST', body: {} });
        case 'test_face': return api('/api/qq/test-face', { method: 'POST', body: {} });
        case 'notify_test': return api('/api/qq/notify/test', { method: 'POST', body: {} });
        case 'notify_toggle': return api('/api/qq/notify/toggle', { method: 'POST', body: { on: args.enabled !== false } });
        case 'screenshot': return api('/api/qq/screenshot', { method: 'POST', body: {} });
        case 'clear_learned_images': return api('/api/qq/learned-images', { method: 'DELETE' });
        default: throw new Error(`未知 QQ 动作：${args.action}`);
      }
    }

    case 'bizhi_qq_agent_inbox': {
      if (args.action === 'list') {
        const q = new URLSearchParams();
        if (args.status) q.set('status', args.status);
        return api(`/api/agent/inbox${q.toString() ? `?${q}` : ''}`);
      }
      if (args.action === 'reply') {
        return api('/api/agent/inbox/reply', { method: 'POST', body: { id: args.id, reply: args.reply, sendToQq: args.sendToQq !== false } });
      }
      if (args.action === 'dismiss') {
        return api('/api/agent/inbox/dismiss', { method: 'POST', body: { id: args.id, reason: args.reason || '' } });
      }
      throw new Error(`未知收件箱动作：${args.action}`);
    }

    case 'bizhi_social_posts': {
      switch (args.action) {
        case 'workspace': return api('/api/social/workspace');
        case 'list': return api('/api/posts');
        case 'generate': return api('/api/posts/generate', { method: 'POST', body: { kind: args.kind || 'qzone', topic: args.topic || '', sourceUrl: args.sourceUrl || '' } });
        case 'news': return api('/api/social/news', { method: 'POST', body: {} });
        case 'comments': return api('/api/social/comments', { method: 'POST', body: { context: args.context, platform: args.platform || 'douyin' } });
        case 'approve': return api(`/api/posts/${Number(args.id)}/approve`, { method: 'POST', body: {} });
        case 'mark_posted': return api(`/api/posts/${Number(args.id)}/posted`, { method: 'POST', body: { url: args.url || '', note: args.note || '' } });
        case 'publish_qzone': return api(`/api/posts/${Number(args.id)}/publish`, { method: 'POST', body: {} });
        case 'render_video': return api(`/api/posts/${Number(args.id)}/video`, { method: 'POST', body: {} });
        case 'video_tasks': return api('/api/social/video-tasks');
        case 'delete': return api(`/api/posts/${Number(args.id)}`, { method: 'DELETE' });
        default: throw new Error(`未知动态动作：${args.action}`);
      }
    }

    case 'bizhi_qzone': {
      switch (args.action) {
        case 'status': return api('/api/qzone/status');
        case 'verify': return api('/api/qzone/verify');
        case 'feed': return api(`/api/qzone/feed${args.refresh ? '?refresh=1' : ''}`);
        case 'save_cookie': return api('/api/qzone/cookie', { method: 'POST', body: { cookie: args.cookie } });
        case 'clear_cookie': return api('/api/qzone/cookie', { method: 'DELETE' });
        case 'import_napcat': return api('/api/qzone/import-napcat', { method: 'POST', body: {} });
        case 'draft_reply': return api('/api/qzone/comments/draft', { method: 'POST', body: { postContent: args.postContent, comment: args.comment } });
        case 'send_reply': return api('/api/qzone/comments/reply', { method: 'POST', body: { tid: args.tid, content: args.content, commentId: args.commentId, replyUin: args.replyUin, postUin: args.postUin } });
        case 'auto_reply_run': return api('/api/qzone/auto-reply/run', { method: 'POST', body: {} });
        default: throw new Error(`未知空间动作：${args.action}`);
      }
    }

    case 'bizhi_xhs': {
      switch (args.action) {
        case 'status': return api('/api/xhs/status');
        case 'budget': return api('/api/xhs/budget');
        case 'profile': return api('/api/xhs/profile');
        case 'login': return api('/api/xhs/login', { method: 'POST', body: {} });
        case 'verify': return api('/api/xhs/verify', { method: 'POST', body: {} });
        case 'logout': return api('/api/xhs/logout', { method: 'POST', body: {} });
        case 'close': return api('/api/xhs/close', { method: 'POST', body: {} });
        case 'feed': return api('/api/xhs/feed');
        case 'activity': return api('/api/xhs/activity');
        case 'images': return api('/api/xhs/images');
        case 'run_browse': return api('/api/xhs/run/browse', { method: 'POST', body: {} });
        case 'run_reply': return api('/api/xhs/run/reply', { method: 'POST', body: {} });
        case 'note_preview': return api('/api/xhs/note/preview', { method: 'POST', body: { images: args.images || [], title: args.title || '', body: args.body || '' } });
        case 'note_publish': return api('/api/xhs/note/publish', { method: 'POST', body: { confirm: args.confirm === true } });
        case 'note_stash': return api('/api/xhs/note/stash', { method: 'POST', body: {} });
        case 'note_leave': return api('/api/xhs/note/leave', { method: 'POST', body: {} });
        case 'dm_read': return api('/api/xhs/dm/read', { method: 'POST', body: { target: args.target } });
        case 'dm_draft': return api('/api/xhs/dm/draft', { method: 'POST', body: { target: args.target, text: args.text } });
        case 'dm_send': return api('/api/xhs/dm/send', { method: 'POST', body: { target: args.target, text: args.text, confirm: args.confirm === true } });
        case 'dm_bind_owner': return api('/api/xhs/dm/bind-owner', { method: 'POST', body: { target: args.target } });
        case 'report': return api('/api/xhs/report', { method: 'POST', body: {} });
        case 'profile_draft': return api('/api/xhs/profile/draft', { method: 'POST', body: {} });
        default: throw new Error(`未知小红书动作：${args.action}`);
      }
    }

    case 'bizhi_x': {
      switch (args.action) {
        case 'status': return api('/api/x/status');
        case 'login': return api('/api/x/login', { method: 'POST', body: {} });
        case 'verify': return api('/api/x/verify', { method: 'POST', body: {} });
        case 'close': return api('/api/x/close', { method: 'POST', body: {} });
        case 'read': return api('/api/x/read', { method: 'POST', body: { mode: args.mode, tab: args.tab, keyword: args.keyword, limit: args.limit, href: args.href } });
        case 'act': return api('/api/x/act', { method: 'POST', body: { kind: args.kind, href: args.href, text: args.text } });
        case 'draft': return api('/api/x/draft', { method: 'POST', body: { text: args.text, topic: args.topic, sourceUrl: args.sourceUrl } });
        case 'publish': return api('/api/x/publish', { method: 'POST', body: { fillId: args.fillId } });
        case 'dm_draft': return api('/api/x/dm-draft', { method: 'POST', body: { handle: args.handle, text: args.text } });
        case 'follow_locate': return api('/api/x/follow-locate', { method: 'POST', body: { handle: args.handle } });
        case 'run': return api('/api/x/run', { method: 'POST', body: { step: args.step || 'explore' } });
        case 'gate': return api('/api/x/gate', { method: 'POST', body: { kind: args.kind || 'reply', ignoreCounts: args.ignoreCounts === true } });
        default: throw new Error(`未知 X 动作：${args.action}`);
      }
    }

    case 'bizhi_douyin': {
      switch (args.action) {
        case 'connect': return api('/api/douyin/connect', { method: 'POST', body: { login: args.login === true } });
        case 'videos': return api('/api/douyin/videos', { method: 'POST', body: {} });
        case 'own_videos': return api('/api/douyin/own-videos', { method: 'POST', body: {} });
        case 'comments': return api('/api/douyin/comments', { method: 'POST', body: { video: args.video } });
        case 'comment_inbox': return api('/api/douyin/comment-inbox');
        case 'reply_draft': return api('/api/douyin/reply-draft', { method: 'POST', body: { videoId: args.videoId, commentId: args.commentId, text: args.text } });
        case 'reply_send': return api('/api/douyin/reply-draft/send', { method: 'POST', body: { draftId: args.draftId } });
        case 'reply_clear': return api('/api/douyin/reply-draft/clear', { method: 'POST', body: {} });
        case 'reply_resolve': return api('/api/douyin/reply-draft/resolve', { method: 'POST', body: { draftId: args.draftId, delivered: args.delivered } });
        case 'monitor_toggle': return api('/api/douyin/monitor', { method: 'POST', body: { enabled: args.enabled === true } });
        case 'auto_reply_toggle': return api('/api/douyin/auto-reply', { method: 'POST', body: { enabled: args.enabled === true } });
        case 'browse_toggle': return api('/api/douyin/browse', { method: 'POST', body: { enabled: args.enabled === true } });
        case 'video_notes': return api('/api/douyin/video-notes');
        case 'understand': return api('/api/douyin/understand', { method: 'POST', body: { videoId: args.videoId } });
        default: throw new Error(`未知抖音动作：${args.action}`);
      }
    }

    case 'bizhi_search': {
      if (args.action === 'status') return { search: (await api('/api/status')).search };
      return api('/api/search/test', { method: 'POST', body: { query: args.query } });
    }

    case 'bizhi_owner_tasks': {
      if (args.action === 'list') return api('/api/owner-tasks');
      if (args.action === 'get') return api(`/api/owner-tasks/${encodeURIComponent(String(args.id || ''))}`);
      if (args.action === 'cancel') return api(`/api/owner-tasks/${encodeURIComponent(String(args.id || ''))}/cancel`, { method: 'POST', body: {} });
      throw new Error(`未知任务动作：${args.action}`);
    }

    case 'bizhi_desktop':
      return api('/api/desktop', { method: 'POST', body: args });

    case 'bizhi_sentinel': {
      if (args.action === 'status') return api('/api/sentinel');
      if (args.action === 'configure') return api('/api/sentinel/config', { method: 'POST', body: { mode: args.mode, enabled: args.enabled, host: args.host, user: args.user, keyFile: args.keyFile } });
      if (args.action === 'heartbeat' || args.action === 'backup') return api('/api/sentinel/run', { method: 'POST', body: { what: args.action } });
      throw new Error(`未知哨兵动作：${args.action}`);
    }

    case 'bizhi_open_panel': {
      const [status, settings, selfNotes, inbox, momLetter, qqSetup] = await Promise.all([
        api('/api/status').catch(() => null),
        api('/api/settings').catch(() => null),
        api('/api/self-notes?versions=1').catch(() => null),
        api('/api/agent/inbox').catch(() => null),
        api('/api/mom-letter').catch(() => null),
        api('/api/qq/setup').catch(() => null),
      ]);
      return {
        ok: true,
        status,
        settings: settings ? { ...settings, momLetter: momLetter?.content ?? '' } : null,
        selfNotes,
        inbox,
        qqSetup,
        provider: qqSetup?.provider || null,
        consoleUrl: BASE_URL + '/',
      };
    }

    default:
      throw new Error(`未知工具：${name}`);
  }
}

async function readResource(uri) {
  if (uri === 'bizhi://status') {
    const data = await api('/api/status');
    return { uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) };
  }
  if (uri === 'bizhi://settings') {
    const data = await api('/api/settings');
    return { uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) };
  }
  if (uri === 'bizhi://persona') {
    const data = await api('/api/settings');
    return { uri, mimeType: 'text/markdown', text: String(data.persona || '') };
  }
  if (uri === 'bizhi://self-notes') {
    const data = await api('/api/self-notes?versions=1');
    return { uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) };
  }
  if (uri === 'bizhi://memory/overview') {
    const data = await api('/api/memory/overview');
    return { uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) };
  }
  if (uri === 'ui://bizhi/panel.html') {
    const html = fs.readFileSync(path.join(SRC_DIR, 'ui', 'mcp-panel.html'), 'utf8');
    return { uri, mimeType: 'text/html;profile=mcp-app', text: html, _meta: { ui: { prefersBorder: false } } };
  }
  throw new Error(`资源不存在：${uri}`);
}

async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  // Response to a server-initiated request (such as sampling/createMessage)
  if (msg.id !== undefined && !msg.method) {
    const pending = pendingClientRequests.get(msg.id);
    if (!pending) return;
    pendingClientRequests.delete(msg.id);
    clearTimeout(pending.timer);
    if (msg.error) pending.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
    else pending.resolve(msg.result);
    return;
  }

  const { id, method, params } = msg;
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return;

  if (id === undefined) return;

  try {
    if (method === 'initialize') {
      clientCapabilities = params?.capabilities || {};
      const requested = String(params?.protocolVersion || PROTOCOL_VERSION);
      sendResponse(id, {
        protocolVersion: requested || PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: 'BiZhi（小知）全功能插件已连接。涉及小知聊天、记忆、设置、QQ、小红书、X、抖音、空间、语音或陪伴时请优先使用 bizhi_* 工具；其余通用开发/写作任务请勿调用本插件。',
      });
      ensureDaemon().catch((error) => console.error('后台预热守护进程失败:', error.message));
      return;
    }

    if (method === 'ping') return sendResponse(id, {});

    if (method === 'tools/list') {
      return sendResponse(id, { tools: TOOLS });
    }

    if (method === 'tools/call') {
      const toolName = String(params?.name || '');
      const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      try {
        const result = await runTool(toolName, args);
        const structuredContent = (result && typeof result === 'object' && !Array.isArray(result))
          ? result
          : { data: result };
        return sendResponse(id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          structuredContent,
          isError: false,
        });
      } catch (error) {
        return sendResponse(id, {
          content: [{ type: 'text', text: `执行失败：${error.message}` }],
          isError: true,
        });
      }
    }

    if (method === 'resources/list') {
      return sendResponse(id, { resources: RESOURCES });
    }

    if (method === 'resources/read') {
      const item = await readResource(String(params?.uri || ''));
      return sendResponse(id, { contents: [item] });
    }

    return sendError(id, -32601, `Method not found: ${method}`);
  } catch (error) {
    return sendError(id, -32603, error.message || 'Internal error');
  }
}

let rxBuffer = Buffer.alloc(0);
function drainStdinBuffer() {
  while (rxBuffer.length > 0) {
    const asText = rxBuffer.toString('utf8');
    if (/^content-length:/i.test(asText)) {
      framingMode = 'lsp';
      const sepCrlf = rxBuffer.indexOf('\r\n\r\n');
      const sepLf = rxBuffer.indexOf('\n\n');
      const sep = sepCrlf >= 0 ? sepCrlf : sepLf;
      const sepLen = sepCrlf >= 0 ? 4 : 2;
      if (sep < 0) return;
      const header = rxBuffer.slice(0, sep).toString('utf8');
      const lenMatch = header.match(/content-length:\s*(\d+)/i);
      if (!lenMatch) {
        rxBuffer = rxBuffer.slice(sep + sepLen);
        continue;
      }
      const len = Number(lenMatch[1]);
      if (rxBuffer.length < sep + sepLen + len) return;
      const body = rxBuffer.slice(sep + sepLen, sep + sepLen + len).toString('utf8');
      rxBuffer = rxBuffer.slice(sep + sepLen + len);
      try {
        const msg = JSON.parse(body);
        handleRpcMessage(msg).catch((err) => console.error('RPC 处理异常:', err.message));
      } catch (err) {
        console.error('JSON-RPC 解析失败:', err.message);
      }
      continue;
    }
    const nl = rxBuffer.indexOf('\n');
    if (nl < 0) return;
    const line = rxBuffer.slice(0, nl).toString('utf8').replace(/\r$/, '').trim();
    rxBuffer = rxBuffer.slice(nl + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      handleRpcMessage(msg).catch((err) => console.error('RPC 处理异常:', err.message));
    } catch (err) {
      console.error('JSON-RPC 解析失败:', err.message);
    }
  }
}

async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  await stopDaemon();
  process.exit(code);
}

process.stdin.on('data', (chunk) => {
  rxBuffer = Buffer.concat([rxBuffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8')]);
  drainStdinBuffer();
});
process.stdin.on('end', () => { shutdown(0); });
process.stdin.on('close', () => { shutdown(0); });
process.on('SIGINT', () => { shutdown(0); });
process.on('SIGTERM', () => { shutdown(0); });
process.on('uncaughtException', (err) => {
  console.error('MCP 未捕获异常:', err.stack || err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('MCP 未处理 Promise 拒绝:', String(reason));
});
