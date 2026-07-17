const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage();
  const logs = [];
  page.on('console', m => logs.push(`[console.${m.type()}] ${m.text()}`));
  page.on('pageerror', e => logs.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', r => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', r => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`); });

  await page.goto('http://localhost:3456/login', { waitUntil: 'networkidle', timeout: 20000 });
  await page.waitForTimeout(1500);

  const hasForm = await page.locator('form').count();
  const inputs = await page.locator('input').count();
  logs.push(`forms=${hasForm} inputs=${inputs}`);

  if (inputs >= 2) {
    await page.locator('input').first().fill('admin');
    await page.locator('input[type="password"]').fill('admin123');
    const [resp] = await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/auth/login'), { timeout: 8000 }).catch(() => null),
      page.locator('button[type="submit"]').click(),
    ]);
    logs.push(resp ? `LOGIN RESPONSE: ${resp.status()}` : 'LOGIN RESPONSE: none (request never fired!)');
    await page.waitForTimeout(2000);
    logs.push(`after-click url: ${page.url()}`);
    const toastText = await page.locator('.toast, [class*="toast"]').allTextContents().catch(() => []);
    logs.push(`toasts: ${JSON.stringify(toastText)}`);
  }

  console.log(logs.join('\n'));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
