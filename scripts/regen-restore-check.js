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
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERR:', m.text()); });

  // login via API to get token, then set localStorage
  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });

  // Inject: simulate clicking regenerate for task 386 by calling the same flow.
  // We navigate to dashboard and find the task row/card containing task 386's regenerate button.
  await page.goto('http://localhost:3456/dashboard', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  // Find all regenerate buttons and click the one whose task has input images.
  // Strategy: evaluate the React data isn't accessible; instead find the card that visually shows an input thumbnail.
  // Simpler: click each regen button until home shows blob images. But that navigates away.
  // Instead, directly drive the context: open home with regenerateData via window for task 386.
  const taskData = await page.evaluate(async () => {
    const token = localStorage.getItem('token');
    const r = await fetch('/api/tasks', { headers: { Authorization: 'Bearer ' + token } });
    const d = await r.json();
    const t = (d.tasks || []).find(x => x.input_images && x.input_images.length > 0 && !x.app_id);
    return t || null;
  });
  console.log('foundTask=' + (taskData ? taskData.id : 'none') + ' imgs=' + (taskData ? JSON.stringify(taskData.input_images) : ''));
  if (!taskData) { console.log('NO_TASK_WITH_IMAGES'); await browser.close(); process.exit(0); }

  // Click the 重新生成 button in the table row whose first cell is #<taskId>.
  const clicked = await page.evaluate((taskId) => {
    const rows = Array.from(document.querySelectorAll('table tbody tr'));
    for (const r of rows) {
      const firstCell = r.querySelector('td');
      if (firstCell && firstCell.textContent.trim() === '#' + taskId) {
        const regen = Array.from(r.querySelectorAll('button.task-btn')).find(b => (b.title||'').includes('重新生成'));
        if (regen) { regen.click(); return true; }
      }
    }
    return false;
  }, taskData.id);
  console.log('regenClicked=' + clicked + ' forTask=' + taskData.id);

  await page.waitForURL(/localhost:3456\/(\?.*)?$/, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(3000); // allow fetch->File

  console.log('afterClickURL=' + page.url());
  const promptVal = await page.locator('textarea').first().inputValue().catch(() => '');
  console.log('promptRestored=' + (promptVal.length > 0) + ' len=' + promptVal.length);
  const imgCount = await page.locator('img[src^="blob:"]').count();
  console.log('blobImagesInInput=' + imgCount);

  await page.screenshot({ path: 'scripts/regen-restore.png' });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
