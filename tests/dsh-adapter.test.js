import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const { apply, name } = await import('../adapters/dsh/index.mjs');

test('DSH 插件包图标小于 256KiB、导出合法并通过真实 webServer.register 注册与安全校验', async () => {
  assert.equal(name, 'bizhi-companion-dsh');

  const iconPath = path.resolve('adapters/dsh/icon.png');
  const iconStat = fs.statSync(iconPath);
  assert.ok(iconStat.size > 0 && iconStat.size < 256 * 1024, `icon.png 超出 256 KiB 限制: ${iconStat.size}`);

  const pkgPath = path.resolve('adapters/dsh/package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.equal(pkg.exports['./package.json'], './package.json');
  assert.equal(pkg.exports['./client'], './client.js');
  assert.ok(pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));

  const req = createRequire(pkgPath);
  assert.equal(req.resolve('./package.json'), pkgPath);
  assert.equal(req.resolve('./client'), path.resolve('adapters/dsh/client.js'));

  const disposers = [];
  const routes = new Map();

  // 按真实 DSH webServer.register 契约模拟
  const root = {
    inject(deps, cb) {
      assert.deepEqual(deps, ['webServer']);
      cb({
        effect: (fn) => {
          const cleanup = fn();
          if (typeof cleanup === 'function') disposers.push(cleanup);
        },
        webServer: {
          register(spec) {
            routes.set(spec.path, spec.handler);
            return () => routes.delete(spec.path);
          },
        },
      });
    },
    get() { return null; },
  };

  apply(root);

  assert.ok(routes.has('/bizhi-dsh/avatar.png'));
  assert.ok(routes.has('/bizhi-dsh/api/bootstrap'));
  assert.ok(routes.has('/bizhi-dsh/api/settings'));
  assert.ok(routes.has('/bizhi-dsh/api/action'));

  const mockRes = () => {
    const res = { status: 0, headers: {}, body: null };
    res.writeHead = (s, h) => { res.status = s; res.headers = h; };
    res.end = (b) => { res.body = b; };
    return res;
  };

  const avatarRes = mockRes();
  routes.get('/bizhi-dsh/avatar.png')({}, avatarRes);
  assert.equal(avatarRes.status, 200);
  assert.equal(avatarRes.headers['Content-Type'], 'image/png');
  assert.ok(Buffer.isBuffer(avatarRes.body) && avatarRes.body.length === iconStat.size);

  const crossSiteRes = mockRes();
  await routes.get('/bizhi-dsh/api/bootstrap')(
    { headers: { host: '127.0.0.1:3000', 'sec-fetch-site': 'cross-site' } },
    crossSiteRes,
  );
  assert.equal(crossSiteRes.status, 403);

  const evilHostRes = mockRes();
  await routes.get('/bizhi-dsh/api/bootstrap')(
    { headers: { host: 'evil.example.com' } },
    evilHostRes,
  );
  assert.equal(evilHostRes.status, 403);

  const validBootstrapRes = mockRes();
  await routes.get('/bizhi-dsh/api/bootstrap')(
    { headers: { host: '127.0.0.1:3000', origin: 'dsh-app://app' } },
    validBootstrapRes,
  );
  assert.equal(validBootstrapRes.status, 200);
  const parsed = JSON.parse(String(validBootstrapRes.body || ''));
  assert.equal(parsed.ok, true);
  assert.ok(parsed.settings?.companion);
  assert.equal(parsed.provider?.id, 'snowluma');
  assert.equal(parsed.provider?.name, 'SnowLuma');
  assert.match(String(parsed.provider?.webUiUrl || ''), /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.match(String(parsed.provider?.processesUrl || ''), /\/processes$/);

  for (const d of disposers) d();
  assert.equal(routes.size, 0);
});

test('DSH 客户端模块正确注册 sidebarRightTabs、settings.section 并完整卸载', () => {
  const clientCode = fs.readFileSync(path.resolve('adapters/dsh/client.js'), 'utf8');
  let loadedBundle = null;
  const fakeWindow = {
    __ModuleLoader__: {
      load(entry) { loadedBundle = entry; },
    },
  };
  const fakeReact = {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
  };

  vm.runInNewContext(clientCode, { window: fakeWindow, fetch: () => {} });
  assert.equal(loadedBundle?.id, 'bizhi-companion-dsh');

  const pluginExport = loadedBundle.factory((id) => {
    if (id === 'react') return fakeReact;
    throw new Error(`unexpected require: ${id}`);
  });
  assert.equal(pluginExport.name, 'bizhi-companion-dsh');
  assert.deepEqual([...pluginExport.inject], ['slots']);

  const registeredTabs = [];
  const registeredSlots = [];
  const disposers = [];
  const ctx = {
    effect(fn) {
      const d = fn();
      if (typeof d === 'function') disposers.push(d);
    },
    slots: {
      inject(name, factory) {
        const token = factory();
        registeredSlots.push({ name, token });
        return () => {};
      },
      register(meta, render) { return { meta, render }; },
    },
    inject(deps, cb) {
      assert.deepEqual([...deps], ['sidebarRightTabs']);
      const disposeInner = cb({
        sidebarRightTabs: {
          register(tab) {
            registeredTabs.push(tab);
            return () => {
              const i = registeredTabs.indexOf(tab);
              if (i >= 0) registeredTabs.splice(i, 1);
            };
          },
        },
        slots: ctx.slots,
      });
      return { dispose: disposeInner };
    },
  };

  pluginExport.apply(ctx);
  assert.equal(registeredTabs.length, 1);
  assert.equal(registeredTabs[0].id, 'bizhi-companion');
  assert.equal(registeredTabs[0].guide?.[0]?.id, 'bizhi-companion');
  assert.ok(registeredSlots.some((s) => s.name === 'sidebar.right.pane.tab' && s.token.meta.key === 'bizhi-companion'));
  assert.ok(registeredSlots.some((s) => s.name === 'sidebar.right.pane.tab.title' && s.token.meta.key === 'bizhi-companion'));
  assert.ok(registeredSlots.some((s) => s.name === 'settings.section' && s.token.meta.id === 'bizhi-companion'));
  assert.match(clientCode, /SnowLuma ↗/);
  assert.match(clientCode, /qzone_import/);

  for (const d of disposers) d();
  assert.equal(registeredTabs.length, 0);
});
