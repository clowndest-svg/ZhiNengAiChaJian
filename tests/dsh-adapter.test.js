import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';

const { apply, name } = await import('../adapters/dsh/index.mjs');

test('DSH 插件包 apply() 同步注册桌面安全注入行、隔离静态与设置路由并拒绝跨站访问', async () => {
  assert.equal(name, 'bizhi-companion-dsh');

  const events = new Map();
  const disposers = [];
  const routes = new Map();

  const root = {
    on(evt, fn) {
      events.set(evt, fn);
      return () => events.delete(evt);
    },
    effect(fn) {
      const cleanup = fn();
      if (typeof cleanup === 'function') disposers.push(cleanup);
    },
    inject(deps, cb) {
      assert.deepEqual(deps, ['webServer']);
      cb({
        effect: (fn) => {
          const cleanup = fn();
          if (typeof cleanup === 'function') disposers.push(cleanup);
        },
        webServer: {
          registerRoute(spec) {
            routes.set(spec.path, spec.handler);
            return () => routes.delete(spec.path);
          },
          tapIndex() {
            return () => {};
          },
        },
      });
    },
    get() { return null; },
  };

  apply(root);

  // 1) 验证同步注册了内联安全 script 行
  const injectHandler = events.get('webserver/index-inject');
  assert.equal(typeof injectHandler, 'function');
  const table = [];
  injectHandler(table);
  assert.equal(table.length, 1);
  assert.equal(table[0].kind, 'script');
  assert.match(table[0].text, /\/bizhi-dsh\/panel\.js/);
  assert.match(table[0].text, /onerror=function\(\)\{\}/);
  // 幂等防重
  injectHandler(table);
  assert.equal(table.length, 1);

  // 2) 验证 /bizhi-dsh/panel.js 与安全校验
  assert.ok(routes.has('/bizhi-dsh/panel.js'));
  assert.ok(routes.has('/bizhi-dsh/api/bootstrap'));
  assert.ok(routes.has('/bizhi-dsh/api/settings'));
  assert.ok(routes.has('/bizhi-dsh/api/action'));

  const mockRes = () => {
    const res = { status: 0, headers: {}, body: '' };
    res.writeHead = (s, h) => { res.status = s; res.headers = h; };
    res.end = (b) => { res.body = String(b || ''); };
    return res;
  };

  const panelRes = mockRes();
  routes.get('/bizhi-dsh/panel.js')({}, panelRes);
  assert.equal(panelRes.status, 200);
  assert.match(panelRes.body, /attachShadow/);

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
  const parsed = JSON.parse(validBootstrapRes.body);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.settings?.companion);

  // 3) 卸载清理所有路由与钩子
  for (const d of disposers) d();
  assert.equal(routes.size, 0);
  assert.equal(events.size, 0);
  void EventEmitter;
});
