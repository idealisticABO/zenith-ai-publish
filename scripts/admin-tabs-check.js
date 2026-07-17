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

  await page.goto('http://localhost:3456/admin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // measure tab button positions before/after switching
  const btns = page.locator('.hero-btn');
  const count = await btns.count();
  const before = [];
  for (let i = 0; i < count; i++) before.push(await btns.nth(i).boundingBox());

  await page.screenshot({ path: 'scripts/admin-tabs-apps.png', clip: { x: 0, y: 0, width: 1280, height: 500 } });

  // click 分类 tab
  await page.locator('.hero-btn', { hasText: '分类' }).click();
  await page.waitForTimeout(600);
  const after = [];
  for (let i = 0; i < count; i++) after.push(await btns.nth(i).boundingBox());

  let shifted = false;
  for (let i = 0; i < count; i++) {
    const dx = Math.abs(before[i].x - after[i].x), dw = Math.abs(before[i].width - after[i].width);
    if (dx > 0.5 || dw > 0.5) { shifted = true; console.log(`btn${i} moved dx=${dx.toFixed(1)} dw=${dw.toFixed(1)}`); }
  }
  console.log('tabsShift=' + shifted);

  // computed style of active vs inactive
  const styles = await page.evaluate(() => {
    const act = document.querySelector('.hero-btn.active');
    const inact = document.querySelector('.hero-btn:not(.active)');
    const pick = el => { const c = getComputedStyle(el); return { border: c.border, background: c.backgroundColor, fontWeight: c.fontWeight, color: c.color, padding: c.padding }; };
    return { active: pick(act), inactive: pick(inact) };
  });
  console.log(JSON.stringify(styles, null, 1));

  await page.screenshot({ path: 'scripts/admin-tabs-categories.png', clip: { x: 0, y: 0, width: 1280, height: 500 } });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
