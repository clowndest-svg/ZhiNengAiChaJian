import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deepMerge, readJson, writeJsonAtomic } from '../../src/util.js';
import { maskSettingsKey, restoreMaskedKey } from '../../src/model-config.js';

const ADAPTER_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = path.resolve(ADAPTER_DIR, '..', '..');
export const MCP_ENTRY = path.join(PLUGIN_ROOT, 'src', 'mcp-server.js');
export const name = 'bizhi-companion-dsh';

const DESKTOP_PANEL_ROW_TEXT =
  '(function(){try{var d=document.body||document.head||document.documentElement;if(!d)return;' +
  'if(document.getElementById("bizhi-dsh-panel-script"))return;' +
  'var s=document.createElement("script");s.id="bizhi-dsh-panel-script";s.src="/bizhi-dsh/panel.js";' +
  's.onerror=function(){};d.appendChild(s)}catch(e){}})()';

export function getMcpServerConfig(extraEnv = {}) {
  return {
    name: 'bizhi-companion',
    transport: 'stdio',
    command: process.execPath,
    args: [MCP_ENTRY],
    env: {
      BIZHI_AGENT_CLI: 'dsh',
      ...extraEnv,
    },
  };
}

function readDotEnvMap(rootDir) {
  const out = {};
  const file = path.join(rootDir, '.env');
  if (!fs.existsSync(file)) return out;
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq < 0) continue;
      let key = t.slice(0, eq).trim();
      if (key.startsWith('export ')) key = key.slice(7).trim();
      let val = t.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  } catch {
    // ignore
  }
  return out;
}

function readCordisBizhiEnv() {
  const out = {};
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  for (const prof of ['desktop', 'web']) {
    const patchFile = path.join(dshHome, 'profiles', prof, 'cordis.patch.yml');
    if (!fs.existsSync(patchFile)) continue;
    try {
      const raw = fs.readFileSync(patchFile, 'utf8');
      const start = raw.indexOf('# >>> bizhi-companion-mcp-start >>>');
      const end = raw.indexOf('# <<< bizhi-companion-mcp-end <<<');
      if (start < 0 || end <= start) continue;
      const slice = raw.slice(start, end);
      for (const key of ['BIZHI_DATA_DIR', 'BIZHI_SETTINGS_FILE', 'BIZHI_PERSONA_FILE', 'BIZHI_MOM_LETTER_FILE', 'BIZHI_ASSETS_ROOT', 'PORT']) {
        const m = slice.match(new RegExp(`^\\s*${key}:\\s*(".*?"|\\S+)`, 'm'));
        if (!m) continue;
        let v = m[1].trim();
        if (v.startsWith('"') && v.endsWith('"')) {
          try { v = JSON.parse(v); } catch { v = v.slice(1, -1); }
        }
        if (v) out[key] = v;
      }
      if (Object.keys(out).length) break;
    } catch {
      // ignore
    }
  }
  return out;
}

function resolveBizhiPaths() {
  const dotEnv = readDotEnvMap(PLUGIN_ROOT);
  const cordisEnv = readCordisBizhiEnv();
  const getVar = (k) => process.env[k] || cordisEnv[k] || dotEnv[k] || '';

  const dataDir = getVar('BIZHI_DATA_DIR') ? path.resolve(getVar('BIZHI_DATA_DIR')) : path.join(PLUGIN_ROOT, 'data');
  const settingsFile = getVar('BIZHI_SETTINGS_FILE')
    ? path.resolve(getVar('BIZHI_SETTINGS_FILE'))
    : path.join(PLUGIN_ROOT, 'config', 'settings.json');
  const personaFile = getVar('BIZHI_PERSONA_FILE')
    ? path.resolve(getVar('BIZHI_PERSONA_FILE'))
    : path.join(PLUGIN_ROOT, 'config', 'persona.md');
  const momLetterFile = getVar('BIZHI_MOM_LETTER_FILE')
    ? path.resolve(getVar('BIZHI_MOM_LETTER_FILE'))
    : path.join(PLUGIN_ROOT, 'config', 'mom-letter.md');
  const defaultSettingsFile = path.join(PLUGIN_ROOT, 'config', 'default-settings.json');
  const rawPort = Number(getVar('BIZHI_MCP_PORT') || getVar('PORT') || 7788);
  const port = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 7788;

  return { dataDir, settingsFile, personaFile, momLetterFile, defaultSettingsFile, port, envKey: getVar('DEEPSEEK_API_KEY') };
}

function loadLocalSnapshot(paths) {
  const defaults = readJson(paths.defaultSettingsFile, {});
  const user = readJson(paths.settingsFile, {});
  const merged = deepMerge(defaults, user);
  const masked = maskSettingsKey(merged);
  const persona = fs.existsSync(paths.personaFile) ? fs.readFileSync(paths.personaFile, 'utf8') : '';
  const momLetter = fs.existsSync(paths.momLetterFile) ? fs.readFileSync(paths.momLetterFile, 'utf8').replace(/^\uFEFF/, '').trim() : '';
  return { settings: masked, persona, momLetter };
}

function saveLocalConfig(paths, { patch, persona, momLetter } = {}) {
  let settings = null;
  if (patch && typeof patch === 'object') {
    const defaults = readJson(paths.defaultSettingsFile, {});
    const current = deepMerge(defaults, readJson(paths.settingsFile, {}));
    const fixedPatch = restoreMaskedKey(current, patch);
    if (fixedPatch?.qq && Object.hasOwn(fixedPatch.qq, 'botAccount') && fixedPatch.qq.botAccount !== '' && !/^[0-9]{5,12}$/.test(String(fixedPatch.qq.botAccount))) {
      throw new Error('机器人 QQ 号格式不合法（需 5–12 位数字）');
    }
    const next = deepMerge(current, fixedPatch);
    fs.mkdirSync(path.dirname(paths.settingsFile), { recursive: true });
    writeJsonAtomic(paths.settingsFile, next);
    settings = maskSettingsKey(next);
  }
  if (typeof persona === 'string') {
    const trimmed = persona.trim();
    if (!trimmed) throw new Error('人设不能为空');
    fs.mkdirSync(path.dirname(paths.personaFile), { recursive: true });
    fs.writeFileSync(paths.personaFile, `${trimmed}\n`, 'utf8');
  }
  if (typeof momLetter === 'string') {
    fs.mkdirSync(path.dirname(paths.momLetterFile), { recursive: true });
    fs.writeFileSync(paths.momLetterFile, momLetter.trim() ? `${momLetter.trim()}\n` : '', 'utf8');
  }
  return { ok: true, settings };
}

function isLoopbackHost(hostHeader = '') {
  const raw = String(hostHeader || '').trim().toLowerCase();
  if (!raw) return false;
  let hostname = raw;
  if (raw.startsWith('[')) {
    const idx = raw.indexOf(']');
    if (idx < 0) return false;
    hostname = raw.slice(1, idx);
  } else {
    hostname = raw.replace(/:\d+$/, '');
  }
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname.endsWith('.localhost');
}

function isAllowedOriginHeader(originHeader, hostHeader) {
  if (!originHeader) return true;
  const origin = String(originHeader).trim();
  if (!origin || origin === 'null') return true;
  if (origin.startsWith('dsh-app://')) return true;
  try {
    const u = new URL(origin);
    return isLoopbackHost(u.host) && (!hostHeader || u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]');
  } catch {
    return false;
  }
}

function guardApiRequest(root, req, res) {
  const secFetchSite = String(req.headers?.['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: '拒绝跨站请求' }));
    return false;
  }
  if (!isLoopbackHost(req.headers?.host || '') || !isAllowedOriginHeader(req.headers?.origin || '', req.headers?.host || '')) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: '仅允许本机回环或 DSH 桌面端访问' }));
    return false;
  }
  try {
    const conn = root.get?.('connection');
    if (conn && typeof conn.requestRejection === 'function') {
      const rejection = conn.requestRejection(req);
      if (rejection) {
        const status = Number(rejection.status || rejection.code || 403);
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: rejection.message || '请求未通过宿主安全校验' }));
        return false;
      }
    }
  } catch {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: '安全校验异常，已拒绝请求' }));
    return false;
  }
  return true;
}

async function readBodyJson(req, limitBytes = 256 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limitBytes) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}

async function fetchDaemonJson(baseUrl, pathname, { method = 'GET', headers = {}, body = undefined, timeoutMs = 4000 } = {}) {
  const reqHeaders = { ...headers };
  let payload;
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: reqHeaders,
    body: payload,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { ok: res.ok, status: res.status, data };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

/**
 * Cordis / DeepSeek Harness 插件入口（桌面端 + Web 端通用）：
 * 1) 同步注册 webserver/index-inject（纯内联 script，onerror 吞错确保插件被关闭也不阻断桌面启动）；
 * 2) 按需等待 webServer 注册 /bizhi-dsh/* 静态面板与本地安全设置路由。
 */
export function apply(root, config = {}) {
  if (!root || typeof root.on !== 'function' || typeof root.inject !== 'function') {
    return getMcpServerConfig(config?.env || {});
  }

  const disposers = [];
  if (typeof root.effect === 'function') {
    root.effect(() => () => {
      for (const d of disposers) {
        try { if (typeof d === 'function') d(); } catch { /* ignore */ }
      }
    });
  }

  // ① 桌面端唯一生效的渲染注入通道：同步订阅，避免错过 Electron 启动期 collectIndexInjections()
  disposers.push(root.on('webserver/index-inject', (table) => {
    try {
      if (!Array.isArray(table)) return;
      for (const row of table) {
        if (!row) continue;
        if (row.kind === 'script' && typeof row.text === 'string' && row.text.includes('/bizhi-dsh/panel.js')) return;
      }
      table.push({ kind: 'script', placement: 'body', text: DESKTOP_PANEL_ROW_TEXT });
    } catch {
      // never throw into DSH boot
    }
  }));

  let panelCache = { text: '', mtimeMs: 0 };
  function loadPanelJs() {
    const file = path.join(ADAPTER_DIR, 'panel.js');
    try {
      const st = fs.statSync(file);
      if (panelCache.text && panelCache.mtimeMs === st.mtimeMs) return panelCache.text;
      const text = fs.readFileSync(file, 'utf8');
      panelCache = { text, mtimeMs: st.mtimeMs };
      return text;
    } catch {
      return panelCache.text || '';
    }
  }

  // ② WebServer 路由与网页端 tapIndex（零阻塞）
  root.inject(['webServer'], (ctx) => {
    const registerRoute = ctx.webServer?.registerRoute?.bind(ctx.webServer);
    if (typeof registerRoute !== 'function') return;

    const routeDisposers = [];
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => {
        for (const d of routeDisposers) {
          try { if (typeof d === 'function') d(); } catch { /* ignore */ }
        }
      });
    }

    routeDisposers.push(registerRoute({
      kind: 'exact',
      path: '/bizhi-dsh/panel.js',
      handler: (_req, res) => {
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(loadPanelJs());
      },
    }));

    routeDisposers.push(registerRoute({
      kind: 'exact',
      path: '/bizhi-dsh/api/bootstrap',
      handler: async (req, res) => {
        if (!guardApiRequest(root, req, res)) return;
        const paths = resolveBizhiPaths();
        const baseUrl = `http://127.0.0.1:${paths.port}`;
        const local = loadLocalSnapshot(paths);

        let daemonOnline = false;
        let statusData = null;
        let daemonSettings = null;
        let inboxData = null;
        let selfNotes = null;
        let momLetterData = null;

        try {
          const health = await fetchDaemonJson(baseUrl, '/api/health', { timeoutMs: 1200 });
          daemonOnline = health.ok && health.data?.ok !== false;
        } catch {
          daemonOnline = false;
        }

        if (daemonOnline) {
          const [st, cfg, inbox, notes, mom] = await Promise.all([
            fetchDaemonJson(baseUrl, '/api/status').catch(() => ({ ok: false })),
            fetchDaemonJson(baseUrl, '/api/settings').catch(() => ({ ok: false })),
            fetchDaemonJson(baseUrl, '/api/agent/inbox').catch(() => ({ ok: false })),
            fetchDaemonJson(baseUrl, '/api/self-notes?versions=1').catch(() => ({ ok: false })),
            fetchDaemonJson(baseUrl, '/api/mom-letter').catch(() => ({ ok: false })),
          ]);
          if (st.ok) statusData = st.data;
          if (cfg.ok && cfg.data?.settings) daemonSettings = cfg.data;
          if (inbox.ok) inboxData = inbox.data;
          if (notes.ok) selfNotes = notes.data;
          if (mom.ok) momLetterData = mom.data?.content ?? '';
        }

        sendJson(res, 200, {
          ok: true,
          daemonOnline,
          port: paths.port,
          paths: { settingsFile: paths.settingsFile, dataDir: paths.dataDir },
          status: statusData,
          settings: daemonSettings?.settings || local.settings,
          revision: daemonSettings?.revision || '',
          persona: typeof daemonSettings?.persona === 'string' ? daemonSettings.persona : local.persona,
          momLetter: typeof momLetterData === 'string' ? momLetterData : local.momLetter,
          selfNotes,
          inbox: inboxData,
        });
      },
    }));

    routeDisposers.push(registerRoute({
      kind: 'exact',
      path: '/bizhi-dsh/api/settings',
      handler: async (req, res) => {
        if (!guardApiRequest(root, req, res)) return;
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: '仅支持 POST' });
        try {
          const body = await readBodyJson(req);
          const paths = resolveBizhiPaths();
          const baseUrl = `http://127.0.0.1:${paths.port}`;

          // 若守护进程在线且允许无密码回环写，同步热更新守护进程；否则/同时落盘本地配置
          let daemonSynced = false;
          try {
            const health = await fetchDaemonJson(baseUrl, '/api/health', { timeoutMs: 1000 });
            if (health.ok) {
              if (body.patch && typeof body.patch === 'object') {
                const cur = await fetchDaemonJson(baseUrl, '/api/settings', { timeoutMs: 2500 });
                if (cur.ok && cur.data?.revision) {
                  const put = await fetchDaemonJson(baseUrl, '/api/settings', {
                    method: 'PUT',
                    headers: { 'if-match': cur.data.revision },
                    body: body.patch,
                    timeoutMs: 4000,
                  });
                  if (put.ok) daemonSynced = true;
                }
              }
              if (typeof body.persona === 'string') {
                const pRes = await fetchDaemonJson(baseUrl, '/api/persona', {
                  method: 'PUT',
                  body: { persona: body.persona },
                  timeoutMs: 3000,
                });
                if (pRes.ok) daemonSynced = true;
              }
              if (typeof body.momLetter === 'string') {
                const mRes = await fetchDaemonJson(baseUrl, '/api/mom-letter', {
                  method: 'PUT',
                  body: { content: body.momLetter },
                  timeoutMs: 3000,
                });
                if (mRes.ok) daemonSynced = true;
              }
            }
          } catch {
            // fall back to atomic file persistence below
          }

          if (!daemonSynced) {
            saveLocalConfig(paths, body);
          }
          const latest = loadLocalSnapshot(paths);
          sendJson(res, 200, { ok: true, daemonSynced, ...latest });
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || '保存失败' });
        }
      },
    }));

    routeDisposers.push(registerRoute({
      kind: 'exact',
      path: '/bizhi-dsh/api/action',
      handler: async (req, res) => {
        if (!guardApiRequest(root, req, res)) return;
        if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: '仅支持 POST' });
        try {
          const body = await readBodyJson(req);
          const paths = resolveBizhiPaths();
          const baseUrl = `http://127.0.0.1:${paths.port}`;
          const action = String(body.action || '');
          const map = {
            proactive: { p: '/api/proactive', m: 'POST', b: {} },
            daily: { p: '/api/daily', m: 'POST', b: {} },
            weekly: { p: '/api/weekly', m: 'POST', b: {} },
            dream: { p: '/api/dream', m: 'POST', b: {} },
            model_test: { p: '/api/model/test', m: 'POST', b: {} },
            chat: { p: '/api/chat', m: 'POST', b: { text: String(body.text || ''), images: [] }, t: 120000 },
            inbox: { p: '/api/agent/inbox', m: 'GET' },
          };
          const spec = map[action];
          if (!spec) return sendJson(res, 400, { ok: false, error: `未知动作: ${action}` });

          const out = await fetchDaemonJson(baseUrl, spec.p, { method: spec.m, body: spec.b, timeoutMs: spec.t || 15000 });
          if (!out.ok) {
            return sendJson(res, out.status || 502, { ok: false, error: out.data?.error || `HTTP ${out.status}` });
          }
          sendJson(res, 200, { ok: true, data: out.data });
        } catch (err) {
          sendJson(res, 503, {
            ok: false,
            error: '小知守护进程未唤醒或暂不可达；设置已支持离线直接保存，如需即时对话请在 DSH 对话框发送“查看小知状态”唤醒 MCP。',
            detail: err?.message || '',
          });
        }
      },
    }));

    if (typeof ctx.webServer?.tapIndex === 'function') {
      routeDisposers.push(ctx.webServer.tapIndex((html) => {
        if (typeof html !== 'string' || html.includes('/bizhi-dsh/panel.js')) return html;
        const tag = '<script defer src="/bizhi-dsh/panel.js"></script>';
        return html.includes('</body>') ? html.replace('</body>', `${tag}</body>`) : `${html}${tag}`;
      }));
    }
  });

  return getMcpServerConfig(config?.env || {});
}

export default { name, apply, getMcpServerConfig, PLUGIN_ROOT, MCP_ENTRY };
