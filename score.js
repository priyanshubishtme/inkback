// The shareable canvas contains scores and a reaction. Photo crops stay in the review panel.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const characters = [
    ['The Secret Agent', 'This note has a security clearance.', 'Your pen is writing in code again.', 'The reader would like a hint.'],
    ['The Shape Shifter', 'Every letter brought a costume.', 'The alphabet is trying new outfits.', 'A few loops took a day off.'],
    ['The Wave Rider', 'Your pen took the scenic route.', 'That baseline came with a surf report.', 'Your pen saw a hill and went for it.'],
    ['The Typesetter', 'Your printer is getting nervous.', 'Even the margins are standing up straight.', 'The ruler would like your autograph.'],
    ['The Smooth Operator', 'That pen has been practising in secret.', 'One more page and the pen gets a raise.', 'Your notebook just asked for an encore.']
  ];
  const card = $('score-card');
  const ctx = card.getContext('2d');
  const navy = '#193576', yellow = '#ffca38', cream = '#fffbee';
  const display = '"Bricolage Grotesque", sans-serif';
  function label(text, x, y, size, color, font = display, weight = 800, max = 945) {
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, max);
  }
  function bar(x, y, width, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, 17, 9);
    ctx.fillStyle = color;
    ctx.fill();
  }

  // A hand-drawn ink blot with a different expression for each reaction.
  function sticker(mood) {
    ctx.save();
    ctx.translate(840, 265);
    ctx.rotate([-.14, .14, -.28][mood]);
    ctx.beginPath();
    for (let i = 0; i < 32; i++) {
      const theta = i * Math.PI / 16;
      const r = i % 2 ? 141 : 172;
      ctx.lineTo(Math.cos(theta) * r, Math.sin(theta) * r);
    }
    ctx.closePath();
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = cream;
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.fillStyle = [yellow, '#ff9977', '#99e2c5'][mood];
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#141210';
    ctx.lineWidth = 12;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(44 * side, -25, 12, 29, 0, 0, 2 * Math.PI);
      ctx.fill();
      if (mood === 1) {
        ctx.beginPath();
        ctx.moveTo(23 * side, -62);
        ctx.lineTo(71 * side, -80);
        ctx.stroke();
      }
    }
    ctx.beginPath();
    if (mood === 2) ctx.ellipse(0, 49, 25, 30, 0, 0, 2 * Math.PI);
    else {
      ctx.moveTo(-64, mood ? 64 : 25);
      ctx.quadraticCurveTo(0, mood ? 2 : 115, 64, mood ? 64 : 25);
    }
    ctx.stroke();
    ctx.restore();
  }

  let result, reaction = 0, revision = 0, exportFile;
  function draw() {
    const values = result?.values || [88, 79, 91];
    const score = result?.score ?? 88;
    const metrics = [result?.match && result.comparable ? 'Match' : 'Reading', 'Shapes', 'Alignment'];
    const weakest = values.indexOf(Math.min(...values.filter(Number.isFinite)));
    const character = characters[score >= 93 ? 3 : score >= 82 ? 4 : weakest];
    const line = character[reaction + 1];
    ctx.fillStyle = navy;
    ctx.fillRect(0, 0, 1080, 960);
    label('inkback.', 65, 93, 56, cream);
    label(result ? 'MY INK STYLE' : 'SAMPLE CARD', 338, 86, 30, yellow, '"DM Sans", sans-serif', 700);
    label(String(score), 57, 355, 269, cream);
    const offset = ctx.measureText(String(score)).width;
    label('/ 100', 68 + offset, 349, 60, yellow);
    label('Handwriting estimate', 70, 417, 44, cream, '"DM Sans", sans-serif', 500);
    sticker(reaction);
    ctx.fillStyle = '#ffffff4d';
    ctx.fillRect(66, 476, 948, 3);
    label(character[0], 65, 591, 86, cream);
    label(line, 69, 681, 56, yellow, 'Caveat, cursive', 600);
    values.forEach((value, i) => {
      const x = 70 + i * 326;
      label(metrics[i], x, 785, 36, cream, '"DM Sans", sans-serif', 600);
      label(value === null ? '—' : String(value), x + 212, 785, 36, yellow);
      bar(x, 815, 280, '#ffffff44');
      if (value !== null) bar(x, 815, 2.8 * value, yellow);
    });
    label('HANDWRITING CLUB     ✳     INKBACK', 70, 911, 30, cream, '"DM Sans", sans-serif', 700);
    card.setAttribute('aria-label', (result ? '' : 'Sample. ') + score + ' out of 100. ' + character[0] + '. ' + line + ' ' +
      metrics.map((key, i) => key + ' ' + (values[i] ?? 'unscored')).join(', '));
    if (!result) return;
    card.dataset.reaction = line;
    exportFile = null;
    $('share-score').hidden = true;
    const version = ++revision;
    card.toBlob(blob => {
      if (!blob || version !== revision) return;
      exportFile = new File([blob], 'inkback-score.png', { type: 'image/png' });
      $('share-score').hidden = !navigator.share || !navigator.canShare?.({ files: [exportFile] });
    });
  }

  const status = $('score-status');
  const drop = document.querySelector('.score-drop');
  const input = $('score-file');
  const reference = $('reference');
  let request = 0, page, focus, before, retrying = false;

  function showFocus(index) {
    focus = result.issues[index];
    const { token, issue, sample, how, test, word } = focus;
    for (const [i, button] of [...$('focus-choices').children].entries()) {
      button.setAttribute('aria-pressed', String(i === index));
    }
    $('observation').textContent = (word ? 'In “' + word + '” · ' : '') + issue;
    $('drill-sample').textContent = sample;
    $('drill-how').textContent = how;
    $('drill-check').textContent = test;
    const canvas = $('letter-detail');
    const line = (token || page.tokens[0]).line;
    $('crop-label').hidden = !token;
    const original = document.createElement('canvas');
    const { width, height } = line.source;
    original.width = width;
    original.height = height;
    original.getContext('2d').putImageData(line.source, 0, 0);
    const zoom = canvas.getContext('2d');
    const crop = Math.min(width, height * 3.55);
    const x = Math.max(0, Math.min(width - crop, (token?.x ?? width / 2) - crop / 2));
    const scale = canvas.height / height;
    const offset = (canvas.width - crop * scale) / 2;
    zoom.fillStyle = '#fff';
    zoom.fillRect(0, 0, canvas.width, canvas.height);
    zoom.drawImage(original, x, 0, crop, height, offset, 0, crop * scale, canvas.height);
    if (token) {
      zoom.fillStyle = '#ffbf0060';
      zoom.fillRect(offset + (token.left - x) * scale, 0, (token.right - token.left) * scale, canvas.height);
    }
    canvas.setAttribute('aria-label', token ? 'Enlarged ink around the presumed ' + token.char : 'Part of your first line');
  }

  function update() {
    if (!page) return;
    result = InkbackCoach.assess(page, reference.value);
    const { match, comparable, issues, score, values, target } = result;
    const checked = page.checks.length;
    const passed = page.checks.filter(c => c.pass).length;
    $('score-evidence').textContent = page.tokens.length + ' letters read · ' + (checked < 3
      ? 'Too few separate letters for a shape score.'
      : passed + ' of ' + checked + ' shape checks passed.');
    $('match-summary').textContent = !comparable
      ? 'Check that the text covers the entire photo. Using the automatic estimate for now.'
      : match ? match.score + '% letter match · ' + match.changes.length + ' differences'
      : 'Enter the original words for a letter-by-letter comparison.';
    const uncertain = new Set();
    if (match && comparable) {
      for (const change of match.changes) uncertain.add(page.tokens[change.index]);
    } else {
      for (const change of page.repeat.changes) uncertain.add(page.tokens[change.index]);
      for (const t of page.tokens) if (t.p < .62) uncertain.add(t);
    }
    const text = document.createDocumentFragment();
    for (const [i, line] of page.lines.entries()) {
      if (i) text.append('\n');
      for (const t of line.letters) {
        if (!uncertain.has(t)) text.append(t.char);
        else {
          const mark = document.createElement('mark');
          mark.textContent = t.char;
          text.append(mark);
        }
      }
    }
    $('transcript').replaceChildren(text);
    $('focus-choices').replaceChildren(...issues.map((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.title;
      button.addEventListener('click', () => showFocus(i));
      return button;
    }));
    showFocus(0);
    const rewrite = $('rewrite-status');
    rewrite.textContent = '';
    if (before) {
      const earlier = InkbackCoach.assess(before, reference.value);
      const shared = target && comparable && earlier.comparable;
      if (shared) {
        rewrite.textContent = 'Letter match · First try ' + earlier.values[0] + '% → Rewrite ' + values[0] + '%';
        if (earlier.values[1] !== null && values[1] !== null) {
          rewrite.textContent += ' · Shapes ' + earlier.values[1] + ' → ' + values[1];
        }
      } else if (!target && InkbackCoach.assess(before, page.actual).match.score >= 75) {
        rewrite.textContent = 'Reading estimate · First try ' + before.reading + ' → Rewrite ' + page.reading +
          '. Add the original text above to check both readings.';
      } else rewrite.textContent = 'Enter the original sentence above to compare both attempts against the same words.';
    }
    status.textContent = 'Handwriting estimate · ' + score + '/100' +
      (uncertain.size ? ' · Check the highlighted letters.' : '');
    draw();
  }

  $('use-sample').addEventListener('click', () => {
    $('reference-area').hidden = false;
    reference.value = $('suggested-line').textContent;
    update();
    if (!page) status.textContent = 'Sentence selected. Upload a photo of your copy.';
  });
  reference.addEventListener('input', update);
  $('drill-workbook').addEventListener('click', () => {
    const saved = (() => {
      try { return JSON.parse(localStorage.getItem('inkback.journey.v1'))?.hand; } catch { return null; }
    })();
    try {
      const font = saved === 'cursive' ? 'Dancing Script' : saved === 'semi' ? 'Caveat' : 'Patrick Hand';
      window.InkbackDrafts.send('workbook', { source: 'home', message: focus.sample, font });
    } catch {
      $('rewrite-status').textContent = 'Copy the practice line into Workbooks. Browser storage is unavailable.';
    }
  });
  $('to-journey').addEventListener('click', () => {
    try {
      sessionStorage.setItem('inkback:review', JSON.stringify(InkbackCoach.summary(page, reference.value)));
      location.assign('journey/?review=1');
    } catch {
      $('rewrite-status').textContent = 'Browser storage is unavailable. Use Photos in Journey to analyse this page.';
    }
  });
  $('compare-again').addEventListener('click', () => {
    retrying = true;
    input.click();
  });
  input.addEventListener('cancel', () => { retrying = false; });
  drop.addEventListener('click', event => { if (event.target !== input) retrying = false; });

  async function pick(file) {
    if (!file) return;
    const token = ++request;
    const comparison = retrying ? page : null;
    retrying = false;
    status.removeAttribute('data-error');
    status.textContent = 'Finding your writing…';
    $('rewrite-status').textContent = '';
    $('compare-again').disabled = true;
    if (comparison) $('rewrite-status').textContent = 'Reading your second attempt…';
    try {
      const lines = await InkbackPage.prepare(file);
      if (token !== request) return;
      status.textContent = 'Loading the English reader…';
      const { recognise } = await import('./recognition/reader.mjs');
      await recognise(lines, index => {
        if (token !== request) throw new Error('Cancelled');
        status.textContent = 'Reading line ' + index + ' of ' + lines.length + '…';
      });
      if (token !== request) return;
      const next = InkbackCoach.prepare(lines);
      before = comparison;
      page = { ...next, lines };
      reaction = Math.floor(Math.random() * 3);
      for (const id of ['reading', 'reference-area', 'score-result', 'letter-coach']) $(id).hidden = false;
      $('reader-size').hidden = true;
      $('score-label').textContent = 'New photo ↑';
      update();
      if (comparison) $('letter-coach').scrollIntoView({ block: 'start' });
      else if (matchMedia('(max-width: 760px)').matches) status.scrollIntoView({ block: 'start' });
    } catch (error) {
      if (token !== request) return;
      status.setAttribute('data-error', '');
      const message = /^(Too few|I couldn|Choose a|This photo|Use a larger)/.test(error.message)
        ? error.message : 'The reader couldn’t start. Check your connection and try a browser with WebAssembly support.';
      status.textContent = message + (page ? ' Your previous result is still shown.' : '');
      if (comparison) $('rewrite-status').textContent = status.textContent;
    } finally {
      if (token === request) $('compare-again').disabled = false;
    }
  }
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    pick(file);
  });
  drop.addEventListener('dragover', event => {
    event.preventDefault();
    drop.classList.add('dragging');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
  drop.addEventListener('drop', event => {
    event.preventDefault();
    drop.classList.remove('dragging');
    pick(event.dataTransfer.files[0]);
  });
  $('shuffle-score').addEventListener('click', () => {
    reaction = (reaction + 1 + Math.floor(Math.random() * 2)) % 3;
    draw();
    status.textContent = 'New reaction · ' + card.dataset.reaction;
  });
  $('save-score').addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = 'inkback-score.png';
    link.href = card.toDataURL('image/png');
    link.click();
  });
  $('share-score').addEventListener('click', async () => {
    if (!exportFile) return;
    try {
      await navigator.share({ title: 'My Inkback score', files: [exportFile] });
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Sharing is unavailable. Save the card as a PNG instead.';
    }
  });
  draw();
  Promise.allSettled([
    document.fonts.load('600 56px Caveat'),
    document.fonts.load('800 86px "Bricolage Grotesque"'),
    document.fonts.load('600 36px "DM Sans"')
  ]).then(draw);
})();
