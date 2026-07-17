const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = fs.readdirSync(root).find(d => d.startsWith('chromium-'));
const exe = path.join(root, dir, 'chrome-win64', 'chrome.exe');

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto('http://localhost:3456/login', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('form');
  await page.locator('input').first().fill('admin');
  await page.locator('input[type="password"]').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('http://localhost:3456/', { timeout: 8000 });
  await page.goto('http://localhost:3456/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  // Find first app card; check creator span visibility WITHOUT hover
  const card = page.locator('a[href*="/app/"]').first();
  await card.scrollIntoViewIfNeeded();
  // Move mouse far away to guarantee no hover
  await page.mouse.move(10, 10);
  await page.waitForTimeout(500);

  // creator row: img with ring-1 or the initial bubble + 11px span
  const creatorSpan = card.locator('span.truncate');
  const count = await creatorSpan.count();
  let visible = false, text = '(none)', inViewport = false;
  if (count > 0) {
    visible = await creatorSpan.first().isVisible();
    text = (await creatorSpan.first().textContent() || '').trim();
    const box = await creatorSpan.first().boundingBox();
    const cardBox = await card.boundingBox();
    // check the span is within the card's visible bounds (not clipped below)
    inViewport = box && cardBox && (box.y + box.height) <= (cardBox.y + cardBox.height + 1);
    console.log('spanBox=', JSON.stringify(box), 'cardBottom=', cardBox.y + cardBox.height);
  }
  console.log(`creatorSpanCount=${count} visibleNoHover=${visible} withinCard=${inViewport} text=${text}`);

  // also check computed opacity of the creator row
  const opacity = await card.locator('span.truncate').first().evaluate(el => {
    let node = el, minOp = 1;
    while (node && node.tagName !== 'A') {
      const o = parseFloat(getComputedStyle(node).opacity);
      minOp = Math.min(minOp, o);
      node = node.parentElement;
    }
    return minOp;
  }).catch(() => 'n/a');
  console.log('minOpacityChain=' + opacity);

  await page.screenshot({ path: 'scripts/card-creator-nohover.png', clip: { x: 80, y: 350, width: 700, height: 550 } });
  await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
