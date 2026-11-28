import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const { env, loadSettings, saveSettings } = await import('../src/config.js');
const { DeepSeek } = await import('../src/llm.js');
const { closeDb } = await import('../src/db.js');
const {
  agentBackendOrder,
  agentBridgeDepth,
  callAgentCli,
  callMcpSampling,
  normalizeCliOutput,
  resolveCliSpec,
} = await import('../src/agent-llm.js');
const { parseAgentBridgeCommand, enqueueAgentTask, completeAgentTask, listAgentTasks } = await import('../src/agent-bridge.js');

const origApiKey = env.apiKey;
const origSamplingUrl = process.env.BIZHI_MCP_SAMPLING_URL;
const origSamplingToken = process.env.BIZHI_MCP_SAMPLING_TOKEN;
const origDepth = process.env.BIZHI_AGENT_BRIDGE_DEPTH;

function restoreEnv() {
  env.apiKey = origApiKey;
  if (origSamplingUrl === undefined) delete process.env.BIZHI_MCP_SAMPLING_URL;
  else process.env.BIZHI_MCP_SAMPLING_URL = origSamplingUrl;
  if (origSamplingToken === undefined) delete process.env.BIZHI_MCP_SAMPLING_TOKEN;
  else process.env.BIZHI_MCP_SAMPLING_TOKEN = origSamplingToken;
  if (origDepth === undefined) delete process.env.BIZHI_AGENT_BRIDGE_DEPTH;
  else process.env.BIZHI_AGENT_BRIDGE_DEPTH = origDepth;
  saveSettings({ model: { ...loadSettings().model, backend: 'auto', agentCli: 'auto', agentCliCommand: '', apiKey: '' } });
}

test.after(() => {
  restoreEnv();
  closeDb();
});

test('免 API Key 时：有 MCP Sampling 即可用，backend=api 时才强制要求 Key', () => {
  env.apiKey = '';
  delete process.env.BIZHI_MCP_SAMPLING_URL;
  delete process.env.BIZHI_MCP_SAMPLING_TOKEN;
  saveSettings({ model: { ...loadSettings().model, backend: 'auto', apiKey: '' } });
  const llm = new DeepSeek({ apiKey: '' });
  assert.equal(llm.configured, false);

  process.env.BIZHI_MCP_SAMPLING_URL = 'http://127.0.0.1:1/sample';
  process.env.BIZHI_MCP_SAMPLING_TOKEN = 'tok';
  assert.equal(llm.configured, true);
  assert.deepEqual(agentBackendOrder({ apiKey: '' }), ['mcp-sampling']);

  saveSettings({ model: { ...loadSettings().model, backend: 'api', apiKey: '' } });
  assert.equal(llm.configured, false);
  restoreEnv();
});

test('MCP Sampling 通道：正确传递系统提示词、整理 JSON 输出并零花费入账', async () => {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.push({ auth: req.headers.authorization, body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      model: 'host-agent-opus',
      content: '```json\n{"reply":true,"reason":"测试"}\n```',
    }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    process.env.BIZHI_MCP_SAMPLING_URL = `http://127.0.0.1:${port}/sample`;
    process.env.BIZHI_MCP_SAMPLING_TOKEN = 'secret-sample-tok';
    env.apiKey = '';
    saveSettings({ model: { ...loadSettings().model, backend: 'mcp-sampling', apiKey: '' } });

    const llm = new DeepSeek({ apiKey: '' });
    const res = await llm.json([
      { role: 'system', content: '你是测试系统' },
      { role: 'user', content: '你好' },
    ], { kind: 'chat', mock: false });

    assert.equal(seen.length, 1);
    assert.equal(seen[0].auth, 'Bearer secret-sample-tok');
    assert.match(seen[0].body.systemPrompt, /你是测试系统/);
    assert.equal(seen[0].body.jsonMode, true);
    assert.deepEqual(JSON.parse(res.content), { reply: true, reason: '测试' });
    assert.equal(res.costCny, 0);
    assert.equal(res.model, 'host-agent-opus');

    // 流式调用走 Sampling 桥也能正常输出 delta + done
    const events = [];
    for await (const ev of llm.stream([{ role: 'user', content: '再说一遍' }])) {
      events.push(ev);
    }
    assert.ok(events.some((e) => e.type === 'content'));
    assert.equal(events.at(-1).type, 'done');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    restoreEnv();
  }
});

test('SAMPLING_UNSUPPORTED 时 auto 模式自动降级到 API 兜底', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/sample') {
      res.writeHead(501, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, code: 'SAMPLING_UNSUPPORTED', error: 'no sampling' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      model: 'fallback-api',
      choices: [{ message: { content: '降级成功' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 5, completion_tokens: 4 },
    }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    process.env.BIZHI_MCP_SAMPLING_URL = `http://127.0.0.1:${port}/sample`;
    process.env.BIZHI_MCP_SAMPLING_TOKEN = 'tok';
    saveSettings({ model: { ...loadSettings().model, backend: 'auto', apiBase: `http://127.0.0.1:${port}`, apiKey: 'fallback-key' } });
    const llm = new DeepSeek({ apiKey: 'fallback-key', baseUrl: `http://127.0.0.1:${port}` });
    const out = await llm.chat([{ role: 'user', content: 'hi' }]);
    assert.equal(out.content, '降级成功');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    restoreEnv();
  }
});

test('Agent CLI 桥接：stdin 传提示词、设置递归深度防死循环、ANSI 清理与 JSON 抽取', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizhi-cli-test-'));
  const script = path.join(dir, 'fake-agent.mjs');
  fs.writeFileSync(script, [
    "let input = '';",
    "process.stdin.on('data', (c) => { input += c; });",
    "process.stdin.on('end', () => {",
    "  const depth = process.env.BIZHI_AGENT_BRIDGE_DEPTH;",
    "  process.stdout.write('\\x1B[32m' + JSON.stringify({ ok: true, depth, gotPrompt: input.includes('测试问题') }) + '\\x1B[0m\\n');",
    "});",
  ].join('\n'), 'utf8');
  try {
    saveSettings({ model: { ...loadSettings().model, backend: 'agent-cli', agentCli: 'custom', agentCliCommand: `"${process.execPath}" "${script}"` } });
    const result = await callAgentCli([{ role: 'user', content: '测试问题' }], { responseFormat: { type: 'json_object' } });
    const parsed = JSON.parse(result.content);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.depth, '1');
    assert.equal(parsed.gotPrompt, true);
    assert.equal(result.costCny, 0);

    // 递归保护：depth >= 1 必须拒绝
    process.env.BIZHI_AGENT_BRIDGE_DEPTH = '1';
    assert.equal(agentBridgeDepth(), 1);
    await assert.rejects(() => callAgentCli([{ role: 'user', content: 'loop' }]), { code: 'AGENT_RECURSION_BLOCKED' });
  } finally {
    delete process.env.BIZHI_AGENT_BRIDGE_DEPTH;
    fs.rmSync(dir, { recursive: true, force: true });
    restoreEnv();
  }
});

test('normalizeCliOutput 清理 ANSI 并从包裹文本中抽取 JSON', () => {
  const raw = '\x1B[36m思考完了：\x1B[0m\n```json\n{"a":1,"b":"ok"}\n```';
  assert.deepEqual(JSON.parse(normalizeCliOutput(raw, { jsonMode: true })), { a: 1, b: 'ok' });

  const agySpec = resolveCliSpec({ backend: 'agent-cli', agentCli: 'agy' }, { detectedClis: [{ id: 'agy', path: 'agy.exe' }], prompt: 'hello' });
  assert.equal(agySpec.useStdin, false);
  assert.ok(agySpec.args.includes('-p=hello'));

  const codexSpec = resolveCliSpec({ backend: 'agent-cli', agentCli: 'codex' }, { detectedClis: [{ id: 'codex', path: 'codex.exe' }], prompt: 'hello' });
  assert.equal(codexSpec.useStdin, true);
  assert.equal(codexSpec.args.at(-1), '-');
});

test('QQ 远程控制 Agent 指令解析与收件箱队列闭环', () => {
  assert.deepEqual(parseAgentBridgeCommand('/agent 帮我看看项目测试状态', { qq: { agentBridgeMode: 'command', agentBridgePrefix: '/agent' } }), {
    prompt: '帮我看看项目测试状态',
    trigger: 'prefix',
  });
  assert.deepEqual(parseAgentBridgeCommand('让agent帮我写一份周报', { qq: { agentBridgeMode: 'command' } }), {
    prompt: '帮我写一份周报',
    trigger: 'natural',
  });
  assert.equal(parseAgentBridgeCommand('/agent 看看状态', { qq: { agentBridgeMode: 'off' } }), null);

  const task = enqueueAgentTask({ prompt: '远程检查状态', userId: '10002', receiptKey: 'rcpt-1' });
  const dup = enqueueAgentTask({ prompt: '远程检查状态', userId: '10002', receiptKey: 'rcpt-1' });
  assert.equal(dup.id, task.id, '相同 receiptKey 不应重复入队');
  const done = completeAgentTask(task.id, { reply: '全部正常' });
  assert.equal(done.status, 'replied');
  assert.ok(listAgentTasks({ status: 'replied' }).some((t) => t.id === task.id));
});
