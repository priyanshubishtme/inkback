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
  page.setDefaultTimeout(30000);
  await page.goto('index.html');
  await page.setInputFiles('#score-file', await writing(page, 'Dancing Script', true));
  await page.waitForSelector('#home-photo polygon');
  assert.match(await page.textContent('#observation'), /Shape check.*little.*Joined strokes.*dot/i);
  assert.match(await page.textContent('#drill-how'), /dot/i);
  await page.click('#photo-marks .ink-toggle');
  assert.equal(await page.locator('#home-photo svg').evaluate(el => el.style.display), 'none');
  await page.click('#photo-marks .ink-toggle');
  await page.click('#to-journey');
  await page.waitForSelector('#setup-review');
  await page.click('#setup-form button[type=submit]');
  assert.match(await page.textContent('#personal-title'), /dots/i);

  await page.click('#photo-link');
  await page.setInputFiles('#day1-upload', await writing(page, 'Dancing Script', true));
  await page.waitForSelector('#remove-day1-photo:enabled');
  await page.selectOption('#photo-day', '10');
  await page.setInputFiles('#day1-upload', await writing(page, 'Caveat'));
  await page.waitForSelector('#remove-day1-photo:enabled');
  assert.ok(await page.locator('.ink-photo img:visible').count());
  await page.selectOption('#photo-day', '1');
  await page.waitForSelector('#read-saved:enabled');
  await page.click('#read-saved');
  await page.waitForSelector('#photos .ink-photo polygon');
  await page.click('#practise-mark');
  assert.match(await page.textContent('#personal-title'), /dots/i);
  await page.reload();
  assert.match(await page.textContent('#personal-title'), /dots/i);
  await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.goto('index.html');
  await page.setInputFiles('#score-file', await writing(page, 'Caveat'));
  await page.waitForSelector('#letter-coach');
  await page.fill('#reference', 'A little green boot came home. Nine little birds sit in a line.');
  await page.waitForSelector('#home-photo polygon');
  assert.match(await page.textContent('#observation'), /Expected “o”.*saw “a”/i);
  assert.equal(await page.locator('#home-photo polygon.active').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  console.log('Cursive and semi-cursive photo marks, corrections and Journey persistence passed.');
});
