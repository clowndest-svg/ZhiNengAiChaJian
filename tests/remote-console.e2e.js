import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { startTestServer } from './helpers/runtime.js';

test('远程 SnowLuma 入口只接受明确配置的同主机 HTTPS 地址', { timeout: 60000 }, async t => {
  const app = await startTestServer(t, { settings: { qq: { enabled: false }, proactive: { enabled: false } } });
  const executablePath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  for (const [configured, visible] of [
    ['', false],
    ['https://remote-console.test:15099/', true],
    ['http://remote-console.test:15099/', false],
    ['https://other-host.test/', false],
    ['https://name:secret@remote-console.test/', false],
  ]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await context.route('https://remote-console.test/**', async route => {
      const url = new URL(route.request().url());
      const response = await context.request.get(app.base + url.pathname + url.search);
      if (url.pathname === '/') {
        const html = await response.text();
        await route.fulfill({ response, body: html.replace('<head>', `<head><meta name="bizhi-remote-snowluma" content="${configured}">`) });
      } else if (url.pathname === '/api/qq/setup') {
        const data = await response.json();
        await route.fulfill({ response, json: { ...data, provider: { ...data.provider, id: 'snowluma', webUiUrl: 'http://127.0.0.1:5099/' } } });
      } else await route.fulfill({ response });
    });
    await page.goto('https://remote-console.test/?view=settings');
    await page.waitForFunction(() => document.querySelector('#qqConsoleHint')?.hidden === false);
    assert.equal(await page.locator('#qqConsoleLink').isVisible(), visible, configured);
    if (visible) {
      assert.equal(await page.locator('#qqConsoleLink').getAttribute('href'), configured);
      assert.equal(await page.locator('#qqConsoleProcesses').getAttribute('href'), configured + 'processes');
    }
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});
