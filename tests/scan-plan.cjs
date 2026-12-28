const assert = require('node:assert/strict');
const { withSite } = require('./site.cjs');

async function writing(page, font, eraseDot = false) {
  const data = await page.evaluate(async ({ font, eraseDot }) => {
    await document.fonts.load('60px "' + font + '"');
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 280;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 900, 280);
    ctx.fillStyle = '#182864';
    ctx.font = '60px "' + font + '"';
    ctx.fillText('A little green boat came home.', 35, 85);
    ctx.fillText('Nine little birds sit in a line.', 35, 215);
    if (eraseDot) {
      ctx.fillStyle = 'white';
      ctx.fillRect(108, 50, 10, 12);
    }
    return canvas.toDataURL().split(',')[1];
  }, { font, eraseDot });
  return { name: 'writing.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

withSite(async page => {
  page.setDefaultTimeout(20000);
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto('index.html');
  await page.click('.scan-shortcut');
  await page.setInputFiles('#image-upload', await writing(page, 'Dancing Script', true));
  await page.click('#analyse-scan');
  await page.waitForSelector('#scan-review');
  assert.match(await page.inputValue('#extracted-text'), /little/);
  assert.match(await page.textContent('#scan-observation'), /dot/i);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  await page.click('#rotate-left');
  assert.ok(await page.isHidden('#scan-review'));
  await page.click('#rotate-right');
  await page.click('#analyse-scan');
  await page.click('#review-journey');
  await page.waitForSelector('#setup-review');
  assert.match(await page.textContent('#setup-review'), /scan/);
  await page.click('#setup-form button[type=submit]');
  await page.click('#views a[href="#the-journey"]');
  assert.equal(await page.locator('#plan-upcoming button').count(), 3);
  await page.locator('#plan-upcoming button').nth(1).click();
  assert.equal(await page.inputValue('#day-select'), '2');
  await page.click('#day-back');
  assert.match(await page.textContent('#personal-title'), /dots/);
  const model = await page.textContent('#personal-model');
  await page.click('#copy-workbook');
  await page.waitForURL('**/workbooks/editor.html');
  assert.ok((await page.inputValue('#practice-text')).includes(model));
  assert.ok(await page.isVisible('#preview-print'));
  console.log('Scan, photo correction, plan navigation and workbook handoff passed.');
});
