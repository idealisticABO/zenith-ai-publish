const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', e => console.log('[pageerror]', e.message));

  // login
  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('form');
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });

  // go to admin, open add-app dialog
  await page.goto('http://localhost:3456/admin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const addBtn = page.locator('button', { hasText: '添加应用' }).first();
  await addBtn.click();
  await page.waitForTimeout(600);

  // check type cards exist
  const comfyCard = await page.locator('text=ComfyUI 工作流').count();
  const rhCard = await page.locator('text=RunningHub 在线').count();
  const dropZone = await page.locator('text=拖拽 .json 工作流到这里').count();
  const pathInput = await page.locator('text=工作流文件路径').count();
  console.log(`comfyCard=${comfyCard} rhCard=${rhCard} dropZone=${dropZone} pathInputRemoved=${pathInput === 0}`);

  await page.screenshot({ path: 'scripts/admin-modal-1-comfyui.png' });

  // switch to runninghub
  await page.locator('text=RunningHub 在线').click();
  await page.waitForTimeout(400);
  const wfId = await page.locator('text=Workflow ID').count();
  const dropGone = await page.locator('text=拖拽 .json 工作流到这里').count();
  console.log(`afterSwitch: workflowIdField=${wfId} comfyDropHidden=${dropGone === 0}`);
  await page.screenshot({ path: 'scripts/admin-modal-2-runninghub.png' });

  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
