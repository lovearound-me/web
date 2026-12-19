// Run with Playwright installed, after python3 build.py. No account or server.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/js/api.js' && !route.request().url().includes('?real')) return route.fulfill({
      contentType: 'text/javascript',
      body: "export * from './api.js?real'; export async function signal(id) { window.sent.push(id); }",
    });
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<body></body>' });
    return route.fulfill({ path: fileURLToPath(new URL('../public' + pathname, import.meta.url)) });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async () => {
    const { homeScreen } = await import('/js/home.js');
    const { m, subscribe } = await import('/js/model.js');
    const { settings } = await import('/js/settings.js');
    m.contacts = Array.from({ length: 31 }, (_, i) => ({
      id: String(i), label: 'Name ' + String(i).padStart(2, '0'), color: 1, close: i === 0,
    }));
    settings.lastSent['30'] = 1;
    window.sent = [];
    const home = homeScreen();
    subscribe(home.update);
    document.body.append(home.el);
  });
  const rows = page.locator('button.contact-row');
  assert.equal(await rows.count(), 30);
  assert.match(await rows.first().innerText(), /Name 30/);
  assert.match(await rows.last().innerText(), /Name 29/);

  // The confirmation and a second click must stay on the same person.
  const row = rows.nth(14);
  for (let i = 0; i < 2; i++) {
    await row.click();
    assert.match(await row.innerText(), /Name 14/);
    assert.equal(await row.locator('.sent-mark').count(), 1);
  }
  assert.deepEqual(await page.evaluate(() => window.sent), ['14', '14']);
  await page.evaluate(async () => {
    const { homeScreen } = await import('/js/home.js');
    document.body.replaceChildren(homeScreen().el);
  });
  assert.match(await rows.first().innerText(), /Name 14/);
} finally {
  await browser.close();
}
