const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('form');
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });

  await page.goto('http://localhost:3456/admin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.locator('button', { hasText: '添加应用' }).first().click();
  await page.waitForTimeout(500);

  // P4 checks
  const hint5mb = await page.locator('text=≤ 5MB').count();
  const hint10mb = await page.locator('text=≤ 10MB').count();
  const hint50mb = await page.locator('text=≤ 50MB').count();
  console.log(`sizeHints: wf5MB=${hint5mb} cover10MB=${hint10mb} video50MB=${hint50mb}`);

  // upload a real workflow json via the hidden input -> parse -> node label clickable
  const wfFiles = fs.readdirSync('uploads/workflows').filter(f => f.endsWith('.json'));
  await page.setInputFiles('#adminWfInput', path.join('uploads/workflows', wfFiles[0]));
  await page.waitForTimeout(1500);

  const labels = page.locator('label', { has: page.locator('input[type="checkbox"]') });
  const labelCount = await labels.count();
  console.log(`nodeLabels=${labelCount}`);

  // click label TEXT (not checkbox) and verify state toggles
  const firstEnabled = page.locator('label:has(input[type="checkbox"]:not([disabled]))').first();
  const cb = firstEnabled.locator('input[type="checkbox"]');
  const before = await cb.isChecked();
  await firstEnabled.locator('span').nth(1).click(); // click text span inside label
  await page.waitForTimeout(200);
  const after = await cb.isChecked();
  console.log(`labelTextClickToggles=${before !== after}`);

  await page.screenshot({ path: 'scripts/admin-modal-p4.png', fullPage: false });
  console.log('pageErrors=' + (errors.length ? errors.join(' | ') : 'none'));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
