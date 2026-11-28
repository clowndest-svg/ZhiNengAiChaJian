import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const {
  buildMcpEnv,
  claudeDesktopConfigPaths,
  installAgentTargets,
  removeCodexToml,
  removeDshCordisPatch,
  removeJsonMcpConfig,
  resolveDshProfiles,
  upsertCodexToml,
  upsertDshCordisPatch,
  upsertJsonMcpConfig,
} = await import('../tools/install-agent.mjs');

test('Codex TOML 增删幂等且不破坏已有配置', () => {
  const initial = 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "npx"\n';
  const once = upsertCodexToml(initial, { command: 'node', args: ['C:/ChaJian/src/mcp-server.js'], env: { PORT: '7788' } });
  assert.match(once, /\[mcp_servers\.other\]/);
  assert.match(once, /\[mcp_servers\.bizhi_companion\]/);
  assert.match(once, /PORT = "7788"/);

  const twice = upsertCodexToml(once, { command: 'node', args: ['C:/ChaJian/src/mcp-server.js'], env: { PORT: '7799' } });
  assert.equal(twice.split('[mcp_servers.bizhi_companion]').length - 1, 1, '重复安装产生了多份段');
  assert.match(twice, /PORT = "7799"/);

  const removed = removeCodexToml(twice);
  assert.doesNotMatch(removed, /bizhi_companion/);
  assert.match(removed, /\[mcp_servers\.other\]/);
});

test('DSH cordis.patch.yml 增删幂等、转义 Windows 路径且保留已有配置', () => {
  const initial = '# dsh patch\n- id: agent-default-model\n  name: "@deepseek-ai/dsh-agent-default-model"\n';
  const once = upsertDshCordisPatch(initial, {
    command: 'C:\\Program Files\\nodejs\\node.exe',
    args: ['D:\\RuanJian\\BiZhi\\ChaJian\\src\\mcp-server.js'],
    env: { BIZHI_AGENT_CLI: 'dsh', PORT: '7788' },
  });
  assert.match(once, /id: agent-default-model/);
  assert.match(once, /@deepseek-ai\/dsh-mcp-client/);
  assert.match(once, /C:\\\\Program Files\\\\nodejs\\\\node\.exe/);
  assert.match(once, /BIZHI_AGENT_CLI: "dsh"/);

  const twice = upsertDshCordisPatch(once, {
    command: 'C:\\Program Files\\nodejs\\node.exe',
    args: ['D:\\RuanJian\\BiZhi\\ChaJian\\src\\mcp-server.js'],
    env: { BIZHI_AGENT_CLI: 'dsh', PORT: '7799' },
  });
  assert.equal(twice.split('id: mcp-bizhi-companion').length - 1, 1, '重复安装产生了多份 DSH MCP 条目');
  assert.match(twice, /PORT: "7799"/);

  const removed = removeDshCordisPatch(twice);
  assert.doesNotMatch(removed, /bizhi-companion/);
  assert.match(removed, /id: agent-default-model/);

  const fromEmptyArray = upsertDshCordisPatch('# header\n[]\n', { command: 'node', args: ['mcp.js'] });
  assert.doesNotMatch(fromEmptyArray, /^\[\]$/m);
  assert.match(fromEmptyArray, /^- insert:/m);
});

test('JSON MCP 配置读写保留已有服务并在卸载时只删自身', () => {
  const base = { mcpServers: { existing: { command: 'uvx', args: ['foo'] } }, theme: 'dark' };
  const added = upsertJsonMcpConfig(base, { command: 'node', args: ['mcp.js'], env: { PORT: '7788' }, includeType: true });
  assert.equal(added.theme, 'dark');
  assert.ok(added.mcpServers.existing);
  assert.equal(added.mcpServers['bizhi-companion'].type, 'stdio');

  const removed = removeJsonMcpConfig(added);
  assert.ok(removed.mcpServers.existing);
  assert.equal(removed.mcpServers['bizhi-companion'], undefined);
});

test('claudeDesktopConfigPaths 自动探测多路径并在缺失时回退 Roaming 默认路径', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizhi-claude-paths-'));
  try {
    const homeDir = path.join(tmp, 'home');
    const roaming = path.join(tmp, 'Roaming');
    const local = path.join(tmp, 'Local');

    const fallback = claudeDesktopConfigPaths({ homeDir, appDataDir: roaming, localAppDataDir: local, platform: 'win32' });
    assert.deepEqual(fallback, [path.join(roaming, 'Claude', 'claude_desktop_config.json')]);

    fs.mkdirSync(path.join(local, 'Claude'), { recursive: true });
    fs.mkdirSync(path.join(local, 'Claude-3p'), { recursive: true });
    const detected = claudeDesktopConfigPaths({ homeDir, appDataDir: roaming, localAppDataDir: local, platform: 'win32' });
    assert.equal(detected.length, 2);
    assert.ok(detected.some((p) => p.endsWith(path.join('Local', 'Claude', 'claude_desktop_config.json'))));
    assert.ok(detected.some((p) => p.endsWith(path.join('Local', 'Claude-3p', 'claude_desktop_config.json'))));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('installAgentTargets 在隔离目录完成 4 大桌面端与 CLI 的安装与卸载并保留原有配置', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizhi-install-test-'));
  const homeDir = path.join(tmp, 'home');
  const appDataDir = path.join(tmp, 'appdata');
  const localAppDataDir = path.join(tmp, 'localappdata');
  const dshHome = path.join(tmp, 'dsh');
  const fakeOldRoot = path.join(tmp, 'old-bizhi');
  const oldData = path.join(fakeOldRoot, 'data');
  fs.mkdirSync(path.join(fakeOldRoot, 'config'), { recursive: true });
  fs.mkdirSync(path.join(fakeOldRoot, 'voice'), { recursive: true });
  fs.mkdirSync(oldData, { recursive: true });
  fs.writeFileSync(path.join(fakeOldRoot, 'config', 'settings.json'), '{}', 'utf8');
  fs.writeFileSync(path.join(fakeOldRoot, 'config', 'persona.md'), '# test', 'utf8');

  fs.mkdirSync(path.join(homeDir, '.codex'), { recursive: true });
  fs.writeFileSync(path.join(homeDir, '.codex', 'config.toml'), 'model = "o3"\n', 'utf8');
  fs.writeFileSync(path.join(homeDir, '.claude.json'), JSON.stringify({ mcpServers: { keepMe: { command: 'echo' } } }), 'utf8');
  fs.mkdirSync(path.join(localAppDataDir, 'Claude'), { recursive: true });
  fs.writeFileSync(path.join(localAppDataDir, 'Claude', 'claude_desktop_config.json'), JSON.stringify({ deploymentMode: 'cloud' }), 'utf8');
  fs.mkdirSync(path.join(localAppDataDir, 'Claude-3p'), { recursive: true });
  fs.writeFileSync(path.join(localAppDataDir, 'Claude-3p', 'claude_desktop_config.json'), JSON.stringify({ preferences: { theme: 'dark' } }), 'utf8');
  fs.mkdirSync(path.join(dshHome, 'profiles', 'desktop'), { recursive: true });
  fs.writeFileSync(path.join(dshHome, 'profiles', 'desktop', 'cordis.patch.yml'), '- id: agent-default-model\n  name: "@deepseek-ai/dsh-agent-default-model"\n', 'utf8');
  fs.writeFileSync(path.join(dshHome, 'profiles', 'desktop', 'package.json'), JSON.stringify({
    name: 'dsh-profile-desktop',
    private: true,
    dependencies: { 'dsh-pet': '0.4.7' },
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', 'dsh-pet'] } },
  }, null, 2), 'utf8');

  const calls = [];
  try {
    assert.deepEqual(resolveDshProfiles({ dshHome, dshProfile: 'auto' }), ['desktop']);

    const installed = installAgentTargets({
      targets: ['all'],
      reuseData: oldData,
      port: '7791',
      homeDir,
      appDataDir,
      localAppDataDir,
      dshHome,
      platform: 'win32',
      execImpl: (exe, args) => { calls.push({ exe, args }); return { status: 0 }; },
    });

    assert.equal(installed.env.BIZHI_DATA_DIR, oldData);
    assert.equal(installed.env.BIZHI_ASSETS_ROOT, fakeOldRoot);
    assert.equal(installed.env.PORT, '7791');
    assert.ok(installed.results.every((r) => r.ok));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].exe, 'agy.exe');
    assert.equal(calls[0].args[0], 'mcp');
    assert.ok(fs.existsSync(path.join(homeDir, '.gemini', 'config', 'skills', 'bizhi-companion', 'SKILL.md')));
    assert.ok(fs.existsSync(path.join(homeDir, '.codex', 'skills', 'bizhi-companion', 'SKILL.md')));

    const claudeCfg = JSON.parse(fs.readFileSync(path.join(homeDir, '.claude.json'), 'utf8'));
    assert.ok(claudeCfg.mcpServers.keepMe);
    assert.ok(claudeCfg.mcpServers['bizhi-companion']);

    const claudeLocal = JSON.parse(fs.readFileSync(path.join(localAppDataDir, 'Claude', 'claude_desktop_config.json'), 'utf8'));
    assert.equal(claudeLocal.deploymentMode, 'cloud');
    assert.ok(claudeLocal.mcpServers['bizhi-companion']);

    const claude3p = JSON.parse(fs.readFileSync(path.join(localAppDataDir, 'Claude-3p', 'claude_desktop_config.json'), 'utf8'));
    assert.deepEqual(claude3p.preferences, { theme: 'dark' });
    assert.ok(claude3p.mcpServers['bizhi-companion']);

    const dshPatch = fs.readFileSync(path.join(dshHome, 'profiles', 'desktop', 'cordis.patch.yml'), 'utf8');
    assert.match(dshPatch, /id: agent-default-model/);
    assert.match(dshPatch, /serverName: bizhi-companion/);
    assert.match(dshPatch, /BIZHI_AGENT_CLI: "dsh"/);

    const dshPkg = JSON.parse(fs.readFileSync(path.join(dshHome, 'profiles', 'desktop', 'package.json'), 'utf8'));
    assert.equal(dshPkg.dependencies['dsh-pet'], '0.4.7');
    assert.match(String(dshPkg.dependencies['bizhi-companion-dsh'] || ''), /^link:/);
    assert.ok(dshPkg.dsh.profile.bundles.includes('bizhi-companion-dsh'));
    assert.ok(fs.existsSync(path.join(dshHome, 'profiles', 'desktop', 'node_modules', 'bizhi-companion-dsh', 'index.mjs')));

    // 无自定义环境时，Antigravity 走完整插件包安装；若 agy 不存在则优雅回退
    const agyCalls = [];
    const agyPluginRes = installAgentTargets({
      targets: ['antigravity-desktop'],
      homeDir,
      appDataDir,
      localAppDataDir,
      platform: 'win32',
      execImpl: (exe, args) => { agyCalls.push({ exe, args }); return { status: 0 }; },
    });
    assert.equal(agyPluginRes.results[0].mode, 'plugin');
    assert.deepEqual(agyCalls[0].args.slice(0, 2), ['plugin', 'install']);

    const agyFallback = installAgentTargets({
      targets: ['antigravity'],
      homeDir,
      platform: 'win32',
      execImpl: () => ({ error: Object.assign(new Error('not found'), { code: 'ENOENT' }), status: null }),
    });
    assert.equal(agyFallback.results[0].mode, 'fallback-global-config');
    assert.ok(fs.existsSync(path.join(homeDir, '.gemini', 'config', 'mcp_config.json')));

    const uninstalled = installAgentTargets({
      targets: ['all'],
      uninstall: true,
      homeDir,
      appDataDir,
      localAppDataDir,
      dshHome,
      platform: 'win32',
      execImpl: (exe, args) => { calls.push({ exe, args }); return { status: 0 }; },
    });
    assert.ok(uninstalled.results.every((r) => r.ok));
    const claudeAfter = JSON.parse(fs.readFileSync(path.join(homeDir, '.claude.json'), 'utf8'));
    assert.ok(claudeAfter.mcpServers.keepMe);
    assert.equal(claudeAfter.mcpServers['bizhi-companion'], undefined);
    const claude3pAfter = JSON.parse(fs.readFileSync(path.join(localAppDataDir, 'Claude-3p', 'claude_desktop_config.json'), 'utf8'));
    assert.equal(claude3pAfter.mcpServers['bizhi-companion'], undefined);
    assert.doesNotMatch(fs.readFileSync(path.join(homeDir, '.codex', 'config.toml'), 'utf8'), /bizhi_companion/);
    assert.equal(fs.existsSync(path.join(homeDir, '.codex', 'skills', 'bizhi-companion')), false);
    assert.doesNotMatch(fs.readFileSync(path.join(dshHome, 'profiles', 'desktop', 'cordis.patch.yml'), 'utf8'), /bizhi-companion/);
    assert.match(fs.readFileSync(path.join(dshHome, 'profiles', 'desktop', 'cordis.patch.yml'), 'utf8'), /id: agent-default-model/);
    const dshPkgAfter = JSON.parse(fs.readFileSync(path.join(dshHome, 'profiles', 'desktop', 'package.json'), 'utf8'));
    assert.equal(dshPkgAfter.dependencies['bizhi-companion-dsh'], undefined);
    assert.equal(dshPkgAfter.dependencies['dsh-pet'], '0.4.7');
    assert.equal(dshPkgAfter.dsh.profile.bundles.includes('bizhi-companion-dsh'), false);
    assert.equal(fs.existsSync(path.join(dshHome, 'profiles', 'desktop', 'node_modules', 'bizhi-companion-dsh')), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('buildMcpEnv 按需装配外部重资产与端口参数', () => {
  const env = buildMcpEnv({ assetsRoot: '.', port: '7789' });
  assert.equal(env.PORT, '7789');
  assert.ok(env.BIZHI_ASSETS_ROOT);
});
