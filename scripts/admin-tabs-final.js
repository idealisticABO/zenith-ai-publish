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

  // cycle all tabs, measure container x-position for jitter
  const tabs = ['应用', '用户', '服务器', '设置', '分类', '通知'];
  let maxShift = 0;
  let prevX = null;
  for (const t of tabs) {
    await page.locator('.hero-btn', { hasText: t }).click();
    await page.waitForTimeout(450);
    const box = await page.locator('.hero-btn').first().boundingBox();
    if (prevX !== null) maxShift = Math.max(maxShift, Math.abs(box.x - prevX));
    prevX = box.x;
  }
  console.log('maxShiftAcrossAllTabs=' + maxShift.toFixed(2) + 'px');

  // screenshot of categories tab (active state visible)
  await page.locator('.hero-btn', { hasText: '分类' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'scripts/admin-tabs-final.png', clip: { x: 0, y: 0, width: 1280, height: 420 } });

  // open add-app modal -> category chips
  await page.locator('.hero-btn', { hasText: '应用' }).click();
  await page.waitForTimeout(400);
  await page.locator('button', { hasText: '添加应用' }).first().click();
  await page.waitForTimeout(500);
  const chip = page.locator('label', { hasText: 'ComfyUI 应用' }).first();
  await chip.scrollIntoViewIfNeeded();
  const chipBox1 = await chip.boundingBox();
  await chip.click(); // toggle off
  await page.waitForTimeout(250);
  const chipBox2 = await chip.boundingBox();
  console.log('chipSizeStable=' + (Math.abs(chipBox1.width - chipBox2.width) < 8));
  await chip.click(); // toggle back on
  await page.waitForTimeout(250);
  await chip.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'scripts/admin-chips.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
