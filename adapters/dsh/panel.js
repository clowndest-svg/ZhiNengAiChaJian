(() => {
  if (typeof window === 'undefined' || window.__BIZHI_DSH_PANEL_MOUNTED__) return;
  window.__BIZHI_DSH_PANEL_MOUNTED__ = true;

  const host = document.createElement('div');
  host.id = 'bizhi-dsh-shadow-host';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147482000;';
  const shadow = host.attachShadow({ mode: 'open' });

  const isDarkTheme = () => {
    const b = document.body;
    const html = document.documentElement;
    if (!b && !html) return true;
    return b?.hasAttribute('data-ds-dark-theme') || html?.classList.contains('dark') || !document.body?.classList.contains('light');
  };

  shadow.innerHTML = `
    <style>
      :host {
        --bg: #15171e;
        --bg2: #1d2029;
        --bg3: #272b36;
        --fg: #eef0f5;
        --fg2: #9ba3b4;
        --border: rgba(255, 255, 255, 0.12);
        --accent: #6c8cff;
        --ok: #38c982;
        --warn: #f0b443;
        --danger: #f06565;
        font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
      }
      :host([data-theme="light"]) {
        --bg: #f5f7fb;
        --bg2: #ffffff;
        --bg3: #edf0f6;
        --fg: #181c24;
        --fg2: #5b6474;
        --border: rgba(15, 23, 42, 0.12);
      }
      * { box-sizing: border-box; }
      .fab {
        pointer-events: auto;
        position: fixed;
        right: 0;
        top: 42%;
        transform: translateY(-50%);
        background: var(--bg2);
        color: var(--fg);
        border: 1px solid var(--border);
        border-right: 0;
        border-radius: 10px 0 0 10px;
        padding: 10px 7px;
        font-size: 12px;
        font-weight: 600;
        writing-mode: vertical-rl;
        letter-spacing: 2px;
        cursor: pointer;
        box-shadow: -4px 6px 20px rgba(0,0,0,0.28);
        opacity: 0.88;
        transition: opacity .15s, padding-right .15s;
      }
      .fab:hover { opacity: 1; padding-right: 10px; }
      .drawer {
        pointer-events: auto;
        position: fixed;
        top: 10px;
        right: 10px;
        bottom: 10px;
        width: min(410px, calc(100vw - 20px));
        background: var(--bg);
        color: var(--fg);
        border: 1px solid var(--border);
        border-radius: 14px;
        box-shadow: -10px 16px 40px rgba(0,0,0,0.45);
        display: none;
        flex-direction: column;
        overflow: hidden;
        font-size: 13px;
      }
      .drawer.open { display: flex; }
      .hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 12px 14px; background: var(--bg2); border-bottom: 1px solid var(--border);
      }
      .hdr-title { font-weight: 600; font-size: 14px; display: flex; align-items: center; gap: 8px; }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ok); }
      .dot.off { background: var(--warn); }
      .sub { font-size: 11px; color: var(--fg2); margin-top: 2px; }
      .tabs {
        display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 4px; padding: 6px 10px; background: var(--bg2); border-bottom: 1px solid var(--border);
      }
      .tab {
        border: 0; background: transparent; color: var(--fg2); padding: 6px 4px; border-radius: 7px;
        font-size: 12px; cursor: pointer; font-family: inherit;
      }
      .tab.active { background: rgba(108,140,255,0.18); color: var(--fg); font-weight: 600; }
      .body { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 10px; }
      .pane { display: none; flex-direction: column; gap: 10px; }
      .pane.active { display: flex; }
      .card { background: var(--bg2); border: 1px solid var(--border); border-radius: 10px; padding: 11px; }
      .card h4 { margin: 0 0 8px 0; font-size: 13px; display: flex; justify-content: space-between; align-items: center; }
      .stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
      .stat { background: var(--bg3); border-radius: 8px; padding: 7px 9px; }
      .stat-k { font-size: 11px; color: var(--fg2); }
      .stat-v { font-size: 13px; font-weight: 600; margin-top: 2px; }
      .grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
      label.f { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: var(--fg2); }
      label.f.chk {
        flex-direction: row; align-items: center; justify-content: space-between;
        background: var(--bg3); padding: 7px 9px; border-radius: 8px; color: var(--fg);
      }
      input[type="text"], input[type="number"], input[type="password"], select, textarea {
        width: 100%; background: var(--bg3); color: var(--fg); border: 1px solid var(--border);
        border-radius: 7px; padding: 6px 8px; font-size: 12px; font-family: inherit;
      }
      textarea { min-height: 96px; resize: vertical; line-height: 1.5; }
      .btn-row { display: flex; flex-wrap: wrap; gap: 6px; }
      button.btn {
        border: 1px solid var(--border); background: var(--bg3); color: var(--fg);
        border-radius: 7px; padding: 6px 10px; font-size: 12px; cursor: pointer; font-family: inherit;
      }
      button.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
      .msg-list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
      .msg { background: var(--bg3); border-radius: 8px; padding: 7px 9px; font-size: 12px; }
      .msg-role { font-size: 11px; color: var(--fg2); }
      .toast {
        padding: 7px 12px; font-size: 12px; border-top: 1px solid var(--border);
        background: var(--bg2); display: none;
      }
      .toast.show { display: block; }
      .toast.ok { color: var(--ok); }
      .toast.err { color: var(--danger); }
      .muted { color: var(--fg2); font-size: 12px; }
    </style>

    <button class="fab" id="fabBtn" title="打开小知（BiZhi）控制与设置面板">小知设置</button>
    <div class="drawer" id="drawer" role="dialog" aria-label="小知 BiZhi 控制台">
      <div class="hdr">
        <div>
          <div class="hdr-title"><span class="dot off" id="dot"></span><span id="hdrName">小知 BiZhi · 控制面板</span></div>
          <div class="sub" id="hdrSub">点击加载配置…</div>
        </div>
        <div class="btn-row">
          <button class="btn" id="btnRefresh">刷新</button>
          <button class="btn" id="btnClose">收起</button>
        </div>
      </div>

      <div class="tabs">
        <button class="tab active" data-tab="overview">总览</button>
        <button class="tab" data-tab="settings">全部设置</button>
        <button class="tab" data-tab="persona">人设/档案</button>
        <button class="tab" data-tab="chat">对话/收件箱</button>
      </div>

      <div class="body">
        <section class="pane active" id="pane-overview">
          <div class="card">
            <h4>运行状态</h4>
            <div class="stats" id="statsBox"></div>
          </div>
          <div class="card">
            <h4>伴侣快捷动作（需已唤醒 MCP）</h4>
            <div class="btn-row">
              <button class="btn primary" data-act="proactive">主动找我一句</button>
              <button class="btn" data-act="daily">写今日日记</button>
              <button class="btn" data-act="dream">睡前做梦</button>
              <button class="btn" data-act="weekly">生成周记</button>
              <button class="btn" data-act="model_test">测模型通道</button>
            </div>
          </div>
        </section>

        <section class="pane" id="pane-settings">
          <div class="card">
            <h4>① 伴侣身份 & 模型路由（免 Key 优先）</h4>
            <div class="grid">
              <label class="f">伴侣名称<input type="text" data-path="companion.name" /></label>
              <label class="f">希望怎么称呼你<input type="text" data-path="companion.userName" placeholder="如：学长 / 主人" /></label>
              <label class="f">日常亲密昵称<input type="text" data-path="companion.nickname" /></label>
              <label class="f">一句简介<input type="text" data-path="companion.intro" /></label>
              <label class="f">模型后端策略
                <select data-path="model.backend">
                  <option value="auto">auto（Sampling → CLI → API）</option>
                  <option value="agent-cli">agent-cli（本地 CLI）</option>
                  <option value="mcp-sampling">mcp-sampling（仅宿主采样）</option>
                  <option value="api">api（OpenAI 兼容接口）</option>
                </select>
              </label>
              <label class="f">首选 Agent CLI
                <select data-path="model.agentCli">
                  <option value="auto">auto</option>
                  <option value="dsh">dsh</option>
                  <option value="agy">agy</option>
                  <option value="claude">claude</option>
                  <option value="codex">codex</option>
                  <option value="custom">custom</option>
                </select>
              </label>
              <label class="f">API Key（可选，留空保留原值）<input type="password" data-path="model.apiKey" /></label>
              <label class="f">聊天温度<input type="number" step="0.05" min="0.1" max="1.5" data-path="model.temperature" /></label>
            </div>
          </div>

          <div class="card">
            <h4>② QQ 通道 & QQ 远程控 Agent</h4>
            <div class="grid">
              <label class="f chk"><span>启用 OneBot QQ</span><input type="checkbox" data-path="qq.enabled" /></label>
              <label class="f chk"><span>白名单首人自动绑主人</span><input type="checkbox" data-path="qq.autoBindWhitelist" /></label>
              <label class="f chk"><span>群聊仅 @ 回复</span><input type="checkbox" data-path="qq.groupAtOnly" /></label>
              <label class="f">机器人小号 QQ<input type="text" data-path="qq.botAccount" placeholder="5~12 位数字" /></label>
              <label class="f">主人私聊白名单（逗号分隔）<input type="text" data-path="qq.whitelist" data-type="csv" /></label>
              <label class="f">群聊白名单（逗号分隔）<input type="text" data-path="qq.groupWhitelist" data-type="csv" /></label>
              <label class="f">QQ 远程控 Agent 模式
                <select data-path="qq.agentBridgeMode">
                  <option value="command">command（直连执行回传）</option>
                  <option value="auto">auto（直连失败进收件箱）</option>
                  <option value="inbox">inbox（全部进收件箱）</option>
                  <option value="off">off（关闭）</option>
                </select>
              </label>
              <label class="f">指令前缀<input type="text" data-path="qq.agentBridgePrefix" /></label>
            </div>
          </div>

          <div class="card">
            <h4>③ 记忆、陪伴、语音 & 社交开关</h4>
            <div class="grid">
              <label class="f chk"><span>主动找你聊天</span><input type="checkbox" data-path="proactive.enabled" /></label>
              <label class="f chk"><span>启用 5 维神经递质情绪</span><input type="checkbox" data-path="presence.neuroEnabled" /></label>
              <label class="f chk"><span>启用拟人遗忘曲线</span><input type="checkbox" data-path="presence.forgettingCurve" /></label>
              <label class="f chk"><span>启用语音合成 (TTS)</span><input type="checkbox" data-path="tts.enabled" /></label>
              <label class="f">TTS 音色<input type="text" data-path="tts.voice" /></label>
              <label class="f chk"><span>启用 RVC 变声</span><input type="checkbox" data-path="tts.rvc.enabled" /></label>
              <label class="f">RVC 音色模型<input type="text" data-path="tts.rvc.model" /></label>
              <label class="f chk"><span>启用社交平台总开关</span><input type="checkbox" data-path="social.enabled" /></label>
              <label class="f chk"><span>QQ 空间自动回复</span><input type="checkbox" data-path="social.qzoneAutoReply" /></label>
              <label class="f chk"><span>启用小红书自动化</span><input type="checkbox" data-path="social.xhsEnabled" /></label>
              <label class="f chk"><span>启用 X（推特）自动化</span><input type="checkbox" data-path="social.xEnabled" /></label>
              <label class="f chk"><span>启用抖音音轨理解</span><input type="checkbox" data-path="social.douyinAudioEnabled" /></label>
              <label class="f chk"><span>启用联网搜索</span><input type="checkbox" data-path="search.enabled" /></label>
              <label class="f chk"><span>允许聊天调用主人工具</span><input type="checkbox" data-path="ownerTools.enabled" /></label>
              <label class="f">每日费用熔断上限 (元)<input type="number" step="0.1" min="0" max="100" data-path="cost.maxDailyCostCny" /></label>
            </div>
            <div class="btn-row" style="margin-top: 10px;">
              <button class="btn primary" id="btnSaveSettings">保存全部设置</button>
            </div>
          </div>
        </section>

        <section class="pane" id="pane-persona">
          <div class="card">
            <h4>角色人设（persona.md）<button class="btn primary" id="btnSavePersona">保存</button></h4>
            <textarea id="personaInput" rows="8"></textarea>
          </div>
          <div class="card">
            <h4>交心信（mom-letter.md）<button class="btn primary" id="btnSaveMom">保存</button></h4>
            <textarea id="momInput" rows="5"></textarea>
          </div>
          <div class="card">
            <h4>小知自我档案</h4>
            <pre id="selfNotesBox" class="muted" style="white-space:pre-wrap;margin:0;">唤醒守护进程后可查看</pre>
          </div>
        </section>

        <section class="pane" id="pane-chat">
          <div class="card">
            <h4>与小知直接对话</h4>
            <div class="msg-list" id="chatLog"><div class="muted">发送一句试试看（需守护进程已唤醒）</div></div>
            <div style="display:flex;gap:6px;margin-top:8px;">
              <input type="text" id="chatInput" placeholder="跟小知说点什么…" />
              <button class="btn primary" id="btnSendChat">发送</button>
            </div>
          </div>
          <div class="card">
            <h4>QQ /agent 收件箱 <button class="btn" id="btnReloadInbox">刷新</button></h4>
            <div class="msg-list" id="inboxList"><div class="muted">暂无数据</div></div>
          </div>
        </section>
      </div>

      <div class="toast" id="toast"></div>
    </div>
  `;

  const syncTheme = () => {
    host.dataset.theme = isDarkTheme() ? 'dark' : 'light';
  };
  syncTheme();
  try {
    new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-ds-dark-theme'] });
    if (document.body) new MutationObserver(syncTheme).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-ds-dark-theme'] });
  } catch { /* ignore */ }

  const $ = (sel) => shadow.querySelector(sel);
  const $$ = (sel) => shadow.querySelectorAll(sel);

  function showToast(text, kind = 'ok') {
    const t = $('#toast');
    t.textContent = text;
    t.className = 'toast show ' + kind;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { t.className = 'toast'; }, 3500);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getByPath(obj, p) {
    return p.split('.').reduce((acc, k) => (acc && typeof acc === 'object' ? acc[k] : undefined), obj);
  }

  function setByPath(obj, p, val) {
    const keys = p.split('.');
    let cur = obj;
    for (let i = 0; i < keys.length - 1; i += 1) {
      if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  }

  async function apiJson(url, opts = {}) {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function applyBootstrap(snap) {
    const online = Boolean(snap.daemonOnline);
    $('#dot').className = 'dot' + (online ? '' : ' off');
    const compName = snap.settings?.companion?.name || '小知';
    $('#hdrName').textContent = `${compName} BiZhi · 控制面板`;
    $('#hdrSub').textContent = online
      ? `守护进程在线 (:${snap.port}) · 模型后端: ${snap.status?.agent?.activeBackend || snap.settings?.model?.backend || 'auto'}`
      : `离线配置模式（修改设置可直接保存；发消息或唤醒 MCP 后运行）`;

    const stats = [
      ['守护进程', online ? `在线 (:${snap.port})` : '未唤醒（可离线改设置）'],
      ['模型路由', snap.status?.agent?.activeBackend || snap.settings?.model?.backend || 'auto'],
      ['QQ 通道', snap.status?.qq?.connected ? '已连接' : (snap.settings?.qq?.enabled ? '已启用待连接' : '已关闭')],
      ['三层记忆', online ? `${snap.status?.memories?.total ?? 0} 条` : '唤醒后可读'],
      ['QQ 控 Agent', snap.settings?.qq?.agentBridgeMode || 'command'],
      ['远程收件箱', online ? `${snap.inbox?.tasks?.filter((x) => x.status === 'pending').length ?? 0} 条待处理` : '-'],
    ];
    $('#statsBox').innerHTML = stats
      .map(([k, v]) => `<div class="stat"><div class="stat-k">${esc(k)}</div><div class="stat-v">${esc(v)}</div></div>`)
      .join('');

    for (const el of $$('[data-path]')) {
      const val = getByPath(snap.settings, el.dataset.path);
      if (el.type === 'checkbox') el.checked = Boolean(val);
      else if (el.dataset.type === 'csv') el.value = Array.isArray(val) ? val.join(', ') : (val || '');
      else if (el.type === 'password') {
        el.value = '';
        el.placeholder = val ? `已设置 (${val})，留空保留` : '留空也可免 Key 运行';
      } else el.value = val ?? '';
    }
    if (typeof snap.persona === 'string') $('#personaInput').value = snap.persona;
    if (typeof snap.momLetter === 'string') $('#momInput').value = snap.momLetter;
    if (snap.selfNotes) $('#selfNotesBox').textContent = snap.selfNotes.text || snap.selfNotes.content || '暂无自我档案';
    if (Array.isArray(snap.inbox?.tasks)) {
      $('#inboxList').innerHTML = snap.inbox.tasks.length
        ? snap.inbox.tasks.slice(0, 12).map((t) => `<div class="msg"><div class="msg-role">[${esc(t.status)}] ${esc(t.userId || '主人')}</div><div>${esc(t.instruction || t.text || '')}</div></div>`).join('')
        : '<div class="muted">暂无待处理远程指令</div>';
    }
  }

  async function refresh() {
    try {
      const snap = await apiJson('/bizhi-dsh/api/bootstrap');
      applyBootstrap(snap);
    } catch (err) {
      showToast(err.message, 'err');
    }
  }

  $('#fabBtn').addEventListener('click', () => {
    $('#drawer').classList.add('open');
    refresh();
  });
  $('#btnClose').addEventListener('click', () => $('#drawer').classList.remove('open'));
  $('#btnRefresh').addEventListener('click', refresh);

  $$('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.tab').forEach((b) => b.classList.toggle('active', b === btn));
      $$('.pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + btn.dataset.tab));
    });
  });

  $('#btnSaveSettings').addEventListener('click', async () => {
    const patch = {};
    for (const el of $$('[data-path]')) {
      const p = el.dataset.path;
      if (el.type === 'checkbox') setByPath(patch, p, el.checked);
      else if (el.dataset.type === 'csv') setByPath(patch, p, el.value.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean));
      else if (el.type === 'number') { if (el.value !== '') setByPath(patch, p, Number(el.value)); }
      else if (el.type === 'password') { if (el.value.trim()) setByPath(patch, p, el.value.trim()); }
      else setByPath(patch, p, el.value);
    }
    try {
      await apiJson('/bizhi-dsh/api/settings', { method: 'POST', body: { patch } });
      showToast('全部设置已保存');
      await refresh();
    } catch (err) { showToast(err.message, 'err'); }
  });

  $('#btnSavePersona').addEventListener('click', async () => {
    try {
      await apiJson('/bizhi-dsh/api/settings', { method: 'POST', body: { persona: $('#personaInput').value } });
      showToast('人设已保存');
    } catch (err) { showToast(err.message, 'err'); }
  });

  $('#btnSaveMom').addEventListener('click', async () => {
    try {
      await apiJson('/bizhi-dsh/api/settings', { method: 'POST', body: { momLetter: $('#momInput').value } });
      showToast('交心信已保存');
    } catch (err) { showToast(err.message, 'err'); }
  });

  $$('[data-act]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiJson('/bizhi-dsh/api/action', { method: 'POST', body: { action: btn.dataset.act } });
        showToast('已执行: ' + btn.dataset.act);
        await refresh();
      } catch (err) { showToast(err.message, 'err'); }
    });
  });

  $('#btnSendChat').addEventListener('click', async () => {
    const input = $('#chatInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    const log = $('#chatLog');
    if (log.querySelector('.muted')) log.innerHTML = '';
    log.insertAdjacentHTML('beforeend', `<div class="msg"><div class="msg-role">你</div><div>${esc(text)}</div></div>`);
    try {
      const out = await apiJson('/bizhi-dsh/api/action', { method: 'POST', body: { action: 'chat', text } });
      const reply = out.data?.text || out.data?.reply || '';
      log.insertAdjacentHTML('beforeend', `<div class="msg"><div class="msg-role">小知</div><div>${esc(reply)}</div></div>`);
      log.scrollTop = log.scrollHeight;
    } catch (err) { showToast(err.message, 'err'); }
  });

  $('#btnReloadInbox').addEventListener('click', refresh);

  const attachHost = () => {
    const parent = document.body || document.documentElement;
    if (parent && !host.isConnected) parent.appendChild(host);
  };
  if (document.body) attachHost();
  else window.addEventListener('DOMContentLoaded', attachHost, { once: true });
})();
