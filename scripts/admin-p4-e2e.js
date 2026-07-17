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
  await page.waitForTimeout(400);

  await page.locator('.form-group:has(> label:text-is("名称 *")) input, .form-group:has(label:has-text("名称")) input').first().fill('p4-e2e-test');
  const wfFiles = fs.readdirSync('uploads/workflows').filter(f => f.endsWith('.json'));
  await page.setInputFiles('#adminWfInput', path.join('uploads/workflows', wfFiles[0]));
  await page.waitForTimeout(1500);

  await page.locator('button', { hasText: '创建应用' }).click();
  await page.waitForTimeout(2500);

  // verify via API
  const result = await page.evaluate(async () => {
    const r = await fetch('/api/apps/admin/all', { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } });
    const d = await r.json();
    const app = (d.apps || []).find(a => a.name === 'p4-e2e-test');
    if (!app) return { found: false };
    const cfg = app.workflow_config ? JSON.parse(app.workflow_config) : null;
    return { found: true, id: app.id, slug: app.slug, wf: app.workflow_file, version: cfg?.version, controls: cfg?.controls?.length };
  });
  console.log('created:', JSON.stringify(result));

  if (result.found) {
    await page.evaluate(async (id) => {
      await fetch('/api/apps/' + id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } });
    }, result.id);
    console.log('cleaned up');
  }
  console.log('pageErrors=' + (errors.length ? errors.join(' | ') : 'none'));
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
