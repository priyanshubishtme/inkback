const assert = require('node:assert/strict');
const { withSite } = require('./site.cjs');

async function sample(page, lines) {
  const png = await page.evaluate(async lines => {
    await document.fonts.load('60px "Patrick Hand"');
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 140 * lines.length;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#182864';
    ctx.font = '60px "Patrick Hand"';
    lines.forEach((line, i) => ctx.fillText(line, 35, 85 + i * 130));
    return canvas.toDataURL().split(',')[1];
  }, lines);
  return { name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}

withSite(async page => {
  page.setDefaultTimeout(30000);
  await page.goto('index.html');
  const photo = await sample(page, ['A small step still moves me', 'forward.']);
  await page.setInputFiles('#score-file', photo);
  await page.waitForSelector('#to-journey');
  // Supply a different expected character to exercise a known reading mismatch.
  await page.fill('#reference', 'A small step still moves me forword.');
  await page.click('#to-journey');
  await page.waitForSelector('#setup-review');
  await page.click('#setup-form button[type=submit]');
  const initial = await page.textContent('#personal-title');
  assert.match(initial, /bowl.*o/);
  assert.match(await page.textContent('#personal-model'), /moon/);
  const reviews = () => page.evaluate(() => JSON.parse(localStorage.getItem('inkback.journey.v1')).reviews);
  const first = (await reviews())[1];
  assert.ok(first.fromCard);
  assert.ok(first.checked > 0);
  assert.ok(!JSON.stringify(first).includes('forward'));

  await page.click('#photo-link');
  await page.selectOption('#photo-day', '10');
  await page.setInputFiles('#day1-upload', photo);
  await page.waitForSelector('#remove-day1-photo:enabled');
  assert.equal((await reviews())[10].match, 100);
  await page.click('#apply-day');
  assert.notEqual(await page.textContent('#personal-title'), initial);
  assert.match(await page.textContent('#personal-source'), /From Day 10/);
  await page.reload();
  assert.equal(await page.textContent('#personal-title'), initial);
  assert.deepEqual((await reviews())[1], first);
  await page.click('#views a[href="#progress"]');
  assert.equal(await page.locator('#review-days button').count(), 30);
  assert.equal(await page.locator('#review-days .measured').count(), 2);
  assert.equal(await page.textContent('#review-range'), 'Day 1 → Day 10');
  await page.click('[data-review-day="10"]');
  await page.click('#review-open');
  assert.equal(await page.inputValue('#photo-day'), '10');
  await page.click('#forget-review');
  assert.equal((await reviews())[10], undefined);
  await page.click('#read-saved');
  await page.waitForSelector('#forget-review');
  assert.equal((await reviews())[10].match, 100);
  await page.selectOption('#photo-day', '30');
  await page.setInputFiles('#day1-upload', await sample(page, ['']));
  await page.waitForSelector('#remove-day1-photo:enabled');
  assert.match(await page.textContent('#analysis-status'), /incomplete/);
  assert.deepEqual(Object.keys(await reviews()), ['1', '10']);

  // A controlled record separates progression logic from OCR variability.
  const result = await page.evaluate(() => {
    const step = { letter: 'o', drill: 'bowl', reason: 'shape' };
    const other = { letter: 'i', drill: 'dot', reason: 'shape' };
    const data = { values: [82, 50, 90], checked: 4, shapes: { 'bowl:o': [1, 3] } };
    const state = { reviews: InkbackPersonal.clean({
      1: { ...data, steps: [step] },
      10: { ...data, steps: [other, step], shapes: { 'bowl:o': [2, 3] } },
      30: { ...data, steps: [other], shapes: { 'bowl:o': [3, 3] } },
      31: { ...data, steps: [other] },
      21: { ...data, steps: [{ ...step, drill: 'constructor' }] }
    }) };
    InkbackPersonal.renderHistory(state);
    return {
      drills: [1, 2, 3, 10, 11, 30].map(day => {
        const item = InkbackPersonal.focus(state, day);
        return [item.letter, item.stage];
      }),
      days: Object.keys(state.reviews),
      comparison: document.getElementById('shape-history').textContent
    };
  });
  assert.deepEqual(result.drills, [['o', 0], ['o', 1], ['o', 2], ['o', 1], ['i', 0], ['i', 1]]);
  assert.deepEqual(result.days, ['1', '10', '30']);
  assert.match(result.comparison, /closed loops.*1\/3.*3\/3/);
  console.log('Home handoff, OCR, personalised drills, recheck and 30-day comparisons passed.');
});
