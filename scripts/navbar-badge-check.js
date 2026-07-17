const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('form');
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });

  // publish a notification via API so there is 1 unread
  const nid = await page.evaluate(async () => {
    const tok = localStorage.getItem('token');
    const r = await fetch('/api/notifications', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'ui-badge-test', content: 'test' }) });
    return (await r.json()).id;
  });

  // reload so navbar fetches unread count
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  const badge = page.locator('button[title="Messages"] span.bg-red-500');
  const visibleBefore = await badge.count() > 0 && await badge.first().isVisible();
  const badgeText = visibleBefore ? await badge.first().textContent() : '(none)';
  console.log(`badgeVisibleWithUnread=${visibleBefore} text=${badgeText.trim()}`);
  await page.screenshot({ path: 'scripts/navbar-badge-on.png', clip: { x: 0, y: 500, width: 120, height: 400 } });

  // open notification panel -> should mark read and clear badge
  await page.locator('button[title="Messages"]').click();
  await page.waitForTimeout(1500);
  const panelVisible = await page.locator('text=消息通知').isVisible();
  const badgeAfterOpen = await badge.count();
  console.log(`panelOpen=${panelVisible} badgeClearedAfterOpen=${badgeAfterOpen === 0}`);

  // close panel, reload page -> badge should stay hidden (persisted server-side)
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const badgeAfterReload = await page.locator('button[title="Messages"] span.bg-red-500').count();
  console.log(`badgeStillHiddenAfterReload=${badgeAfterReload === 0}`);
  await page.screenshot({ path: 'scripts/navbar-badge-off.png', clip: { x: 0, y: 500, width: 120, height: 400 } });

  // cleanup
  await page.evaluate(async (id) => {
    const tok = localStorage.getItem('token');
    await fetch('/api/notifications/' + id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok } });
  }, nid);
  console.log('cleaned up notification', nid);
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
