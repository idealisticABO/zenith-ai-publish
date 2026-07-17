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

  // click notifications tab
  const notifTab = page.getByRole('button', { name: /通知|消息/ }).first();
  if (await notifTab.count() > 0) {
    await notifTab.click();
    await page.waitForTimeout(600);
  }

  // check table header widths
  const headers = await page.evaluate(() => {
    const ths = document.querySelectorAll('.glass-table thead th');
    return Array.from(ths).map((th, i) => ({
      idx: i,
      text: th.textContent.trim(),
      w: th.getBoundingClientRect().width,
      h: th.getBoundingClientRect().height,
      nowrap: getComputedStyle(th).whiteSpace,
    }));
  });
  console.log('=== Headers ===');
  headers.forEach(h => console.log(`  [${h.idx}] "${h.text}" ${h.w.toFixed(0)}x${h.h.toFixed(0)} nowrap=${h.nowrap}`));

  // check first data row cell dimensions
  const cells = await page.evaluate(() => {
    const tds = document.querySelectorAll('.glass-table tbody tr:first-child td');
    return Array.from(tds).map((td, i) => ({
      idx: i,
      text: td.textContent.trim().substring(0, 30),
      w: td.getBoundingClientRect().width,
      h: td.getBoundingClientRect().height,
      nowrap: getComputedStyle(td).whiteSpace,
    }));
  });
  console.log('\n=== First Row Cells ===');
  cells.forEach(c => console.log(`  [${c.idx}] "${c.text}" ${c.w.toFixed(0)}x${c.h.toFixed(0)} nowrap=${c.nowrap}`));

  // verify type/status/time are single-line (height < 40)
  const typeCell = cells[1];
  const statusCell = cells[2];
  const timeCell = cells[3];
  const allSingleLine = typeCell.h < 45 && statusCell.h < 45 && timeCell.h < 45;
  console.log(`\ntypeStatusTimeSingleLine=${allSingleLine} (type_h=${typeCell.h.toFixed(0)}, status_h=${statusCell.h.toFixed(0)}, time_h=${timeCell.h.toFixed(0)})`);

  // action buttons
  const editBtn = page.locator('table.glass-table button.btn-sm', { hasText: /编辑/ }).first();
  const btnBox = await editBtn.boundingBox();
  console.log(`\neditBtnHorizontal=${btnBox.width > btnBox.height} (${btnBox.width.toFixed(0)}x${btnBox.height.toFixed(0)})`);

  await page.screenshot({ path: 'scripts/notif-table-fix.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
