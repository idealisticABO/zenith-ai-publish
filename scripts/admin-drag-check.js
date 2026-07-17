const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });
  await page.goto('http://localhost:3456/admin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // Apps tab
  const appRows = await page.locator('table.glass-table tbody tr[draggable="true"]').count();
  console.log('appsDraggableRows=' + appRows);
  // grip handle should be present (dot-dot-dot ⋮⋮)
  const grips = await page.locator('table.glass-table tbody td:has-text("⋮⋮")').count();
  console.log('appsGrips=' + grips);

  // Categories tab
  await page.getByRole('button', { name: /^.*分类.*$/ }).click();
  await page.waitForTimeout(500);
  const catRows = await page.locator('table.glass-table tbody tr[draggable="true"]').count();
  console.log('catsDraggableRows=' + catRows);
  const catGrips = await page.locator('table.glass-table tbody td:has-text("⋮⋮")').count();
  console.log('catsGrips=' + catGrips);

  console.log('errors=' + (errors.length === 0 ? 'none' : errors.join(' | ')));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
