import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { env } from './config.js';
import { logger } from './logger.js';
import { resolveLlmBackend } from './model-config.js';
import { estimateMessagesTokens, estimateTokens, parseJsonLoose } from './util.js';

const ANSI_RE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
const KNOWN_AGENTS = ['agy', 'claude', 'codex', 'dsh'];

export function agentBridgeDepth() {
  const n = Number(process.env.BIZHI_AGENT_BRIDGE_DEPTH || 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function samplingAvailable() {
  return Boolean((process.env.BIZHI_MCP_SAMPLING_URL || '').trim() && (process.env.BIZHI_MCP_SAMPLING_TOKEN || '').trim());
}

function splitCommandArgs(command) {
  const tokens = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = re.exec(String(command || '')))) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

function findExecutable(name) {
  if (name === 'codex') {
    const explicit = (process.env.BIZHI_CODEX_PATH || '').trim();
    if (explicit && fs.existsSync(explicit)) return explicit;
    const bundled = 'D:\\RuanJian\\ShuJuChunChu\\codex\\plugins\\.plugin-appserver\\codex.exe';
    if (process.platform === 'win32' && fs.existsSync(bundled)) return bundled;
  }
  const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
  const res = spawnSync(cmd, [name], { encoding: 'utf8', windowsHide: true, timeout: 3000 });
  if (res.status !== 0) return '';
  const lines = String(res.stdout || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (process.platform === 'win32') {
    const preferred = lines.find((line) => /\.(exe|cmd|bat)$/i.test(line));
    return preferred || lines[0] || '';
  }
  return lines[0] || '';
}

let cachedClis = null;
let cachedAt = 0;

export function detectAgentClis({ refresh = false, allowInTest = false } = {}) {
  const testAllowed = allowInTest || process.env.BIZHI_AGENT_CLI_TEST_ALLOW === '1';
  const isTest = env.testMode || Boolean(process.env.NODE_TEST_CONTEXT);
  if (isTest && !testAllowed) return [];
  if (!refresh && cachedClis && Date.now() - cachedAt < 60000) return cachedClis;
  const found = [];
  for (const id of KNOWN_AGENTS) {
    const exe = findExecutable(id);
    if (exe) found.push({ id, path: exe });
  }
  cachedClis = found;
  cachedAt = Date.now();
  return found;
}

export function resetAgentCliCache() {
  cachedClis = null;
  cachedAt = 0;
}

function flattenContent(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return String(content || '');
  const parts = [];
  for (const part of content) {
    if (!part) continue;
    if (part.type === 'text' && part.text) parts.push(String(part.text));
    else if (part.type === 'image_url') parts.push('[附带了一张图片]');
  }
  return parts.join('\n');
}

export function extractSamplingParts(messages = []) {
  const systemParts = [];
  const turns = [];
  for (const message of messages || []) {
    if (!message) continue;
    const text = flattenContent(message.content);
    if (message.role === 'system') {
      if (text) systemParts.push(text);
    } else if (message.role === 'user' || message.role === 'assistant') {
      turns.push({ role: message.role, content: message.content });
    }
  }
  return { systemPrompt: systemParts.join('\n\n'), messages: turns };
}

export function buildCliPrompt(messages = [], { jsonMode = false } = {}) {
  const parts = [];
  for (const message of messages || []) {
    if (!message) continue;
    const label = message.role === 'system' ? 'SYSTEM' : message.role === 'assistant' ? 'ASSISTANT' : 'USER';
    const body = flattenContent(message.content).trim();
    if (!body) continue;
    parts.push(`[${label}]\n${body}`);
  }
  if (jsonMode) {
    parts.push('[OUTPUT_FORMAT]\n请严格只输出一个合法 JSON 对象，不要包含 markdown 代码块标记，不要输出任何额外说明。');
  }
  return parts.join('\n\n');
}

export function normalizeCliOutput(raw, { jsonMode = false } = {}) {
  const clean = String(raw || '').replace(ANSI_RE, '').trim();
  if (!clean || !jsonMode) return clean;
  try {
    const parsed = parseJsonLoose(clean);
    if (parsed && typeof parsed === 'object') return JSON.stringify(parsed);
  } catch {
    // 保留原文交给上层报错或兜底
  }
  return clean;
}

export async function callMcpSampling(messages, opts = {}) {
  const url = (process.env.BIZHI_MCP_SAMPLING_URL || '').trim();
  const token = (process.env.BIZHI_MCP_SAMPLING_TOKEN || '').trim();
  if (!url || !token) {
    throw Object.assign(new Error('MCP Sampling 通道尚未就绪'), { code: 'SAMPLING_UNAVAILABLE', fallbackable: true });
  }
  const { systemPrompt, messages: turns } = extractSamplingParts(messages);
  const jsonMode = opts.responseFormat?.type === 'json_object';
  const finalSystem = jsonMode
    ? `${systemPrompt}\n\n严格只输出合法 JSON 对象，不要 markdown，不要额外文字。`.trim()
    : systemPrompt;
  const timeoutMs = Math.max(10000, Number(opts.timeoutMs || 120000));
  const deadline = AbortSignal.timeout(timeoutMs);
  const signal = opts.signal ? AbortSignal.any([opts.signal, deadline]) : deadline;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      systemPrompt: finalSystem,
      messages: turns,
      maxTokens: Math.max(256, Number(opts.maxTokens || 1400)),
      temperature: opts.temperature ?? 0.9,
      jsonMode,
      tools: opts.tools || undefined,
    }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    const code = String(data?.code || `HTTP_${res.status}`);
    const fallbackable = code === 'SAMPLING_UNSUPPORTED' || code === 'SAMPLING_UNAVAILABLE' || res.status === 501;
    throw Object.assign(new Error(data?.error || `MCP Sampling 返回 HTTP ${res.status}`), {
      code,
      status: res.status,
      fallbackable,
    });
  }
  let content = String(data.content || '').trim();
  if (jsonMode && content) content = normalizeCliOutput(content, { jsonMode: true });
  if (!content && !(opts.tools?.length && Array.isArray(data.toolCalls) && data.toolCalls.length)) {
    throw Object.assign(new Error('宿主 Agent 未返回有效内容'), { code: 'EMPTY_REPLY', retryable: true });
  }
  const promptTokens = estimateMessagesTokens(messages);
  const completionTokens = estimateTokens(content);
  return {
    content,
    reasoning: '',
    toolCalls: Array.isArray(data.toolCalls) ? data.toolCalls : [],
    usage: { prompt: promptTokens, completion: completionTokens, hit: 0, miss: promptTokens, reasoning: 0, total: promptTokens + completionTokens },
    model: String(data.model || 'agent-mcp-sampling'),
    costCny: 0,
    usageEstimated: true,
    requestedAt: new Date().toISOString(),
    priceVersion: 'agent-zero-cost',
    provider: 'mcp-sampling',
  };
}

function buildCliInvocation(agentId, exe, customCommand = '', prompt = '') {
  if (agentId === 'custom' || (!exe && customCommand)) {
    const parts = splitCommandArgs(customCommand);
    if (!parts.length) throw new Error('自定义 Agent CLI 命令为空');
    return { exe: parts[0], args: parts.slice(1), useStdin: true };
  }
  if (agentId === 'agy') {
    return {
      exe,
      args: ['--output-format', 'text', '--disable-slash-commands', `-p=${String(prompt || '').slice(0, 28000)}`],
      useStdin: false,
    };
  }
  if (agentId === 'claude') {
    return { exe, args: ['-p', '--output-format', 'text'], useStdin: true };
  }
  if (agentId === 'codex') {
    return { exe, args: ['exec', '--skip-git-repo-check', '-'], useStdin: true };
  }
  if (agentId === 'dsh') {
    return { exe, args: ['exec', '--stdin'], useStdin: true };
  }
  throw new Error(`不支持的 Agent CLI：${agentId}`);
}

export function resolveCliSpec(runtime = resolveLlmBackend(), opts = {}) {
  const customCommand = String(opts.agentCliCommand ?? runtime.agentCliCommand ?? '').trim();
  const preference = String(opts.agentCli ?? runtime.agentCli ?? 'auto');
  const prompt = opts.prompt || '';
  if (preference === 'custom' && customCommand) {
    return { id: 'custom', ...buildCliInvocation('custom', '', customCommand, prompt) };
  }
  const allowInTest = Boolean(opts.allowCliInTest);
  const detected = opts.detectedClis || detectAgentClis({ allowInTest });
  if (preference !== 'auto') {
    const hit = detected.find((item) => item.id === preference);
    if (!hit) {
      if (customCommand) return { id: 'custom', ...buildCliInvocation('custom', '', customCommand, prompt) };
      throw Object.assign(new Error(`未检测到指定的 Agent CLI：${preference}`), { code: 'AGENT_CLI_MISSING', fallbackable: true });
    }
    return { id: hit.id, ...buildCliInvocation(hit.id, hit.path, '', prompt) };
  }
  const first = detected[0];
  if (first) return { id: first.id, ...buildCliInvocation(first.id, first.path, '', prompt) };
  if (customCommand) return { id: 'custom', ...buildCliInvocation('custom', '', customCommand, prompt) };
  throw Object.assign(new Error('未检测到可用的 Agent CLI（agy / claude / codex / dsh）'), { code: 'AGENT_CLI_MISSING', fallbackable: true });
}

export async function callAgentCli(messages, opts = {}) {
  const depth = agentBridgeDepth();
  if (depth >= 1) {
    throw Object.assign(new Error('检测到 Agent 桥接递归调用（BIZHI_AGENT_BRIDGE_DEPTH >= 1），已阻止'), {
      code: 'AGENT_RECURSION_BLOCKED',
      fallbackable: false,
    });
  }
  const runtime = resolveLlmBackend();
  const jsonMode = opts.responseFormat?.type === 'json_object';
  const prompt = buildCliPrompt(messages, { jsonMode });
  const spec = resolveCliSpec(runtime, { ...opts, prompt });
  const timeoutMs = Math.max(15000, Number(opts.timeoutMs || runtime.agentCliTimeoutSeconds * 1000 || 120000));
  const spawnImpl = opts.spawnImpl || spawn;

  const raw = await new Promise((resolve, reject) => {
    let settled = false;
    let stdout = '';
    let stderr = '';
    let child;
    const finish = (err, text) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve(text);
    };
    const onAbort = () => {
      try { child?.kill(); } catch { /* ignore */ }
      finish(Object.assign(new Error('Agent CLI 调用已取消'), { code: 'ABORTED' }));
    };
    if (opts.signal?.aborted) return onAbort();
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      try { child?.kill(); } catch { /* ignore */ }
      finish(Object.assign(new Error(`Agent CLI（${spec.id}）响应超时`), { code: 'TIMEOUT', retryable: true }));
    }, timeoutMs);

    try {
      const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(spec.exe);
      child = spawnImpl(spec.exe, spec.args, {
        windowsHide: true,
        shell: useShell,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          BIZHI_AGENT_BRIDGE_DEPTH: String(depth + 1),
          NO_COLOR: '1',
        },
      });
    } catch (error) {
      finish(Object.assign(new Error(`启动 Agent CLI（${spec.id}）失败：${error.message}`), { code: 'AGENT_CLI_SPAWN' }));
      return;
    }

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
      if (stdout.length > 512 * 1024) stdout = stdout.slice(-512 * 1024);
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 32 * 1024) stderr = stderr.slice(-16 * 1024);
    });
    child.stdin?.on('error', () => {});
    child.on('error', (error) => {
      finish(Object.assign(new Error(`Agent CLI（${spec.id}）执行错误：${error.message}`), { code: 'AGENT_CLI_ERROR' }));
    });
    child.on('close', (code) => {
      if (code === 0) {
        finish(null, stdout);
      } else {
        const detail = logger.redact((stderr || stdout || `exit ${code}`).replace(/\s+/g, ' ').slice(0, 240));
        finish(Object.assign(new Error(`Agent CLI（${spec.id}）退出码 ${code}：${detail}`), { code: 'AGENT_CLI_FAILED' }));
      }
    });
    try {
      if (spec.useStdin) child.stdin?.end(prompt, 'utf8');
      else child.stdin?.end();
    } catch {
      // ignore
    }
  });

  const content = normalizeCliOutput(raw, { jsonMode });
  if (!content) {
    throw Object.assign(new Error(`Agent CLI（${spec.id}）未输出有效正文`), { code: 'EMPTY_REPLY', retryable: true });
  }
  const promptTokens = estimateMessagesTokens(messages);
  const completionTokens = estimateTokens(content);
  return {
    content,
    reasoning: '',
    toolCalls: [],
    usage: { prompt: promptTokens, completion: completionTokens, hit: 0, miss: promptTokens, reasoning: 0, total: promptTokens + completionTokens },
    model: `agent-cli:${spec.id}`,
    costCny: 0,
    usageEstimated: true,
    requestedAt: new Date().toISOString(),
    priceVersion: 'agent-zero-cost',
    provider: 'agent-cli',
  };
}

export function agentBackendOrder(defaults = {}, opts = {}) {
  const runtime = resolveLlmBackend(defaults);
  const hasApi = Boolean(runtime.apiKey);
  const hasSampling = samplingAvailable();
  const hasCli = (() => {
    try {
      resolveCliSpec(runtime, opts);
      return agentBridgeDepth() < 1;
    } catch {
      return false;
    }
  })();

  if (runtime.backend === 'mcp-sampling') return hasSampling ? ['mcp-sampling'] : [];
  if (runtime.backend === 'agent-cli') return hasCli ? ['agent-cli'] : [];
  if (runtime.backend === 'api') return hasApi ? ['api'] : [];

  const order = [];
  if (hasSampling) order.push('mcp-sampling');
  if (hasCli) order.push('agent-cli');
  if (hasApi) order.push('api');
  return order;
}

export function agentLlmAvailable(defaults = {}, opts = {}) {
  const order = agentBackendOrder(defaults, opts);
  return order.some((item) => item === 'mcp-sampling' || item === 'agent-cli');
}

export function agentLlmStatus(defaults = {}) {
  const runtime = resolveLlmBackend(defaults);
  const clis = detectAgentClis();
  const order = agentBackendOrder(defaults);
  return {
    configuredBackend: runtime.backend,
    activeOrder: order,
    primary: order[0] || 'unconfigured',
    samplingAvailable: samplingAvailable(),
    detectedClis: clis.map((item) => ({ id: item.id, path: path.basename(item.path) })),
    preferredCli: runtime.agentCli,
    customCommandConfigured: Boolean(runtime.agentCliCommand),
    apiConfigured: Boolean(runtime.apiKey),
    recursionDepth: agentBridgeDepth(),
  };
}
