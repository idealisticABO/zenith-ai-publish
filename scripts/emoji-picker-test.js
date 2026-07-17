const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', e => console.log('PAGE ERROR:', e.message));

  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });

  await page.goto('http://localhost:3456/admin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  // click 分类 tab
  await page.getByRole('button', { name: /分类/ }).click();
  await page.waitForTimeout(500);

  // find the emoji picker button (the one rendering the icon)
  const picker = page.locator('button[title="点击选择 emoji"]');
  const pickerCount = await picker.count();
  console.log('pickerButtons=' + pickerCount);
  if (pickerCount === 0) { await browser.close(); process.exit(1); }

  const initialIcon = await picker.first().textContent();
  console.log('initialIcon=' + (initialIcon || '').trim());

  // panel should be hidden
  const panelHiddenBefore = await page.locator('text=常用').isVisible() === false;
  console.log('panelHiddenBefore=' + panelHiddenBefore);

  // click to open
  await picker.first().click();
  await page.waitForTimeout(300);
  const panelOpen = await page.locator('text=常用').isVisible();
  console.log('panelOpenAfterClick=' + panelOpen);

  // count grid emoji buttons
  const gridButtons = await page.locator('button[title]:not([title="点击选择 emoji"])').count();
  console.log('gridButtonCount=' + gridButtons);

  // pick a specific emoji (e.g., 🚀)
  await page.locator('button[title="🚀"]').first().click();
  await page.waitForTimeout(400);

  const newIcon = (await picker.first().textContent() || '').trim();
  console.log('newIconAfterPick=' + newIcon);

  // panel should auto-close
  const panelClosedAfterPick = await page.locator('text=常用').isVisible() === false;
  console.log('panelClosedAfterPick=' + panelClosedAfterPick);

  // switch tab test
  await picker.first().click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: /^AI\/科技$/ }).click();
  await page.waitForTimeout(200);
  const aiTabActive = await page.locator('button[title="🧠"]').isVisible();
  console.log('aiTabSwitched=' + aiTabActive);

  // click outside to close
  await page.mouse.click(10, 10);
  await page.waitForTimeout(300);
  const panelClosedByOutsideClick = await page.locator('text=常用').isVisible() === false;
  console.log('panelClosedByOutsideClick=' + panelClosedByOutsideClick);

  await page.screenshot({ path: 'scripts/emoji-picker-test.png', clip: { x: 0, y: 0, width: 800, height: 600 } });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
