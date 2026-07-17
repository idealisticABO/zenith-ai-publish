const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('[pageerror]', e.stack || e.message));

  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForSelector('form', { timeout: 10000 });

  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForTimeout(2500);
  console.log('url:', page.url());
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
