window.__ModuleLoader__.load({
  id: 'bizhi-companion-dsh',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    var React = require('react');
    var h = React.createElement;

    var CSS_ID = 'bizhi-companion-dsh/console-theme.v3.css';
    var CSS = [
      '.__bz_wrap{box-sizing:border-box;position:relative;color:#f1edf7;font-family:"Microsoft YaHei UI","Microsoft YaHei","PingFang SC",system-ui,sans-serif;font-size:13px;line-height:1.55;background:radial-gradient(600px 320px at 8% 0%,rgba(125,74,170,.22),transparent 65%),radial-gradient(500px 340px at 95% 95%,rgba(81,57,104,.22),transparent 60%),#15131b;border-radius:14px;padding:12px 12px 72px;min-height:100%;overflow-x:hidden}',
      '.__bz_wrap *{box-sizing:border-box}',
      '.__bz_topbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;border-radius:16px;background:rgba(27,23,34,.94);border:1px solid #393242;box-shadow:inset 0 1px 0 rgba(229,203,255,.06),0 8px 24px rgba(0,0,0,.28);margin-bottom:10px;flex-wrap:wrap}',
      '.__bz_topId{display:flex;align-items:center;gap:10px;min-width:0;flex:1}',
      '.__bz_avatar{width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #8d6ba8;background:#2c2638;flex:none}',
      '.__bz_nameRow{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.__bz_name{font-size:15px;font-weight:700;color:#f5eaff;letter-spacing:.02em}',
      '.__bz_chip{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:11px;background:#302539;border:1px solid #685276;color:#e6d5f4;white-space:nowrap}',
      '.__bz_dot{width:7px;height:7px;border-radius:50%;background:#82d8b1;box-shadow:0 0 0 3px rgba(130,216,177,.18);flex:none}',
      '.__bz_dot.off{background:#f2c381;box-shadow:0 0 0 3px rgba(242,195,129,.18)}',
      '.__bz_sub{font-size:11px;color:#bdb4cc;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.__bz_nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:5px;border-radius:14px;background:#1b1722;border:1px solid #393242;margin-bottom:10px}',
      '.__bz_navBtn{border:1px solid transparent;background:transparent;color:#bdb4cc;padding:7px 4px;border-radius:10px;font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:all .15s}',
      '.__bz_navBtn:hover{background:rgba(197,164,245,.1);color:#f1edf7}',
      '.__bz_navBtn.active{background:linear-gradient(135deg,#513968,#33273f);border-color:#8d6ba8;color:#f3e7ff;font-weight:600;box-shadow:0 2px 10px rgba(100,73,130,.28)}',
      '.__bz_subNav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}',
      '.__bz_pill{border:1px solid #393242;background:#211e29;color:#bdb4cc;padding:4px 10px;border-radius:999px;font:inherit;font-size:11px;cursor:pointer}',
      '.__bz_pill.active{background:linear-gradient(135deg,#513968,#33273f);border-color:#8d6ba8;color:#f3e7ff}',
      '.__bz_card{background:linear-gradient(135deg,#272130,#211e29 65%);border:1px solid #393242;border-radius:16px;padding:13px 14px;margin-bottom:10px;box-shadow:inset 0 1px 0 rgba(229,203,255,.05),0 6px 20px rgba(0,0,0,.18)}',
      '.__bz_cardHdr{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap}',
      '.__bz_cardTitle{font-size:13px;font-weight:700;color:#dfcafa;letter-spacing:.02em}',
      '.__bz_profHead{display:flex;align-items:center;gap:11px;margin-bottom:10px}',
      '.__bz_profAvatar{width:48px;height:48px;border-radius:14px;object-fit:cover;border:1px solid #8d6ba8;background:#2c2638;flex:none}',
      '.__bz_meter{display:grid;grid-template-columns:52px 1fr 34px;align-items:center;gap:8px;margin:6px 0;font-size:11px;color:#bdb4cc}',
      '.__bz_track{height:7px;border-radius:999px;background:#15131b;border:1px solid #393242;overflow:hidden}',
      '.__bz_fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#9faff8,#c5a4f5);transition:width .25s}',
      '.__bz_quickGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}',
      '.__bz_statsGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}',
      '.__bz_stat{background:#1b1722;border:1px solid #393242;border-radius:11px;padding:8px 10px}',
      '.__bz_statK{font-size:11px;color:#aaa0b9}',
      '.__bz_statV{font-size:12px;font-weight:600;color:#f1edf7;margin-top:2px;word-break:break-word}',
      '.__bz_fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:9px}',
      '.__bz_field{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#bdb4cc}',
      '.__bz_field.full{grid-column:1 / -1}',
      '.__bz_input,.__bz_select,.__bz_area{width:100%;border:1px solid #493b5c;background:#19151f;color:#f1edf7;border-radius:10px;padding:7px 10px;font:inherit;font-size:12px;outline:none;transition:border-color .15s,box-shadow .15s}',
      '.__bz_input:focus,.__bz_select:focus,.__bz_area:focus{border-color:#c5a4f5;box-shadow:0 0 0 3px rgba(197,164,245,.16)}',
      '.__bz_area{min-height:104px;resize:vertical;line-height:1.55}',
      '.__bz_toggleRow{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 11px;border-radius:11px;background:#1b1722;border:1px solid #393242;cursor:pointer;font-size:12px;color:#f1edf7}',
      '.__bz_switch{position:relative;width:36px;height:20px;border-radius:999px;background:#393242;border:1px solid #554762;flex:none;transition:background .15s}',
      '.__bz_switch.on{background:linear-gradient(135deg,#b79be9,#8d6ba8);border-color:#dfcafa}',
      '.__bz_switchKnob{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#f5eaff;transition:transform .15s}',
      '.__bz_switch.on .__bz_switchKnob{transform:translateX(16px);background:#21152f}',
      '.__bz_row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.__bz_btn,.__bz_linkBtn{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid #554762;background:rgba(197,164,245,.08);color:#f1edf7;border-radius:10px;padding:6px 11px;font:inherit;font-size:12px;font-weight:500;cursor:pointer;text-decoration:none;transition:all .15s}',
      '.__bz_btn:hover:not(:disabled),.__bz_linkBtn:hover{background:#392b49;border-color:#8d6ba8;color:#f5eaff}',
      '.__bz_btn:disabled{opacity:.5;cursor:not-allowed}',
      '.__bz_btn.primary{background:linear-gradient(135deg,#cfaff7,#b79be9);border-color:transparent;color:#21152f;font-weight:700;box-shadow:0 3px 12px rgba(165,123,213,.22)}',
      '.__bz_btn.primary:hover:not(:disabled){background:linear-gradient(135deg,#dfc4ff,#cbb0f7)}',
      '.__bz_linkBtn.accent{background:linear-gradient(135deg,#513968,#33273f);border-color:#8d6ba8;color:#f3e7ff}',
      '.__bz_mono{font-family:ui-monospace,Consolas,monospace;font-size:11px;background:#15131b;border:1px solid #393242;border-radius:8px;padding:6px 8px;color:#dfcafa;word-break:break-all}',
      '.__bz_chatBox{display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;padding-right:2px;margin-bottom:8px}',
      '.__bz_bubble{max-width:88%;padding:8px 12px;border-radius:14px;font-size:12px;white-space:pre-wrap;word-break:break-word}',
      '.__bz_bubble.her{align-self:flex-start;background:#292331;border:1px solid #393242;border-bottom-left-radius:4px}',
      '.__bz_bubble.me{align-self:flex-end;background:linear-gradient(135deg,#644982,#493260);color:#f5eaff;border-bottom-right-radius:4px}',
      '.__bz_savebar{position:sticky;bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:14px;background:rgba(33,27,42,.95);backdrop-filter:blur(10px);border:1px solid #685276;box-shadow:0 8px 28px rgba(0,0,0,.42);z-index:10;margin-top:6px}',
      '.__bz_toast{font-size:12px;margin-bottom:10px;padding:8px 12px;border-radius:11px;border:1px solid #554762;background:#211b2a}',
      '.__bz_toast.ok{border-color:#82d8b1;color:#82d8b1}',
      '.__bz_toast.err{border-color:#ffa9b9;color:#ffa9b9}',
      '.__bz_muted{font-size:11px;color:#aaa0b9}'
    ].join('');

    function ensureCss() {
      try {
        if (typeof document === 'undefined') return;
        var prev = document.querySelector('style[data-plugin="bizhi-companion-dsh"]');
        if (prev && prev.dataset.pluginCss === CSS_ID) return;
        if (prev) prev.remove();
        var el = document.createElement('style');
        el.dataset.plugin = 'bizhi-companion-dsh';
        el.dataset.pluginCss = CSS_ID;
        el.textContent = CSS;
        (document.head || document.documentElement).appendChild(el);
      } catch {
        // ignore style injection failure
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
      var secState = React.useState('all');
      var sec = secState[0], setSec = secState[1];
      var snapState = React.useState(null);
      var snap = snapState[0], setSnap = snapState[1];
      var draftState = React.useState({});
      var draft = draftState[0], setDraft = draftState[1];
      var dirtyState = React.useState(false);
      var dirty = dirtyState[0], setDirty = dirtyState[1];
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
          setDirty(false);
          setPersona(typeof data.persona === 'string' ? data.persona : '');
          setMomLetter(typeof data.momLetter === 'string' ? data.momLetter : '');
          setToast(null);
        } catch (err) {
          notify(err.message || '加载配置失败', 'err');
        } finally {
          setBusy(false);
        }
      }

      React.useEffect(function () {
        reload();
      }, []);

      function patchField(dotPath, val) {
        setDirty(true);
        setDraft(function (prev) {
          var next = JSON.parse(JSON.stringify(prev || {}));
          setByPath(next, dotPath, val);
          return next;
        });
      }

      function renderToggle(label, dotPath) {
        var on = Boolean(getByPath(draft, dotPath));
        return h('div', {
          className: '__bz_toggleRow',
          key: dotPath,
          role: 'switch',
          'aria-checked': on,
          onClick: function () { patchField(dotPath, !on); },
        },
        h('span', null, label),
        h('div', { className: '__bz_switch' + (on ? ' on' : '') },
          h('div', { className: '__bz_switchKnob' })));
      }

      function renderInput(label, dotPath, opts) {
        opts = opts || {};
        if (opts.type === 'checkbox') return renderToggle(label, dotPath);
        var val = getByPath(draft, dotPath);
        if (opts.options) {
          return h('label', { className: '__bz_field' + (opts.full ? ' full' : ''), key: dotPath },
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
        return h('label', { className: '__bz_field' + (opts.full ? ' full' : ''), key: dotPath },
          h('span', null, label),
          h('input', {
            className: '__bz_input',
            type: opts.type || 'text',
            step: opts.step,
            min: opts.min,
            max: opts.max,
            placeholder: opts.type === 'password' ? (val ? '已设置 (' + val + ')，留空保留' : '留空也可免 Key') : (opts.placeholder || ''),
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
          setDirty(false);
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
          var out = await apiJson('/bizhi-dsh/api/action', { action: action });
          var msg = (out.data && (out.data.reason || out.data.hint || out.data.message)) || ('已执行动作：' + action);
          notify(msg, 'ok');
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
        setChatLog(function (prev) { return prev.concat([{ role: 'me', text: text }]); });
        try {
          var out = await apiJson('/bizhi-dsh/api/action', { action: 'chat', text: text });
          var reply = (out.data && (out.data.text || out.data.reply)) || '';
          setChatLog(function (prev) { return prev.concat([{ role: 'her', text: reply }]); });
        } catch (err) {
          notify(err.message || '发送失败', 'err');
        }
      }

      var online = Boolean(snap && snap.daemonOnline);
      var comp = (snap && snap.settings && snap.settings.companion) || {};
      var compName = comp.name || '小知';
      var activeBackend = (snap && snap.status && snap.status.agent && snap.status.agent.activeBackend) || (snap && snap.settings && snap.settings.model && snap.settings.model.backend) || 'auto';
      var mood = (snap && snap.status && snap.status.mood) || {};
      var valence = Math.round(((typeof mood.valence === 'number' ? mood.valence : 0.65)) * 100);
      var energy = Math.round(((typeof mood.energy === 'number' ? mood.energy : 0.72)) * 100);
      var affection = Math.round(((typeof mood.affection === 'number' ? mood.affection : 0.8)) * 100);
      var provider = (snap && (snap.provider || (snap.qqSetup && snap.qqSetup.provider))) || {
        id: 'snowluma',
        name: 'SnowLuma',
        webUiUrl: 'http://127.0.0.1:5099/',
        processesUrl: 'http://127.0.0.1:5099/processes',
        wsUrl: 'ws://127.0.0.1:7788/onebot/snowluma',
        installed: false,
        loginHint: '在桌面 QQ 扫码登录机器人小号，再打开 SnowLuma 进程注入页手动接入该进程。',
      };
      var snowWebUrl = provider.webUiUrl || 'http://127.0.0.1:5099/';
      var snowProcUrl = provider.processesUrl || 'http://127.0.0.1:5099/processes';
      var consoleUrl = (snap && snap.consoleUrl) || ('http://127.0.0.1:' + ((snap && snap.port) || 7788) + '/');
      var showGroup = function (key) { return sec === 'all' || sec === key; };

      return h('div', { className: '__bz_wrap' },
        h('div', { className: '__bz_topbar' },
          h('div', { className: '__bz_topId' },
            h('img', { className: '__bz_avatar', src: '/bizhi-dsh/avatar.png', alt: compName }),
            h('div', { style: { minWidth: 0, flex: 1 } },
              h('div', { className: '__bz_nameRow' },
                h('span', { className: '__bz_name' }, compName),
                h('span', { className: '__bz_chip' },
                  h('span', { className: '__bz_dot' + (online ? '' : ' off') }),
                  online ? ('在线 :' + snap.port) : '配置模式'),
                h('span', { className: '__bz_chip' }, mood.label || mood.name || activeBackend)),
              h('div', { className: '__bz_sub' }, comp.intro || '有点小傲娇、但很会照顾人的女朋友'))),
          h('div', { className: '__bz_row' },
            provider.id === 'snowluma'
              ? h('a', { className: '__bz_linkBtn accent', href: snowWebUrl, target: '_blank', rel: 'noopener noreferrer', title: '打开 SnowLuma 注入管理页（新标签页）' }, 'SnowLuma ↗')
              : null,
            h('button', { className: '__bz_btn', disabled: busy, onClick: reload }, '刷新'))),

        h('div', { className: '__bz_nav' },
          [['overview', '陪伴总览'], ['settings', '全部设置'], ['persona', '人设档案'], ['chat', '对话收件箱']].map(function (it) {
            return h('button', {
              key: it[0],
              className: '__bz_navBtn' + (tab === it[0] ? ' active' : ''),
              onClick: function () { setTab(it[0]); },
            }, it[1]);
          })),

        toast ? h('div', { className: '__bz_toast ' + toast.kind }, toast.msg) : null,

        tab === 'overview' ? h(React.Fragment, null,
          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_profHead' },
              h('img', { className: '__bz_profAvatar', src: '/bizhi-dsh/avatar.png', alt: compName }),
              h('div', null,
                h('div', { className: '__bz_name' }, compName + (comp.nickname ? (' · 叫你「' + comp.nickname + '」') : '')),
                h('div', { className: '__bz_muted' }, mood.reason || '模型后端: ' + activeBackend + (online ? ' · 守护进程运行中' : ' · 修改设置可即时保存')))),
            [['愉悦', valence], ['精力', energy], ['亲密', affection]].map(function (m) {
              return h('div', { className: '__bz_meter', key: m[0] },
                h('span', null, m[0]),
                h('div', { className: '__bz_track' },
                  h('div', { className: '__bz_fill', style: { width: Math.max(8, Math.min(100, m[1])) + '%' } })),
                h('span', { style: { textAlign: 'right' } }, m[1] + '%'));
            })),

          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' },
              h('span', { className: '__bz_cardTitle' }, provider.name + ' QQ 注入入口与联动'),
              h('span', { className: '__bz_chip' }, provider.installed ? '已就绪' : '需指定重资产路径')),
            h('div', { className: '__bz_muted', style: { marginBottom: '8px' } }, provider.loginHint || ''),
            h('div', { className: '__bz_mono', style: { marginBottom: '8px' } }, '反向 WS: ' + (provider.wsUrl || 'ws://127.0.0.1:7788/onebot/snowluma')),
            h('div', { className: '__bz_row' },
              h('a', { className: '__bz_linkBtn accent', href: snowWebUrl, target: '_blank', rel: 'noopener noreferrer' }, '打开 ' + provider.name + ' 概览 ↗'),
              provider.processesUrl
                ? h('a', { className: '__bz_linkBtn accent', href: snowProcUrl, target: '_blank', rel: 'noopener noreferrer' }, '打开进程注入页 ↗')
                : null,
              h('a', { className: '__bz_linkBtn', href: consoleUrl, target: '_blank', rel: 'noopener noreferrer' }, '原完整控制台 ↗'),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qq_start'); } }, '启动/接入 QQ'),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qq_test'); } }, '发 QQ 测试消息'),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qzone_import'); } }, '从 ' + provider.name + ' 导入空间 Cookie'))),

          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' },
              h('span', { className: '__bz_cardTitle' }, '让她做点什么'),
              h('span', { className: '__bz_muted' }, online ? '守护进程已就绪' : '对话“查看小知状态”即可唤醒')),
            h('div', { className: '__bz_quickGrid' }, [
              ['proactive', '主动找你', true],
              ['daily', '写今日日记', false],
              ['dream', '睡前做梦', false],
              ['weekly', '生成周记', false],
              ['compact', '压缩记忆', false],
              ['handover', '给未来写交接信', false],
              ['model_test', '测模型通道', false],
            ].map(function (a) {
              return h('button', {
                key: a[0],
                className: '__bz_btn' + (a[2] ? ' primary' : ''),
                disabled: busy,
                onClick: function () { runAction(a[0]); },
              }, a[1]);
            }))),

          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '系统与通道读数')),
            h('div', { className: '__bz_statsGrid' }, [
              ['模型后端', activeBackend],
              ['QQ 协议端', provider.name + (snap?.status?.qq?.connected ? '（已连接）' : '（待接入）')],
              ['三层记忆', online ? ((snap?.status?.memories?.total ?? 0) + ' 条') : '唤醒后可读'],
              ['QQ 控 Agent', snap?.settings?.qq?.agentBridgeMode || 'command'],
              ['远程收件箱', online ? (((snap?.inbox?.tasks || []).filter(function (x) { return x.status === 'pending'; }).length) + ' 条待处理') : '0 条'],
              ['主动陪伴', snap?.settings?.proactive?.enabled ? '开启' : '关闭'],
            ].map(function (pair) {
              return h('div', { className: '__bz_stat', key: pair[0] },
                h('div', { className: '__bz_statK' }, pair[0]),
                h('div', { className: '__bz_statV' }, pair[1]));
            })))) : null,

        tab === 'settings' ? h(React.Fragment, null,
          h('div', { className: '__bz_subNav' },
            [['all', '全部分区'], ['core', '身份与模型'], ['qq', 'QQ 与 SnowLuma'], ['mem', '记忆与陪伴'], ['voice', '情绪语音'], ['social', '社交平台'], ['safe', '搜索与安全']].map(function (p) {
              return h('button', {
                key: p[0],
                className: '__bz_pill' + (sec === p[0] ? ' active' : ''),
                onClick: function () { setSec(p[0]); },
              }, p[1]);
            })),

          showGroup('core') ? h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '① 伴侣身份 & 免 Key 模型路由')),
            h('div', { className: '__bz_fields' },
              renderInput('伴侣名称', 'companion.name'),
              renderInput('希望怎么称呼你', 'companion.userName', { placeholder: '如：学长 / 主人' }),
              renderInput('日常亲密昵称', 'companion.nickname'),
              renderInput('一句简介', 'companion.intro', { full: true }),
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
                  { value: 'auto', label: 'auto（自动）' },
                  { value: 'dsh', label: 'dsh' },
                  { value: 'agy', label: 'agy' },
                  { value: 'claude', label: 'claude' },
                  { value: 'codex', label: 'codex' },
                  { value: 'custom', label: '自定义命令' },
                ],
              }),
              renderInput('API Base URL', 'model.apiBase', { placeholder: '留空默认官方/免 Key' }),
              renderInput('API Key（可选）', 'model.apiKey', { type: 'password' }),
              renderInput('聊天温度', 'model.temperature', { type: 'number', step: '0.05', min: '0.1', max: '1.5' }),
              renderInput('CLI 超时（秒）', 'model.agentCliTimeoutSeconds', { type: 'number', min: '15', max: '300' }))) : null,

          showGroup('qq') ? h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' },
              h('span', { className: '__bz_cardTitle' }, '② QQ 通道、SnowLuma 注入 & /agent 远程控制'),
              h('div', { className: '__bz_row' },
                h('a', { className: '__bz_linkBtn accent', href: snowWebUrl, target: '_blank', rel: 'noopener noreferrer' }, 'SnowLuma 概览 ↗'),
                provider.processesUrl
                  ? h('a', { className: '__bz_linkBtn accent', href: snowProcUrl, target: '_blank', rel: 'noopener noreferrer' }, '进程注入页 ↗')
                  : null)),
            h('div', { className: '__bz_muted', style: { marginBottom: '8px' } },
              '协议端：' + provider.name + (provider.installed ? ('（已找到：' + (provider.dir || '') + '）') : '（未检测到目录）') + ' · 反向 WS：' + (provider.wsUrl || '')),
            h('div', { className: '__bz_row', style: { marginBottom: '10px' } },
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qq_start'); } }, '启动/接入 ' + provider.name),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qq_stop'); } }, '停止 ' + provider.name),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qq_test'); } }, '发测试消息')),
            h('div', { className: '__bz_fields' },
              renderInput('启用 OneBot v11 QQ 通道', 'qq.enabled', { type: 'checkbox' }),
              renderInput('白名单首人自动绑为主人', 'qq.autoBindWhitelist', { type: 'checkbox' }),
              renderInput('群聊仅 @ 时回复', 'qq.groupAtOnly', { type: 'checkbox' }),
              renderInput('主动发送表情包', 'qq.sendStickers', { type: 'checkbox' }),
              renderInput('没回复时自然补一句', 'qq.selfFollowUp', { type: 'checkbox' }),
              renderInput('Windows 断线气泡提醒', 'qq.desktopNotify', { type: 'checkbox' }),
              renderInput('机器人小号 QQ', 'qq.botAccount', { placeholder: '5~12 位数字（同步写入 qq-account.txt）' }),
              renderInput('每小时回复上限', 'qq.maxRepliesPerHour', { type: 'number', min: '1', max: '500' }),
              renderInput('主人私聊白名单（逗号分隔）', 'qq.whitelist', { csv: true, full: true }),
              renderInput('群聊白名单（逗号分隔）', 'qq.groupWhitelist', { csv: true, full: true }),
              renderInput('QQ 远程控 Agent 模式', 'qq.agentBridgeMode', {
                options: [
                  { value: 'command', label: 'command（直连执行回传）' },
                  { value: 'auto', label: 'auto（直连失败进收件箱）' },
                  { value: 'inbox', label: 'inbox（全部进收件箱）' },
                  { value: 'off', label: 'off（关闭）' },
                ],
              }),
              renderInput('QQ 控 Agent 指令前缀', 'qq.agentBridgePrefix'))) : null,

          showGroup('mem') ? h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '③ 三层记忆 & 主动陪伴')),
            h('div', { className: '__bz_fields' },
              renderInput('主动找你聊天', 'proactive.enabled', { type: 'checkbox' }),
              renderInput('每晚睡前做梦反思', 'proactive.dreamEnabled', { type: 'checkbox' }),
              renderInput('免打扰开始时间', 'proactive.quietStart'),
              renderInput('免打扰结束时间', 'proactive.quietEnd'),
              renderInput('短期未压缩轮数', 'memory.shortTurns', { type: 'number', min: '6', max: '80' }),
              renderInput('每次召回条数', 'memory.retrieveCount', { type: 'number', min: '1', max: '30' }),
              renderInput('压缩阈值 (tokens)', 'memory.compactTokens', { type: 'number', min: '4000', max: '60000' }),
              renderInput('交接信阈值 (tokens)', 'memory.handoverTokens', { type: 'number', min: '8000', max: '120000' }))) : null,

          showGroup('voice') ? h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '④ 情绪系统 & 语音 TTS / RVC')),
            h('div', { className: '__bz_fields' },
              renderInput('启用 5 维神经递质情绪', 'presence.neuroEnabled', { type: 'checkbox' }),
              renderInput('启用拟人遗忘曲线', 'presence.forgettingCurve', { type: 'checkbox' }),
              renderInput('启用五感记忆', 'presence.sensesEnabled', { type: 'checkbox' }),
              renderInput('启用语音合成 (TTS)', 'tts.enabled', { type: 'checkbox' }),
              renderInput('TTS 音色', 'tts.voice'),
              renderInput('启用 RVC 变声', 'tts.rvc.enabled', { type: 'checkbox' }),
              renderInput('RVC 音色模型名', 'tts.rvc.model'))) : null,

          showGroup('social') ? h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '⑤ 多平台社交运营与登录联动')),
            h('div', { className: '__bz_row', style: { marginBottom: '10px' } },
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('qzone_import'); } }, '从 ' + provider.name + ' 导入空间 Cookie'),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('xhs_login'); } }, '小红书登录窗口'),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('x_login'); } }, 'X 登录窗口'),
              h('button', { className: '__bz_btn', disabled: busy, onClick: function () { runAction('douyin_connect'); } }, '抖音绑定')),
            h('div', { className: '__bz_fields' },
              renderInput('启用社交平台总开关', 'social.enabled', { type: 'checkbox' }),
              renderInput('QQ 空间自动回复', 'social.qzoneAutoReply', { type: 'checkbox' }),
              renderInput('启用小红书自动化', 'social.xhsEnabled', { type: 'checkbox' }),
              renderInput('小红书自动逛帖', 'social.xhsAutoBrowse', { type: 'checkbox' }),
              renderInput('小红书搜索关键词', 'social.xhsSearchKeywords', { full: true }),
              renderInput('启用 X（推特）自动化', 'social.xEnabled', { type: 'checkbox' }),
              renderInput('X 只读模式', 'social.xReadOnly', { type: 'checkbox' }),
              renderInput('启用抖音音轨理解', 'social.douyinAudioEnabled', { type: 'checkbox' }))) : null,

          showGroup('safe') ? h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '⑥ 联网搜索、主人工具 & 预算')),
            h('div', { className: '__bz_fields' },
              renderInput('启用联网搜索', 'search.enabled', { type: 'checkbox' }),
              renderInput('搜索引擎', 'search.provider', {
                options: [
                  { value: 'deepseek', label: 'deepseek' },
                  { value: 'scrape', label: 'scrape（免费抓取）' },
                ],
              }),
              renderInput('允许聊天调用主人工具', 'ownerTools.enabled', { type: 'checkbox' }),
              renderInput('允许 Windows 桌面操控', 'ownerTools.desktop', { type: 'checkbox' }),
              renderInput('每日费用熔断上限 (元)', 'cost.maxDailyCostCny', { type: 'number', step: '0.1', min: '0', max: '100' }))) : null,

          h('div', { className: '__bz_savebar' },
            h('span', { className: '__bz_muted' }, dirty ? '有未保存的设置更改' : '设置与本地配置已同步'),
            h('button', { className: '__bz_btn primary', disabled: busy, onClick: saveAllSettings }, '保存全部设置'))) : null,

        tab === 'persona' ? h(React.Fragment, null,
          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' },
              h('span', { className: '__bz_cardTitle' }, '角色人设 (persona.md)'),
              h('button', {
                className: '__bz_btn primary',
                disabled: busy,
                onClick: async function () {
                  try { await apiJson('/bizhi-dsh/api/settings', { persona: persona }); notify('人设已保存', 'ok'); }
                  catch (e) { notify(e.message, 'err'); }
                },
              }, '保存人设')),
            h('textarea', { className: '__bz_area', rows: 9, value: persona, onChange: function (e) { setPersona(e.target.value); } })),
          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' },
              h('span', { className: '__bz_cardTitle' }, '交心信 (mom-letter.md)'),
              h('button', {
                className: '__bz_btn primary',
                disabled: busy,
                onClick: async function () {
                  try { await apiJson('/bizhi-dsh/api/settings', { momLetter: momLetter }); notify('交心信已保存', 'ok'); }
                  catch (e) { notify(e.message, 'err'); }
                },
              }, '保存交心信')),
            h('textarea', { className: '__bz_area', rows: 5, value: momLetter, onChange: function (e) { setMomLetter(e.target.value); } })),
          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '小知自我档案')),
            h('pre', { style: { whiteSpace: 'pre-wrap', margin: 0, fontSize: '12px', color: '#bdb4cc' } },
              (snap && snap.selfNotes && (snap.selfNotes.text || snap.selfNotes.content)) || '唤醒守护进程后可查看'))) : null,

        tab === 'chat' ? h(React.Fragment, null,
          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' }, h('span', { className: '__bz_cardTitle' }, '与小知直接对话')),
            h('div', { className: '__bz_chatBox' },
              chatLog.length
                ? chatLog.map(function (m, idx) {
                  return h('div', { className: '__bz_bubble ' + m.role, key: idx }, m.text);
                })
                : h('div', { className: '__bz_muted' }, '发一句话试试（需通过 MCP 对话唤醒守护进程）')),
            h('div', { style: { display: 'flex', gap: '8px' } },
              h('input', {
                className: '__bz_input',
                style: { flex: 1 },
                placeholder: '跟小知说点什么…',
                value: chatInput,
                onChange: function (e) { setChatInput(e.target.value); },
              }),
              h('button', { className: '__bz_btn primary', disabled: busy, onClick: sendChat }, '发送'))),
          h('div', { className: '__bz_card' },
            h('div', { className: '__bz_cardHdr' },
              h('span', { className: '__bz_cardTitle' }, 'QQ /agent 远程收件箱'),
              h('button', { className: '__bz_btn', onClick: reload }, '刷新')),
            (snap && snap.inbox && Array.isArray(snap.inbox.tasks) && snap.inbox.tasks.length)
              ? snap.inbox.tasks.slice(0, 12).map(function (t, idx) {
                return h('div', { className: '__bz_stat', style: { marginBottom: '6px' }, key: t.id || idx },
                  h('div', { className: '__bz_statK' }, '[' + (t.status || 'pending') + '] ' + (t.userId || '主人')),
                  h('div', { className: '__bz_statV', style: { fontWeight: 400 } }, t.instruction || t.text || ''));
              })
              : h('div', { className: '__bz_muted' }, '暂无待处理远程指令'))) : null);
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
              description: function () { return '仿原控制台的陪伴、SnowLuma 注入跳转、全部设置与对话面板'; },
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
