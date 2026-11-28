#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PLUGIN_ROOT = path.resolve(TOOLS_DIR, '..');
export const ALL_TARGETS = ['antigravity', 'claude', 'claude-desktop', 'codex', 'dsh'];

const DSH_PATCH_START = '# >>> bizhi-companion-mcp-start >>>';
const DSH_PATCH_END = '# <<< bizhi-companion-mcp-end <<<';

const TARGET_ALIASES = {
  agy: 'antigravity',
  'antigravity-desktop': 'antigravity',
  'claude-code': 'claude',
  'claude-desktop': 'claude-desktop',
  'codex-desktop': 'codex',
  'dsh-desktop': 'dsh',
};

function tomlString(value) {
  return JSON.stringify(String(value ?? ''));
}

function yamlString(value) {
  return JSON.stringify(String(value ?? ''));
}

export function normalizeTargetName(raw) {
  const key = String(raw || '').trim().toLowerCase();
  return TARGET_ALIASES[key] || key;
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

export function removeDshCordisPatch(source = '') {
  const normalized = String(source || '').replace(/\r\n/g, '\n');
  const startIdx = normalized.indexOf(DSH_PATCH_START);
  let next = normalized;
  if (startIdx >= 0) {
    const endIdx = normalized.indexOf(DSH_PATCH_END, startIdx);
    const sliceEnd = endIdx >= 0 ? endIdx + DSH_PATCH_END.length : normalized.length;
    next = normalized.slice(0, startIdx) + normalized.slice(sliceEnd);
  }
  return next.replace(/\n{3,}/g, '\n\n').trimEnd();
}

export function upsertDshCordisPatch(source = '', { command, args = [], env = {} } = {}) {
  let cleaned = removeDshCordisPatch(source);
  cleaned = cleaned.replace(/^\s*\[\]\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd();

  const block = [
    DSH_PATCH_START,
    '- insert:',
    '    - id: mcp-bizhi-companion',
    '      name: "@deepseek-ai/dsh-mcp-client"',
    '      config:',
    '        serverName: bizhi-companion',
    '        transport: stdio',
    `        command: ${yamlString(command)}`,
  ];
  if (args.length) {
    block.push('        args:');
    for (const arg of args) {
      block.push(`          - ${yamlString(arg)}`);
    }
  } else {
    block.push('        args: []');
  }

  const envEntries = Object.entries(env || {}).filter(([k, v]) => (
    /^[A-Za-z0-9_]+$/.test(k) && v !== undefined && v !== null && String(v) !== ''
  ));
  if (envEntries.length) {
    block.push('        env:');
    for (const [k, v] of envEntries) {
      block.push(`          ${k}: ${yamlString(v)}`);
    }
  }
  block.push(DSH_PATCH_END);

  return (cleaned ? `${cleaned}\n` : '') + block.join('\n') + '\n';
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

export function claudeDesktopConfigPaths({
  homeDir = os.homedir(),
  appDataDir = process.env.APPDATA || '',
  localAppDataDir = process.env.LOCALAPPDATA || '',
  platform = process.platform,
} = {}) {
  if (platform === 'win32') {
    const roamingBase = appDataDir || path.join(homeDir, 'AppData', 'Roaming');
    const localBase = localAppDataDir || path.join(homeDir, 'AppData', 'Local');
    const candidates = [
      { file: path.join(roamingBase, 'Claude', 'claude_desktop_config.json'), dir: path.join(roamingBase, 'Claude') },
      { file: path.join(localBase, 'Claude', 'claude_desktop_config.json'), dir: path.join(localBase, 'Claude') },
      { file: path.join(localBase, 'Claude-3p', 'claude_desktop_config.json'), dir: path.join(localBase, 'Claude-3p') },
    ];

    const packagesDir = path.join(localBase, 'Packages');
    if (fs.existsSync(packagesDir)) {
      try {
        for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
          if (entry.isDirectory() && entry.name.startsWith('Claude_')) {
            const pkgClaudeDir = path.join(packagesDir, entry.name, 'LocalCache', 'Roaming', 'Claude');
            candidates.push({
              file: path.join(pkgClaudeDir, 'claude_desktop_config.json'),
              dir: path.join(packagesDir, entry.name),
            });
          }
        }
      } catch {
        // Ignore unreadable Packages directory
      }
    }

    const found = [];
    const seen = new Set();
    for (const item of candidates) {
      if (fs.existsSync(item.file) || fs.existsSync(item.dir)) {
        const resolved = path.resolve(item.file);
        if (!seen.has(resolved)) {
          seen.add(resolved);
          found.push(item.file);
        }
      }
    }
    return found.length ? found : [path.join(roamingBase, 'Claude', 'claude_desktop_config.json')];
  }
  if (platform === 'darwin') {
    return [path.join(homeDir, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')];
  }
  return [path.join(homeDir, '.config', 'Claude', 'claude_desktop_config.json')];
}

export function claudeDesktopConfigPath(opts = {}) {
  return claudeDesktopConfigPaths(opts)[0];
}

export function resolveDshProfiles({ dshHome, dshProfile = 'auto' } = {}) {
  const raw = String(dshProfile || '').trim();
  if (raw && raw.toLowerCase() !== 'auto') {
    const list = [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))];
    if (list.length) return list;
  }
  const profilesDir = path.join(dshHome, 'profiles');
  const existing = ['desktop', 'web'].filter((name) => fs.existsSync(path.join(profilesDir, name)));
  return existing.length ? existing : ['desktop'];
}

export function buildMcpEnv({ reuseData = '', assetsRoot = '', port = '', qqProvider = '', extra = {} } = {}) {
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
  if (qqProvider) env.BIZHI_QQ_PROVIDER = String(qqProvider);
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

function linkDirSafe(targetDir, linkPath, { platform = process.platform, dryRun = false } = {}) {
  if (dryRun) return;
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  try {
    const stat = fs.lstatSync(linkPath);
    if (stat.isSymbolicLink() || stat.isDirectory() || stat.isFile()) {
      fs.rmSync(linkPath, { recursive: true, force: true });
    }
  } catch {
    // not exists
  }
  fs.symlinkSync(targetDir, linkPath, platform === 'win32' ? 'junction' : 'dir');
}

function unlinkDirSafe(linkPath, { dryRun = false } = {}) {
  if (dryRun) return;
  try {
    fs.rmSync(linkPath, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

export function upsertDshProfilePackage(existing = {}, { profile = 'desktop', adapterDir = '' } = {}) {
  const pkg = existing && typeof existing === 'object' && !Array.isArray(existing) ? structuredClone(existing) : {};
  if (!pkg.name) pkg.name = `dsh-profile-${profile}`;
  if (pkg.private === undefined) pkg.private = true;
  if (!pkg.dependencies || typeof pkg.dependencies !== 'object' || Array.isArray(pkg.dependencies)) {
    pkg.dependencies = {};
  }
  const linkSpec = `link:${path.resolve(adapterDir).replace(/\\/g, '/')}`;
  pkg.dependencies['bizhi-companion-dsh'] = linkSpec;

  if (!pkg.dsh || typeof pkg.dsh !== 'object') pkg.dsh = {};
  if (!pkg.dsh.profile || typeof pkg.dsh.profile !== 'object') pkg.dsh.profile = {};
  const bundles = Array.isArray(pkg.dsh.profile.bundles) ? [...pkg.dsh.profile.bundles] : [];
  if (!bundles.includes('bizhi-companion-dsh')) bundles.push('bizhi-companion-dsh');
  pkg.dsh.profile.bundles = bundles;
  return pkg;
}

export function removeDshProfilePackage(existing = {}) {
  const pkg = existing && typeof existing === 'object' && !Array.isArray(existing) ? structuredClone(existing) : {};
  if (pkg.dependencies && typeof pkg.dependencies === 'object') {
    delete pkg.dependencies['bizhi-companion-dsh'];
  }
  if (Array.isArray(pkg.dsh?.profile?.bundles)) {
    pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter((b) => b !== 'bizhi-companion-dsh');
  }
  return pkg;
}

function syncSkillFile(pluginRoot, skillsDir, { uninstall = false, dryRun = false } = {}) {
  const srcSkill = path.join(pluginRoot, 'skills', 'bizhi-companion', 'SKILL.md');
  const destDir = path.join(skillsDir, 'bizhi-companion');
  const destSkill = path.join(destDir, 'SKILL.md');
  if (uninstall) {
    if (!dryRun && fs.existsSync(destDir)) {
      fs.rmSync(destDir, { recursive: true, force: true });
    }
    return destSkill;
  }
  if (!fs.existsSync(srcSkill)) return '';
  if (!dryRun) {
    fs.mkdirSync(destDir, { recursive: true });
    fs.copyFileSync(srcSkill, destSkill);
  }
  return destSkill;
}

export function installAgentTargets({
  targets = ['all'],
  uninstall = false,
  reuseData = '',
  assetsRoot = '',
  port = '',
  qqProvider = '',
  dshProfile = 'auto',
  mcpOnly = false,
  homeDir = os.homedir(),
  appDataDir = process.env.APPDATA || '',
  localAppDataDir = process.env.LOCALAPPDATA || '',
  dshHome = process.env.DSH_HOME || path.join(homeDir, '.dsh'),
  platform = process.platform,
  pluginRoot = DEFAULT_PLUGIN_ROOT,
  nodeExe = process.execPath,
  dryRun = false,
  execImpl = spawnSync,
} = {}) {
  const normalizedTargets = targets.map(normalizeTargetName).filter(Boolean);
  const expanded = normalizedTargets.includes('all') ? ALL_TARGETS : [...new Set(normalizedTargets)];
  const mcpEntry = path.join(pluginRoot, 'src', 'mcp-server.js');
  const env = buildMcpEnv({ reuseData, assetsRoot, port, qqProvider });
  const hasCustomEnv = Object.keys(env).length > 0;
  const results = [];

  for (const target of expanded) {
    if (target === 'codex') {
      const file = path.join(homeDir, '.codex', 'config.toml');
      const hadFile = fs.existsSync(file);
      const before = hadFile ? fs.readFileSync(file, 'utf8') : '';
      const skillFile = syncSkillFile(pluginRoot, path.join(homeDir, '.codex', 'skills'), { uninstall, dryRun });
      if (!uninstall || hadFile) {
        const cleaned = removeCodexToml(before);
        const next = uninstall
          ? (cleaned ? `${cleaned}\n` : '')
          : upsertCodexToml(before, { command: nodeExe, args: [mcpEntry], env });
        writeTextSafe(file, next, { dryRun });
      }
      results.push({ target, ok: true, file, ...(skillFile ? { skillFile } : {}), action: uninstall ? 'removed' : 'configured' });
      continue;
    }

    if (target === 'claude') {
      const file = path.join(homeDir, '.claude.json');
      if (!uninstall || fs.existsSync(file)) {
        installJsonFile(file, { uninstall, command: nodeExe, args: [mcpEntry], env, includeType: true, dryRun });
      }
      results.push({ target, ok: true, file, action: uninstall ? 'removed' : 'configured' });
      continue;
    }

    if (target === 'claude-desktop') {
      const files = claudeDesktopConfigPaths({ homeDir, appDataDir, localAppDataDir, platform });
      for (const file of files) {
        if (!uninstall || fs.existsSync(file)) {
          installJsonFile(file, { uninstall, command: nodeExe, args: [mcpEntry], env, includeType: false, dryRun });
        }
      }
      results.push({ target, ok: true, file: files[0], files, action: uninstall ? 'removed' : 'configured' });
      continue;
    }

    if (target === 'dsh') {
      const profiles = resolveDshProfiles({ dshHome, dshProfile });
      const dshAdapterDir = path.join(pluginRoot, 'adapters', 'dsh');
      const files = [];
      for (const profile of profiles) {
        const profileDir = path.join(dshHome, 'profiles', profile);
        const patchFile = path.join(profileDir, 'cordis.patch.yml');
        const pkgFile = path.join(profileDir, 'package.json');
        const moduleLink = path.join(profileDir, 'node_modules', 'bizhi-companion-dsh');

        if (uninstall) {
          if (fs.existsSync(patchFile)) {
            const before = fs.readFileSync(patchFile, 'utf8');
            const cleaned = removeDshCordisPatch(before);
            writeTextSafe(patchFile, cleaned ? `${cleaned}\n` : '[]\n', { dryRun });
          }
          if (fs.existsSync(pkgFile)) {
            const beforePkg = readJsonSafe(pkgFile);
            const nextPkg = removeDshProfilePackage(beforePkg);
            writeTextSafe(pkgFile, JSON.stringify(nextPkg, null, 2) + '\n', { dryRun });
          }
          unlinkDirSafe(moduleLink, { dryRun });
          files.push(patchFile);
          continue;
        }

        const beforePatch = fs.existsSync(patchFile) ? fs.readFileSync(patchFile, 'utf8') : '';
        const nextPatch = upsertDshCordisPatch(beforePatch, {
          command: nodeExe,
          args: [mcpEntry],
          env: { BIZHI_QQ_PROVIDER: qqProvider || 'snowluma', ...env, BIZHI_AGENT_CLI: 'dsh' },
        });
        writeTextSafe(patchFile, nextPatch, { dryRun });

        const beforePkg = readJsonSafe(pkgFile);
        const nextPkg = upsertDshProfilePackage(beforePkg, { profile, adapterDir: dshAdapterDir });
        writeTextSafe(pkgFile, JSON.stringify(nextPkg, null, 2) + '\n', { dryRun });
        linkDirSafe(dshAdapterDir, moduleLink, { platform, dryRun });
        files.push(patchFile, pkgFile);
      }
      results.push({
        target,
        ok: true,
        ...(dryRun ? { dryRun: true } : {}),
        profiles,
        file: files[0],
        files,
        action: uninstall ? (dryRun ? 'would-remove' : 'removed') : (dryRun ? 'would-configure' : 'configured'),
      });
      continue;
    }

    if (target === 'antigravity') {
      const agyExe = platform === 'win32' ? 'agy.exe' : 'agy';
      const agySkillDir = path.join(homeDir, '.gemini', 'config', 'skills');
      const agyMcpFile = path.join(homeDir, '.gemini', 'config', 'mcp_config.json');

      if (uninstall) {
        const pluginArgs = ['plugin', 'uninstall', 'bizhi-companion'];
        const mcpArgs = ['mcp', 'remove', 'bizhi-companion'];
        if (dryRun) {
          results.push({
            target,
            ok: true,
            dryRun: true,
            command: `${agyExe} ${pluginArgs.join(' ')} ; ${agyExe} ${mcpArgs.join(' ')}`,
            action: 'would-remove',
          });
          continue;
        }
        const pRes = execImpl(agyExe, pluginArgs, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
        const mRes = execImpl(agyExe, mcpArgs, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
        if (fs.existsSync(agyMcpFile)) {
          installJsonFile(agyMcpFile, { uninstall: true, dryRun });
        }
        const skillFile = syncSkillFile(pluginRoot, agySkillDir, { uninstall: true, dryRun });
        if (pRes.error?.code === 'ENOENT' && mRes.error?.code === 'ENOENT') {
          results.push({ target, ok: true, file: agyMcpFile, skillFile, fallback: 'global-config', action: 'removed' });
        } else {
          results.push({ target, ok: true, skillFile, action: 'removed' });
        }
        continue;
      }

      const useFullPlugin = !hasCustomEnv && !mcpOnly;
      const cliArgs = useFullPlugin
        ? ['plugin', 'install', pluginRoot]
        : [
            'mcp',
            'add',
            ...Object.entries(env).flatMap(([k, v]) => ['--env', `${k}=${v}`]),
            'bizhi-companion',
            nodeExe,
            mcpEntry,
          ];

      if (dryRun) {
        results.push({
          target,
          ok: true,
          dryRun: true,
          mode: useFullPlugin ? 'plugin' : 'mcp+skill',
          command: [agyExe, ...cliArgs].join(' '),
          action: 'would-configure',
        });
        continue;
      }

      const res = execImpl(agyExe, cliArgs, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
      if (!res.error && res.status === 0) {
        let skillFile = '';
        if (!useFullPlugin) {
          skillFile = syncSkillFile(pluginRoot, agySkillDir, { uninstall: false, dryRun });
        }
        results.push({
          target,
          ok: true,
          mode: useFullPlugin ? 'plugin' : 'mcp+skill',
          ...(skillFile ? { skillFile } : {}),
          action: 'configured',
        });
      } else if (res.error?.code === 'ENOENT') {
        installJsonFile(agyMcpFile, { uninstall: false, command: nodeExe, args: [mcpEntry], env, includeType: false, dryRun });
        const skillFile = syncSkillFile(pluginRoot, agySkillDir, { uninstall: false, dryRun });
        results.push({
          target,
          ok: true,
          mode: 'fallback-global-config',
          file: agyMcpFile,
          ...(skillFile ? { skillFile } : {}),
          action: 'configured',
        });
      } else {
        results.push({
          target,
          ok: false,
          skipped: true,
          reason: String(res.stderr || res.error?.message || `exit ${res.status}`).trim(),
          hint: `请手动运行：agy mcp add bizhi-companion "${nodeExe}" "${mcpEntry}" ；或安装完整插件包：agy plugin install "${pluginRoot}"`,
        });
      }
      continue;
    }

    results.push({ target, ok: false, reason: `未知目标：${target}` });
  }

  return { pluginRoot, mcpEntry, env, results };
}

function parseCliArgs(argv) {
  const opts = { targets: [], uninstall: false, reuseData: '', assetsRoot: '', port: '', qqProvider: '', dshProfile: 'auto', mcpOnly: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target' && argv[i + 1]) opts.targets.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    else if (arg === '--uninstall') opts.uninstall = true;
    else if (arg === '--reuse-data' && argv[i + 1]) opts.reuseData = argv[++i];
    else if (arg === '--assets-root' && argv[i + 1]) opts.assetsRoot = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = argv[++i];
    else if (arg === '--qq-provider' && argv[i + 1]) opts.qqProvider = argv[++i];
    else if (arg === '--dsh-profile' && argv[i + 1]) opts.dshProfile = argv[++i];
    else if (arg === '--mcp-only') opts.mcpOnly = true;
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
      '  --target <antigravity,claude,claude-desktop,codex,dsh|all>  指定目标 Agent（默认 all，支持 *-desktop 别名）',
      '  --reuse-data <data目录路径>    复用已有 BiZhi 的 data/、settings.json、persona.md 与重资产',
      '  --assets-root <目录路径>       指定 asr/voice/snowluma/napcat 所在目录',
      '  --port <端口号>                覆盖默认端口（默认 7788）',
      '  --qq-provider <snowluma|napcat> 指定 QQ 协议端（插件模式默认 snowluma）',
      '  --dsh-profile <profile>        dsh profile 名称或逗号列表（默认 auto：自动探测 desktop / web）',
      '  --mcp-only                     Antigravity 强制使用 mcp add + skill 而非整包 plugin install',
      '  --uninstall                    卸载配置（不删除记忆与个人设置数据）',
      '  --dry-run                      仅预览，不写入文件',
    ].join('\n'));
    process.exit(0);
  }
  const report = installAgentTargets(opts);
  console.log(JSON.stringify(report, null, 2));
}
