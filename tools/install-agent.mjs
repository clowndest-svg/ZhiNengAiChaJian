#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PLUGIN_ROOT = path.resolve(TOOLS_DIR, '..');
export const ALL_TARGETS = ['antigravity', 'claude', 'claude-desktop', 'codex', 'dsh'];

function tomlString(value) {
  return JSON.stringify(String(value ?? ''));
}

export function removeCodexToml(source = '') {
  const lines = String(source || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let skipping = false;
  for (const line of lines) {
    const trimmed = line.trim();
    const header = trimmed.match(/^\[([^\]]+)\]$/);
    if (header) {
      const section = header[1].trim();
      if (section === 'mcp_servers.bizhi_companion' || section.startsWith('mcp_servers.bizhi_companion.')) {
        skipping = true;
        continue;
      }
      skipping = false;
    }
    if (!skipping) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
}

export function upsertCodexToml(source = '', { command, args = [], env = {} } = {}) {
  const cleaned = removeCodexToml(source);
  const block = [
    '[mcp_servers.bizhi_companion]',
    `command = ${tomlString(command)}`,
    `args = [${args.map((a) => tomlString(a)).join(', ')}]`,
  ];
  const envEntries = Object.entries(env || {}).filter(([, v]) => v !== undefined && v !== null && String(v) !== '');
  if (envEntries.length) {
    block.push('');
    block.push('[mcp_servers.bizhi_companion.env]');
    for (const [k, v] of envEntries) {
      if (!/^[A-Za-z0-9_]+$/.test(k)) continue;
      block.push(`${k} = ${tomlString(v)}`);
    }
  }
  return (cleaned ? `${cleaned}\n\n` : '') + block.join('\n') + '\n';
}

export function upsertJsonMcpConfig(existing = {}, { serverName = 'bizhi-companion', command, args = [], env = {}, includeType = false } = {}) {
  const root = existing && typeof existing === 'object' && !Array.isArray(existing) ? structuredClone(existing) : {};
  if (!root.mcpServers || typeof root.mcpServers !== 'object' || Array.isArray(root.mcpServers)) {
    root.mcpServers = {};
  }
  const cleanEnv = Object.fromEntries(
    Object.entries(env || {}).filter(([, v]) => v !== undefined && v !== null && String(v) !== ''),
  );
  root.mcpServers[serverName] = {
    ...(includeType ? { type: 'stdio' } : {}),
    command,
    args,
    ...(Object.keys(cleanEnv).length ? { env: cleanEnv } : {}),
  };
  return root;
}

export function removeJsonMcpConfig(existing = {}, serverName = 'bizhi-companion') {
  const root = existing && typeof existing === 'object' && !Array.isArray(existing) ? structuredClone(existing) : {};
  if (root.mcpServers && typeof root.mcpServers === 'object') {
    delete root.mcpServers[serverName];
  }
  return root;
}

export function claudeDesktopConfigPath({ homeDir = os.homedir(), appDataDir = process.env.APPDATA || '', platform = process.platform } = {}) {
  if (platform === 'win32') {
    const base = appDataDir || path.join(homeDir, 'AppData', 'Roaming');
    return path.join(base, 'Claude', 'claude_desktop_config.json');
  }
  if (platform === 'darwin') {
    return path.join(homeDir, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  }
  return path.join(homeDir, '.config', 'Claude', 'claude_desktop_config.json');
}

export function buildMcpEnv({ reuseData = '', assetsRoot = '', port = '', extra = {} } = {}) {
  const env = { ...extra };
  if (reuseData) {
    const dataPath = path.resolve(reuseData);
    env.BIZHI_DATA_DIR = dataPath;
    const parent = path.dirname(dataPath);
    const parentSettings = path.join(parent, 'config', 'settings.json');
    const dataSettings = path.join(dataPath, 'settings.json');
    if (fs.existsSync(parentSettings)) env.BIZHI_SETTINGS_FILE = parentSettings;
    else if (fs.existsSync(dataSettings)) env.BIZHI_SETTINGS_FILE = dataSettings;
    const parentPersona = path.join(parent, 'config', 'persona.md');
    if (fs.existsSync(parentPersona)) env.BIZHI_PERSONA_FILE = parentPersona;
    const parentMomLocal = path.join(parent, 'config', 'mom-letter.local.md');
    if (fs.existsSync(parentMomLocal)) env.BIZHI_MOM_LETTER_FILE = parentMomLocal;
    if (!assetsRoot && fs.existsSync(parent) && (fs.existsSync(path.join(parent, 'asr')) || fs.existsSync(path.join(parent, 'voice')) || fs.existsSync(path.join(parent, 'snowluma')) || fs.existsSync(path.join(parent, 'napcat')))) {
      env.BIZHI_ASSETS_ROOT = parent;
    }
  }
  if (assetsRoot) env.BIZHI_ASSETS_ROOT = path.resolve(assetsRoot);
  if (port) env.PORT = String(port);
  return env;
}

function readJsonSafe(file) {
  try {
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

function writeTextSafe(file, text, { dryRun = false } = {}) {
  if (dryRun) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) {
    fs.copyFileSync(file, `${file}.bizhi-bak`);
  }
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function installJsonFile(file, opts) {
  const before = readJsonSafe(file);
  const next = opts.uninstall
    ? removeJsonMcpConfig(before, 'bizhi-companion')
    : upsertJsonMcpConfig(before, opts);
  writeTextSafe(file, JSON.stringify(next, null, 2) + '\n', { dryRun: opts.dryRun });
  return file;
}

export function installAgentTargets({
  targets = ['all'],
  uninstall = false,
  reuseData = '',
  assetsRoot = '',
  port = '',
  dshProfile = 'web',
  homeDir = os.homedir(),
  appDataDir = process.env.APPDATA || '',
  dshHome = process.env.DSH_HOME || path.join(homeDir, '.dsh'),
  platform = process.platform,
  pluginRoot = DEFAULT_PLUGIN_ROOT,
  nodeExe = process.execPath,
  dryRun = false,
  execImpl = spawnSync,
} = {}) {
  const expanded = targets.includes('all') ? ALL_TARGETS : [...new Set(targets)];
  const mcpEntry = path.join(pluginRoot, 'src', 'mcp-server.js');
  const env = buildMcpEnv({ reuseData, assetsRoot, port });
  const results = [];

  for (const target of expanded) {
    if (target === 'codex') {
      const file = path.join(homeDir, '.codex', 'config.toml');
      const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      const next = uninstall
        ? removeCodexToml(before) + (before.trim() ? '\n' : '')
        : upsertCodexToml(before, { command: nodeExe, args: [mcpEntry], env });
      writeTextSafe(file, next, { dryRun });
      results.push({ target, ok: true, file, action: uninstall ? 'removed' : 'configured' });
      continue;
    }

    if (target === 'claude') {
      const file = path.join(homeDir, '.claude.json');
      installJsonFile(file, { uninstall, command: nodeExe, args: [mcpEntry], env, includeType: true, dryRun });
      results.push({ target, ok: true, file, action: uninstall ? 'removed' : 'configured' });
      continue;
    }

    if (target === 'claude-desktop') {
      const file = claudeDesktopConfigPath({ homeDir, appDataDir, platform });
      installJsonFile(file, { uninstall, command: nodeExe, args: [mcpEntry], env, includeType: false, dryRun });
      results.push({ target, ok: true, file, action: uninstall ? 'removed' : 'configured' });
      continue;
    }

    if (target === 'dsh') {
      const file = path.join(dshHome, 'profiles', dshProfile, 'mcp-servers.json');
      installJsonFile(file, {
        uninstall,
        command: nodeExe,
        args: [mcpEntry],
        env: { ...env, BIZHI_AGENT_CLI: 'dsh' },
        includeType: false,
        dryRun,
      });
      results.push({
        target,
        ok: true,
        file,
        action: uninstall ? 'removed' : 'configured',
        hint: `也可在 dsh 中安装插件目录：dsh plugin --profile ${dshProfile} add "${path.join(pluginRoot, 'adapters', 'dsh')}"`,
      });
      continue;
    }

    if (target === 'antigravity') {
      const agyExe = platform === 'win32' ? 'agy.exe' : 'agy';
      const args = uninstall
        ? ['mcp', 'remove', 'bizhi-companion']
        : [
            'mcp',
            'add',
            ...Object.entries(env).flatMap(([k, v]) => ['--env', `${k}=${v}`]),
            'bizhi-companion',
            nodeExe,
            mcpEntry,
          ];
      if (dryRun) {
        results.push({ target, ok: true, dryRun: true, command: [agyExe, ...args].join(' '), action: uninstall ? 'would-remove' : 'would-configure' });
        continue;
      }
      const res = execImpl(agyExe, args, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
      if (res.error || res.status !== 0) {
        results.push({
          target,
          ok: false,
          skipped: true,
          reason: String(res.stderr || res.error?.message || `exit ${res.status}`).trim(),
          hint: `请手动运行：agy mcp add bizhi-companion "${nodeExe}" "${mcpEntry}" ；或安装完整插件包：agy plugin install "${pluginRoot}"`,
        });
      } else {
        results.push({
          target,
          ok: true,
          action: uninstall ? 'removed' : 'configured',
          hint: `如需同时加载技能与规则，可运行：agy plugin install "${pluginRoot}"`,
        });
      }
      continue;
    }

    results.push({ target, ok: false, reason: `未知目标：${target}` });
  }

  return { pluginRoot, mcpEntry, env, results };
}

function parseCliArgs(argv) {
  const opts = { targets: [], uninstall: false, reuseData: '', assetsRoot: '', port: '', dshProfile: 'web', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target' && argv[i + 1]) opts.targets.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    else if (arg === '--uninstall') opts.uninstall = true;
    else if (arg === '--reuse-data' && argv[i + 1]) opts.reuseData = argv[++i];
    else if (arg === '--assets-root' && argv[i + 1]) opts.assetsRoot = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = argv[++i];
    else if (arg === '--dsh-profile' && argv[i + 1]) opts.dshProfile = argv[++i];
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  if (!opts.targets.length) opts.targets = ['all'];
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log([
      '用法: node tools/install-agent.mjs [选项]',
      '  --target <antigravity,claude,claude-desktop,codex,dsh|all>  指定目标 Agent（默认 all）',
      '  --reuse-data <data目录路径>    复用已有 BiZhi 的 data/、settings.json、persona.md 与重资产',
      '  --assets-root <目录路径>       指定 asr/voice/snowluma/napcat 所在目录',
      '  --port <端口号>                覆盖默认端口（默认 7788）',
      '  --dsh-profile <profile>        dsh profile 名称（默认 web）',
      '  --uninstall                    卸载 MCP 配置',
      '  --dry-run                      仅预览，不写入文件',
    ].join('\n'));
    process.exit(0);
  }
  const report = installAgentTargets(opts);
  console.log(JSON.stringify(report, null, 2));
}
