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

  // Apps tab - buttons should be horizontal not vertical
  const editBtn = page.locator('table.glass-table tbody button.btn-sm', { hasText: '编辑' }).first();
  const editBox = await editBtn.boundingBox();
  console.log('appsEditBtn=' + JSON.stringify(editBox));
  // a horizontally laid button should have width > height
  console.log('appsEditBtnHorizontal=' + (editBox.width > editBox.height));

  // categories tab
  const catTabs = await page.getByRole('button', { name: /^.*分类.*$/ }).all();
  if (catTabs.length > 0) await catTabs[0].click();
  await page.waitForTimeout(500);
  const catEdit = page.locator('table.glass-table tbody button.btn-sm', { hasText: '编辑' }).first();
  const catEditBox = await catEdit.boundingBox();
  console.log('catsEditBtn=' + JSON.stringify(catEditBox));
  console.log('catsEditBtnHorizontal=' + (catEditBox.width > catEditBox.height));

  // notifications tab
  const notifTab = page.getByRole('button', { name: /通知|消息/ }).first();
  const exists = await notifTab.count();
  if (exists > 0) {
    await notifTab.click();
    await page.waitForTimeout(500);
    const notifEdit = page.locator('table.glass-table tbody button.btn-sm', { hasText: '编辑' }).first();
    const cnt = await notifEdit.count();
    console.log('notifEditBtnFound=' + (cnt > 0));
    if (cnt > 0) {
      const nb = await notifEdit.boundingBox();
      console.log('notifEditBtn=' + JSON.stringify(nb));
      console.log('notifEditBtnHorizontal=' + (nb.width > nb.height));
    } else {
      console.log('notifTabEmpty=true');
    }
  } else {
    console.log('notifTabMissing=true');
  }

  // categories reorder via drag (simulated via DOM event dispatch)
  await page.getByRole('button', { name: /^.*分类.*$/ }).first().click();
  await page.waitForTimeout(500);
  const result = await page.evaluate(async () => {
    const rows = document.querySelectorAll('table.glass-table tbody tr[draggable="true"]');
    if (rows.length < 2) return { ok: false, reason: 'not enough rows' };
    const a = rows[0]; const b = rows[1];
    const dt = new DataTransfer();
    a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    b.dispatchEvent(new DragEvent('dragover',  { bubbles: true, dataTransfer: dt, cancelable: true }));
    b.dispatchEvent(new DragEvent('drop',      { bubbles: true, dataTransfer: dt, cancelable: true }));
    a.dispatchEvent(new DragEvent('dragend',   { bubbles: true, dataTransfer: dt }));
    return { ok: true };
  });
  console.log('catDragSimulated=' + JSON.stringify(result));
  await page.waitForTimeout(1500);
  // look for success toast
  const toastText = await page.locator('text=排序已保存').count();
  console.log('toastSuccess=' + (toastText > 0 ? 'yes' : 'no'));

  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
