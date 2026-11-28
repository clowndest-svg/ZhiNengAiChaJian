import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

function createMcpClient(child, { onSampling = null } = {}) {
  let seq = 1;
  let buf = '';
  const pending = new Map();

  child.stdout.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    let nl = buf.indexOf('\n');
    while (nl >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      nl = buf.indexOf('\n');
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.method === 'sampling/createMessage' && msg.id !== undefined) {
        Promise.resolve(onSampling ? onSampling(msg.params) : { role: 'assistant', model: 'test-host-agent', content: { type: 'text', text: '测试宿主回复' } })
          .then((result) => {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\n');
          })
          .catch((error) => {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: error.message } }) + '\n');
          });
        continue;
      }
      if (msg.id !== undefined && pending.has(msg.id)) {
        const { resolve, reject, timer } = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(timer);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    }
  });

  function call(method, params = {}, timeoutMs = 25000) {
    const id = seq++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`MCP 调用超时: ${method}`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  function notify(method, params = {}) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  return { call, notify };
}

test('MCP Server 完整闭环：托管守护进程、23 个工具、Agent 内全部设置与退出清理', async () => {
  const port = await getFreePort();
  const dataDir = fs.mkdtempSync(path.join(ROOT, 'data', 'test-isolated-mcp-'));
  const settingsFile = path.join(dataDir, 'settings.json');
  const personaFile = path.join(dataDir, 'persona.md');
  const momFile = path.join(dataDir, 'mom-letter.md');
  fs.copyFileSync(path.join(ROOT, 'config', 'persona.md'), personaFile);
  fs.copyFileSync(path.join(ROOT, 'config', 'mom-letter.md'), momFile);

  let stderr = '';
  const child = spawn(process.execPath, ['src/mcp-server.js'], {
    cwd: ROOT,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      BIZHI_TEST_MODE: '1',
      BIZHI_NO_BACKUP: '1',
      LLM_MOCK: '1',
      BIZHI_MCP_PORT: String(port),
      BIZHI_DATA_DIR: dataDir,
      BIZHI_SETTINGS_FILE: settingsFile,
      BIZHI_PERSONA_FILE: personaFile,
      BIZHI_MOM_LETTER_FILE: momFile,
    },
  });
  child.stderr.on('data', (c) => { stderr += c.toString('utf8'); });

  const client = createMcpClient(child);
  try {
    const init = await client.call('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: { sampling: {} },
      clientInfo: { name: 'test-agent', version: '1.0.0' },
    });
    assert.equal(init.serverInfo.name, 'bizhi-companion');
    client.notify('notifications/initialized', {});

    const list = await client.call('tools/list');
    assert.ok(list.tools.length >= 24, `工具数量不足: ${list.tools.length}`);
    assert.ok(list.tools.some((t) => t.name === 'bizhi_settings_update'));
    assert.ok(list.tools.some((t) => t.name === 'bizhi_qq_agent_inbox'));
    const panelTool = list.tools.find((t) => t.name === 'bizhi_open_panel');
    assert.ok(panelTool, '缺少 Antigravity MCP App 入口工具 bizhi_open_panel');
    assert.equal(panelTool._meta?.ui?.resourceUri, 'ui://bizhi/panel.html');
    assert.ok(panelTool._meta?.['com.google.antigravity/ui']?.entrypoints?.some((e) => e.type === 'aux_pane'));

    const resList = await client.call('resources/list');
    assert.ok(resList.resources.some((r) => r.uri === 'bizhi://status'));
    const uiResMeta = resList.resources.find((r) => r.uri === 'ui://bizhi/panel.html');
    assert.equal(uiResMeta?.mimeType, 'text/html;profile=mcp-app');

    const uiRes = await client.call('resources/read', { uri: 'ui://bizhi/panel.html' });
    assert.match(uiRes.contents[0].text, /ui\/initialize/);

    const panelCall = await client.call('tools/call', { name: 'bizhi_open_panel', arguments: {} });
    assert.equal(panelCall.isError, false);
    assert.equal(panelCall.structuredContent?.ok, true);
    assert.equal(panelCall.structuredContent?.status?.app?.name, '小知');

    const callTool = async (name, args = {}) => {
      const res = await client.call('tools/call', { name, arguments: args });
      assert.equal(res.isError, false, `${name} 报错: ${res.content?.[0]?.text}\nSTDERR:\n${stderr}`);
      return JSON.parse(res.content[0].text);
    };

    const status = await callTool('bizhi_status');
    assert.equal(status.app.name, '小知');
    assert.ok(status.agent);

    // 在 Agent 内完成设置更新与回读，无需网页控制台
    const updated = await callTool('bizhi_settings_update', {
      patch: {
        companion: { nickname: '大笨蛋' },
        model: { backend: 'auto', agentCliTimeoutSeconds: 90 },
        qq: { agentBridgeMode: 'inbox', agentBridgePrefix: '/do' },
      },
      persona: '# 小知\n\nAgent 插件内修改的新人设。',
      momLetter: '给小知的一封新信。',
    });
    assert.equal(updated.ok, true);

    const readBack = await callTool('bizhi_settings_get', { section: 'all' });
    assert.equal(readBack.settings.companion.nickname, '大笨蛋');
    assert.equal(readBack.settings.model.agentCliTimeoutSeconds, 90);
    assert.equal(readBack.settings.qq.agentBridgeMode, 'inbox');
    assert.equal(readBack.settings.qq.agentBridgePrefix, '/do');
    assert.match(readBack.persona, /Agent 插件内修改的新人设/);
    assert.match(readBack.momLetter, /给小知的一封新信/);

    const chatRes = await callTool('bizhi_chat', { text: '你好小知，测试一下插件对话' });
    assert.equal(chatRes.ok, true);
    assert.ok(chatRes.text.length > 0);

    const memAdded = await callTool('bizhi_memory', { action: 'add', layer: 'core', content: '他喜欢通过 Agent 插件操控一切' });
    assert.equal(memAdded.ok, true);
    const memOverview = await callTool('bizhi_memory', { action: 'overview' });
    assert.ok(memOverview.core.some((m) => m.content.includes('Agent 插件')));

    const selfNotes = await callTool('bizhi_self_notes', { action: 'get' });
    assert.ok('text' in selfNotes);

    const inbox = await callTool('bizhi_qq_agent_inbox', { action: 'list' });
    assert.ok(Array.isArray(inbox.tasks));

    const statusRes = await client.call('resources/read', { uri: 'bizhi://status' });
    assert.ok(JSON.parse(statusRes.contents[0].text).app);

    // 关闭 stdin，验证 MCP 与托管的子守护进程一起优雅退出并清理运行锁
    const exitCode = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('MCP 退出超时')), 8000);
      child.once('exit', (code) => { clearTimeout(t); resolve(code); });
      child.stdin.end();
    });
    assert.equal(exitCode, 0);
    assert.equal(fs.existsSync(path.join(dataDir, 'app-runtime.lock')), false, '退出后运行锁未清理');
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('MCP Sampling 端到端闭环：无 API Key 且关闭 LLM_MOCK 时通过宿主 Agent 完成对话', async () => {
  const port = await getFreePort();
  const dataDir = fs.mkdtempSync(path.join(ROOT, 'data', 'test-isolated-sampling-'));
  const settingsFile = path.join(dataDir, 'settings.json');
  const personaFile = path.join(dataDir, 'persona.md');
  const momFile = path.join(dataDir, 'mom-letter.md');
  fs.copyFileSync(path.join(ROOT, 'config', 'persona.md'), personaFile);
  fs.copyFileSync(path.join(ROOT, 'config', 'mom-letter.md'), momFile);
  fs.writeFileSync(settingsFile, JSON.stringify({ model: { backend: 'mcp-sampling' } }), 'utf8');

  const child = spawn(process.execPath, ['src/mcp-server.js'], {
    cwd: ROOT,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      BIZHI_TEST_MODE: '1',
      BIZHI_NO_BACKUP: '1',
      LLM_MOCK: '0',
      DEEPSEEK_API_KEY: '',
      BIZHI_MCP_PORT: String(port),
      BIZHI_DATA_DIR: dataDir,
      BIZHI_SETTINGS_FILE: settingsFile,
      BIZHI_PERSONA_FILE: personaFile,
      BIZHI_MOM_LETTER_FILE: momFile,
    },
  });

  const samplingCalls = [];
  const client = createMcpClient(child, {
    onSampling: (params) => {
      samplingCalls.push(params);
      return { role: 'assistant', model: 'host-claude-or-gemini', content: { type: 'text', text: '当然在呀，我直接用的是宿主 Agent 的大脑。' } };
    },
  });

  try {
    await client.call('initialize', { protocolVersion: '2024-11-05', capabilities: { sampling: {} }, clientInfo: { name: 'sampling-host', version: '1.0' } });
    client.notify('notifications/initialized', {});

    const res = await client.call('tools/call', { name: 'bizhi_chat', arguments: { text: '测试无 Key 走 Sampling' } });
    assert.equal(res.isError, false, res.content?.[0]?.text);
    const body = JSON.parse(res.content[0].text);
    assert.equal(body.text, '当然在呀，我直接用的是宿主 Agent 的大脑。');
    assert.equal(body.costCny, 0);
    assert.ok(samplingCalls.length >= 1, '未经过宿主 Agent sampling/createMessage');

    await new Promise((resolve) => {
      const t = setTimeout(resolve, 6000);
      child.once('exit', () => { clearTimeout(t); resolve(); });
      child.stdin.end();
    });
  } finally {
    if (child.exitCode === null) child.kill();
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
