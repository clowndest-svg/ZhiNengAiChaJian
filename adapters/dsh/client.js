window.__ModuleLoader__.load({
  id: 'bizhi-companion-dsh',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    var React = require('react');
    var h = React.createElement;

    var CSS_ID = 'bizhi-companion-dsh/main.css';
    var CSS = [
      '.__bz_root{box-sizing:border-box;padding:12px 14px 24px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;overflow-y:auto;height:100%;display:flex;flex-direction:column;gap:10px}',
      '.__bz_hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.__bz_title{font-weight:600;font-size:13px;display:flex;align-items:center;gap:7px}',
      '.__bz_dot{width:8px;height:8px;border-radius:50%;background:#38c982;flex:none}',
      '.__bz_dot.off{background:#f0b443}',
      '.__bz_sub{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:2px}',
      '.__bz_tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.__bz_tab{border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:6px 4px;border-radius:7px;font:inherit;font-size:12px;cursor:pointer}',
      '.__bz_tab.active{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.__bz_card{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:11px 12px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:8px}',
      '.__bz_card h4{margin:0;font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:space-between;color:var(--dsw-alias-label-primary)}',
      '.__bz_stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}',
      '.__bz_stat{border-radius:8px;padding:7px 9px;background:var(--dsw-alias-bg-layer-3)}',
      '.__bz_statK{font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.__bz_statV{font-size:12px;font-weight:600;margin-top:2px;word-break:break-word}',
      '.__bz_field{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.__bz_chk{display:flex;align-items:center;justify-content:space-between;padding:7px 9px;border-radius:8px;background:var(--dsw-alias-bg-layer-3);font-size:12px;color:var(--dsw-alias-label-primary);cursor:pointer}',
      '.__bz_input,.__bz_select,.__bz_area{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);border-radius:7px;padding:6px 8px;font:inherit;font-size:12px;outline:none}',
      '.__bz_area{min-height:92px;resize:vertical;line-height:1.5}',
      '.__bz_row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.__bz_btn{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);border-radius:7px;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer}',
      '.__bz_btn.primary{border-color:var(--dsw-alias-state-business-primary,#3964fe);background:var(--dsw-alias-state-business-primary,#3964fe);color:#fff;font-weight:600}',
      '.__bz_btn:disabled{opacity:.5;cursor:not-allowed}',
      '.__bz_msg{background:var(--dsw-alias-bg-layer-3);border-radius:8px;padding:7px 9px;font-size:12px}',
      '.__bz_msgRole{font-size:11px;color:var(--dsw-alias-label-tertiary)}',
      '.__bz_toast{font-size:12px;padding:7px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}',
      '.__bz_toast.ok{color:#38c982;border-color:#38c982}',
      '.__bz_toast.err{color:#f06565;border-color:#f06565}'
    ].join('');

    function ensureCss() {
      try {
        if (typeof document === 'undefined') return;
        if (document.querySelector('style[data-plugin-css="' + CSS_ID + '"]')) return;
        var el = document.createElement('style');
        el.dataset.plugin = 'bizhi-companion-dsh';
        el.dataset.pluginCss = CSS_ID;
        el.textContent = CSS;
        (document.head || document.documentElement).appendChild(el);
      } catch {
        // never break host styles
      }
    }

    function BizhiIcon(props) {
      var size = (props && props.size) || 16;
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      h('path', { d: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z' }));
    }

    function getByPath(obj, dotPath) {
      return String(dotPath).split('.').reduce(function (acc, k) {
        return acc && typeof acc === 'object' ? acc[k] : undefined;
      }, obj);
    }

    function setByPath(obj, dotPath, val) {
      var keys = String(dotPath).split('.');
      var cur = obj;
      for (var i = 0; i < keys.length - 1; i += 1) {
        if (!cur[keys[i]] || typeof cur[keys[i]] !== 'object') cur[keys[i]] = {};
        cur = cur[keys[i]];
      }
      cur[keys[keys.length - 1]] = val;
    }

    async function apiJson(url, body) {
      var res = await fetch(url, {
        method: body !== undefined ? 'POST' : 'GET',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : { Accept: 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || ('HTTP ' + res.status));
      }
      return data;
    }

    function BizhiPanel() {
      ensureCss();
      var tabState = React.useState('overview');
      var tab = tabState[0], setTab = tabState[1];
      var snapState = React.useState(null);
      var snap = snapState[0], setSnap = snapState[1];
      var draftState = React.useState({});
      var draft = draftState[0], setDraft = draftState[1];
      var personaState = React.useState('');
      var persona = personaState[0], setPersona = personaState[1];
      var momState = React.useState('');
      var momLetter = momState[0], setMomLetter = momState[1];
      var toastState = React.useState(null);
      var toast = toastState[0], setToast = toastState[1];
      var busyState = React.useState(false);
      var busy = busyState[0], setBusy = busyState[1];
      var chatInputState = React.useState('');
      var chatInput = chatInputState[0], setChatInput = chatInputState[1];
      var chatLogState = React.useState([]);
      var chatLog = chatLogState[0], setChatLog = chatLogState[1];

      function notify(msg, kind) {
        setToast({ msg: String(msg || ''), kind: kind || 'ok' });
      }

      async function reload() {
        setBusy(true);
        try {
          var data = await apiJson('/bizhi-dsh/api/bootstrap');
          setSnap(data);
          setDraft(JSON.parse(JSON.stringify(data.settings || {})));
          setPersona(typeof data.persona === 'string' ? data.persona : '');
          setMomLetter(typeof data.momLetter === 'string' ? data.momLetter : '');
        } catch (err) {
          notify(err.message || '加载失败', 'err');
        } finally {
          setBusy(false);
        }
      }

      React.useEffect(function () {
        reload();
      }, []);

      function patchField(dotPath, val) {
        setDraft(function (prev) {
          var next = JSON.parse(JSON.stringify(prev || {}));
          setByPath(next, dotPath, val);
          return next;
        });
      }

      function renderInput(label, dotPath, opts) {
        opts = opts || {};
        var val = getByPath(draft, dotPath);
        if (opts.type === 'checkbox') {
          return h('label', { className: '__bz_chk', key: dotPath },
            h('span', null, label),
            h('input', {
              type: 'checkbox',
              checked: Boolean(val),
              onChange: function (e) { patchField(dotPath, e.target.checked); },
            }));
        }
        if (opts.options) {
          return h('label', { className: '__bz_field', key: dotPath },
            h('span', null, label),
            h('select', {
              className: '__bz_select',
              value: val ?? '',
              onChange: function (e) { patchField(dotPath, e.target.value); },
            }, opts.options.map(function (o) {
              return h('option', { key: o.value, value: o.value }, o.label);
            })));
        }
        var displayVal = opts.csv
          ? (Array.isArray(val) ? val.join(', ') : (val || ''))
          : (opts.type === 'password' ? (getByPath(draft, '__key_' + dotPath) || '') : (val ?? ''));
        return h('label', { className: '__bz_field', key: dotPath },
          h('span', null, label),
          h('input', {
            className: '__bz_input',
            type: opts.type || 'text',
            step: opts.step,
            min: opts.min,
            max: opts.max,
            placeholder: opts.type === 'password' ? (val ? '已设置(' + val + ')，留空保留' : '留空也可免 Key') : (opts.placeholder || ''),
            value: displayVal,
            onChange: function (e) {
              var v = e.target.value;
              if (opts.csv) patchField(dotPath, v.split(/[,，\s]+/).map(function (s) { return s.trim(); }).filter(Boolean));
              else if (opts.type === 'number') patchField(dotPath, v === '' ? '' : Number(v));
              else if (opts.type === 'password') { patchField('__key_' + dotPath, v); if (v.trim()) patchField(dotPath, v.trim()); }
              else patchField(dotPath, v);
            },
          }));
      }

      async function saveAllSettings() {
        setBusy(true);
        try {
          var clean = JSON.parse(JSON.stringify(draft || {}));
          for (var k of Object.keys(clean)) {
            if (k.startsWith('__key_')) delete clean[k];
          }
          await apiJson('/bizhi-dsh/api/settings', { patch: clean });
          notify('全部设置已保存生效', 'ok');
          await reload();
        } catch (err) {
          notify(err.message || '保存失败', 'err');
        } finally {
          setBusy(false);
        }
      }

      async function runAction(action) {
        setBusy(true);
        try {
          await apiJson('/bizhi-dsh/api/action', { action: action });
          notify('已执行动作：' + action, 'ok');
          await reload();
        } catch (err) {
          notify(err.message || '执行失败', 'err');
        } finally {
          setBusy(false);
        }
      }

      async function sendChat() {
        var text = chatInput.trim();
        if (!text) return;
        setChatInput('');
        setChatLog(function (prev) { return prev.concat([{ role: '你', text: text }]); });
        try {
          var out = await apiJson('/bizhi-dsh/api/action', { action: 'chat', text: text });
          var reply = (out.data && (out.data.text || out.data.reply)) || '';
          setChatLog(function (prev) { return prev.concat([{ role: '小知', text: reply }]); });
        } catch (err) {
          notify(err.message || '发送失败', 'err');
        }
      }

      var online = Boolean(snap && snap.daemonOnline);
      var compName = (snap && snap.settings && snap.settings.companion && snap.settings.companion.name) || '小知';
      var activeBackend = (snap && snap.status && snap.status.agent && snap.status.agent.activeBackend) || (snap && snap.settings && snap.settings.model && snap.settings.model.backend) || 'auto';

      return h('div', { className: '__bz_root' },
        h('div', { className: '__bz_hdr' },
          h('div', null,
            h('div', { className: '__bz_title' },
              h('span', { className: '__bz_dot' + (online ? '' : ' off') }),
              compName + ' BiZhi · 控制面板'),
            h('div', { className: '__bz_sub' }, online
              ? ('守护进程在线 (:' + snap.port + ') · 模型: ' + activeBackend)
              : '离线配置模式（可直接改设置；对话说“查看小知状态”唤醒 MCP）')),
          h('button', { className: '__bz_btn', disabled: busy, onClick: reload }, '刷新')),

        h('div', { className: '__bz_tabs' },
          [['overview', '总览'], ['settings', '全部设置'], ['persona', '人设档案'], ['chat', '对话/收件箱']].map(function (it) {
            return h('button', {
              key: it[0],
              className: '__bz_tab' + (tab === it[0] ? ' active' : ''),
              onClick: function () { setTab(it[0]); },
            }, it[1]);
          })),

        toast ? h('div', { className: '__bz_toast ' + toast.kind }, toast.msg) : null,

        tab === 'overview' ? h('div', { className: '__bz_card' },
          h('h4', null, '运行状态'),
          h('div', { className: '__bz_stats' }, [
            ['守护进程', online ? ('在线 (:' + snap.port + ')') : '未唤醒'],
            ['模型路由', activeBackend],
            ['QQ 通道', snap?.status?.qq?.connected ? '已连接' : (snap?.settings?.qq?.enabled ? '已开启待连' : '已关闭')],
            ['三层记忆', online ? ((snap?.status?.memories?.total ?? 0) + ' 条') : '唤醒后可读'],
            ['QQ 控 Agent', snap?.settings?.qq?.agentBridgeMode || 'command'],
            ['远程收件箱', online ? (((snap?.inbox?.tasks || []).filter(function (x) { return x.status === 'pending'; }).length) + ' 条待处理') : '-'],
          ].map(function (pair) {
            return h('div', { className: '__bz_stat', key: pair[0] },
              h('div', { className: '__bz_statK' }, pair[0]),
              h('div', { className: '__bz_statV' }, pair[1]));
          })),
          h('h4', { style: { marginTop: '6px' } }, '伴侣动作（需守护进程在线）'),
          h('div', { className: '__bz_row' }, [
            ['proactive', '主动找我一句', true],
            ['daily', '写今日日记', false],
            ['dream', '睡前做梦', false],
            ['weekly', '生成周记', false],
            ['model_test', '测模型通道', false],
          ].map(function (a) {
            return h('button', {
              key: a[0],
              className: '__bz_btn' + (a[2] ? ' primary' : ''),
              disabled: busy,
              onClick: function () { runAction(a[0]); },
            }, a[1]);
          }))) : null,

        tab === 'settings' ? h(React.Fragment, null,
          h('div', { className: '__bz_card' },
            h('h4', null, '① 伴侣身份 & 模型路由（免 Key 优先）'),
            renderInput('伴侣名称', 'companion.name'),
            renderInput('希望怎么称呼你', 'companion.userName', { placeholder: '如：学长 / 主人' }),
            renderInput('日常亲密昵称', 'companion.nickname'),
            renderInput('一句简介', 'companion.intro'),
            renderInput('模型后端策略', 'model.backend', {
              options: [
                { value: 'auto', label: 'auto（Sampling → CLI → API）' },
                { value: 'agent-cli', label: 'agent-cli（本地 CLI）' },
                { value: 'mcp-sampling', label: 'mcp-sampling（仅宿主采样）' },
                { value: 'api', label: 'api（OpenAI 兼容接口）' },
              ],
            }),
            renderInput('首选 Agent CLI', 'model.agentCli', {
              options: [
                { value: 'auto', label: 'auto' },
                { value: 'dsh', label: 'dsh' },
                { value: 'agy', label: 'agy' },
                { value: 'claude', label: 'claude' },
                { value: 'codex', label: 'codex' },
                { value: 'custom', label: 'custom' },
              ],
            }),
            renderInput('API Key（可选）', 'model.apiKey', { type: 'password' }),
            renderInput('聊天温度', 'model.temperature', { type: 'number', step: '0.05', min: '0.1', max: '1.5' })),

          h('div', { className: '__bz_card' },
            h('h4', null, '② QQ 通道 & QQ 远程控 Agent'),
            renderInput('启用 OneBot QQ 通道', 'qq.enabled', { type: 'checkbox' }),
            renderInput('白名单首人自动绑主人', 'qq.autoBindWhitelist', { type: 'checkbox' }),
            renderInput('群聊仅 @ 回复', 'qq.groupAtOnly', { type: 'checkbox' }),
            renderInput('机器人小号 QQ', 'qq.botAccount', { placeholder: '5~12 位数字' }),
            renderInput('主人私聊白名单（逗号分隔）', 'qq.whitelist', { csv: true }),
            renderInput('群聊白名单（逗号分隔）', 'qq.groupWhitelist', { csv: true }),
            renderInput('QQ 远程控 Agent 模式', 'qq.agentBridgeMode', {
              options: [
                { value: 'command', label: 'command（直连执行回传）' },
                { value: 'auto', label: 'auto（直连失败进收件箱）' },
                { value: 'inbox', label: 'inbox（全部进收件箱）' },
                { value: 'off', label: 'off（关闭）' },
              ],
            }),
            renderInput('QQ 控 Agent 指令前缀', 'qq.agentBridgePrefix')),

          h('div', { className: '__bz_card' },
            h('h4', null, '③ 记忆、情绪、语音与社交运营'),
            renderInput('主动找你聊天', 'proactive.enabled', { type: 'checkbox' }),
            renderInput('启用 5 维神经递质情绪', 'presence.neuroEnabled', { type: 'checkbox' }),
            renderInput('启用拟人遗忘曲线', 'presence.forgettingCurve', { type: 'checkbox' }),
            renderInput('启用语音合成 (TTS)', 'tts.enabled', { type: 'checkbox' }),
            renderInput('TTS 音色', 'tts.voice'),
            renderInput('启用 RVC 变声', 'tts.rvc.enabled', { type: 'checkbox' }),
            renderInput('RVC 音色模型', 'tts.rvc.model'),
            renderInput('启用社交平台总开关', 'social.enabled', { type: 'checkbox' }),
            renderInput('QQ 空间自动回复', 'social.qzoneAutoReply', { type: 'checkbox' }),
            renderInput('启用小红书自动化', 'social.xhsEnabled', { type: 'checkbox' }),
            renderInput('启用 X（推特）自动化', 'social.xEnabled', { type: 'checkbox' }),
            renderInput('启用抖音音轨理解', 'social.douyinAudioEnabled', { type: 'checkbox' }),
            renderInput('启用联网搜索', 'search.enabled', { type: 'checkbox' }),
            renderInput('允许聊天调用主人工具', 'ownerTools.enabled', { type: 'checkbox' }),
            renderInput('每日费用熔断上限 (元)', 'cost.maxDailyCostCny', { type: 'number', step: '0.1', min: '0', max: '100' }),
            h('div', { className: '__bz_row', style: { marginTop: '4px' } },
              h('button', { className: '__bz_btn primary', disabled: busy, onClick: saveAllSettings }, '保存全部设置')))) : null,

        tab === 'persona' ? h(React.Fragment, null,
          h('div', { className: '__bz_card' },
            h('h4', null, '角色人设 (persona.md)',
              h('button', {
                className: '__bz_btn primary',
                disabled: busy,
                onClick: async function () {
                  try { await apiJson('/bizhi-dsh/api/settings', { persona: persona }); notify('人设已保存', 'ok'); }
                  catch (e) { notify(e.message, 'err'); }
                },
              }, '保存人设')),
            h('textarea', { className: '__bz_area', value: persona, onChange: function (e) { setPersona(e.target.value); } })),
          h('div', { className: '__bz_card' },
            h('h4', null, '交心信 (mom-letter.md)',
              h('button', {
                className: '__bz_btn primary',
                disabled: busy,
                onClick: async function () {
                  try { await apiJson('/bizhi-dsh/api/settings', { momLetter: momLetter }); notify('交心信已保存', 'ok'); }
                  catch (e) { notify(e.message, 'err'); }
                },
              }, '保存交心信')),
            h('textarea', { className: '__bz_area', value: momLetter, onChange: function (e) { setMomLetter(e.target.value); } })),
          h('div', { className: '__bz_card' },
            h('h4', null, '小知自我档案'),
            h('pre', { style: { whiteSpace: 'pre-wrap', margin: 0, fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } },
              (snap && snap.selfNotes && (snap.selfNotes.text || snap.selfNotes.content)) || '唤醒守护进程后可查看'))) : null,

        tab === 'chat' ? h(React.Fragment, null,
          h('div', { className: '__bz_card' },
            h('h4', null, '与小知直接对话'),
            chatLog.length
              ? chatLog.map(function (m, idx) {
                return h('div', { className: '__bz_msg', key: idx },
                  h('div', { className: '__bz_msgRole' }, m.role),
                  h('div', null, m.text));
              })
              : h('div', { className: '__bz_sub' }, '发一句话试试（需先通过 MCP 唤醒守护进程）'),
            h('div', { className: '__bz_row' },
              h('input', {
                className: '__bz_input',
                style: { flex: 1 },
                placeholder: '跟小知说点什么…',
                value: chatInput,
                onChange: function (e) { setChatInput(e.target.value); },
              }),
              h('button', { className: '__bz_btn primary', disabled: busy, onClick: sendChat }, '发送'))),
          h('div', { className: '__bz_card' },
            h('h4', null, 'QQ /agent 远程收件箱',
              h('button', { className: '__bz_btn', onClick: reload }, '刷新')),
            (snap && snap.inbox && Array.isArray(snap.inbox.tasks) && snap.inbox.tasks.length)
              ? snap.inbox.tasks.slice(0, 12).map(function (t, idx) {
                return h('div', { className: '__bz_msg', key: t.id || idx },
                  h('div', { className: '__bz_msgRole' }, '[' + (t.status || 'pending') + '] ' + (t.userId || '主人')),
                  h('div', null, t.instruction || t.text || ''));
              })
              : h('div', { className: '__bz_sub' }, '暂无待处理远程指令'))) : null);
    }

    function mountRightSidebar(ctx) {
      var disposer = ctx.inject(['sidebarRightTabs'], function (injected) {
        var cleanups = [];
        try {
          var srt = injected.sidebarRightTabs;
          if (!srt || typeof srt.register !== 'function') return;
          cleanups.push(srt.register({
            id: 'bizhi-companion',
            kind: 'bizhi-companion',
            title: function () { return '小知 BiZhi'; },
            guide: [{
              id: 'bizhi-companion',
              order: 25,
              title: function () { return '小知 BiZhi'; },
              description: function () { return '查看小知状态、修改全部设置、编辑人设与对话'; },
              icon: BizhiIcon,
            }],
          }));
          if (injected.slots) {
            cleanups.push(injected.slots.inject('sidebar.right.pane.tab', function () {
              return injected.slots.register(
                { name: 'sidebar.right.pane.tab', key: 'bizhi-companion' },
                function () { return h(BizhiPanel, {}); }
              );
            }));
            cleanups.push(injected.slots.inject('sidebar.right.pane.tab.title', function () {
              return injected.slots.register(
                { name: 'sidebar.right.pane.tab.title', key: 'bizhi-companion' },
                function () { return h('span', null, '小知 BiZhi'); }
              );
            }));
          }
        } catch {
          cleanups.forEach(function (fn) { try { if (typeof fn === 'function') fn(); } catch {} });
          return;
        }
        return function () {
          cleanups.forEach(function (fn) { try { if (typeof fn === 'function') fn(); } catch {} });
        };
      });
      return function () {
        try { disposer?.dispose?.(); } catch {}
      };
    }

    function apply(ctx) {
      var stopSidebar = mountRightSidebar(ctx);
      if (typeof ctx.effect === 'function') {
        ctx.effect(function () { return stopSidebar; });
      }
      if (ctx.slots && typeof ctx.slots.inject === 'function') {
        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register(
            { name: 'settings.section', id: 'bizhi-companion', order: 28, label: '小知 BiZhi' },
            function () { return h(BizhiPanel, {}); }
          );
        });
      }
    }

    exports.name = 'bizhi-companion-dsh';
    exports.inject = ['slots'];
    exports.apply = apply;
    return module.exports;
  },
});
