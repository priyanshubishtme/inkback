// Progress is keyed by lesson number so a later upload never changes an earlier lesson.
window.InkbackPersonal = (() => {
  const coach = window.InkbackCoach;
  const $ = id => document.getElementById(id);
  const examples = {
    bowl: 'A good book by the door.',
    opening: 'Ice cream comes in a cone.',
    dot: 'Jill and I join in June.',
    arch: 'Nine runners meet tomorrow.',
    tall: 'The little bell behind the hall.',
    tail: 'A young puppy plays quietly.',
    size: 'One more moon over the sea.',
    cross: 'The first train left at five.',
    slant: 'We have a view of the waves.',
    line: 'Keep each word on the line.',
    recall: 'Remember the way back home.'
  };
  const words = {
    a: 'rain', b: 'bubble', c: 'cocoa', d: 'door', e: 'even', f: 'fifth', g: 'going',
    h: 'high', i: 'little', j: 'join', k: 'kite', l: 'lily', m: 'minimum', n: 'nine',
    o: 'moon', p: 'puppy', q: 'quiet', r: 'river', s: 'sunset', t: 'tent', u: 'usual',
    v: 'view', w: 'wave', x: 'extra', y: 'yesterday', z: 'zigzag'
  };
  const sentences = {
    a: 'A calm day at the lake.', b: 'A blue boat bobbed by.', c: 'Coco cut a circle.',
    d: 'Dad closed the red door.', e: 'We need three green pens.', f: 'Five soft feathers fell.',
    g: 'A green frog began to sing.', h: 'The high hill hid the house.',
    i: 'Six little fish swim in a line.', j: 'I enjoy a jar of jam.', k: 'Pack a book in the basket.',
    l: 'Tall lilies line the lake.', m: 'Mum made more jam.', n: 'Nine new pens in a tin.',
    o: 'Two boats on a cool pool.', p: 'A puppy plays on the path.', q: 'A quick, quiet question.',
    r: 'Rain runs over the road.', s: 'Six stars shine at sunset.', t: 'Two tents stood together.',
    u: 'Run under the summer sun.', v: 'Five leaves move slowly.', w: 'We walk in warm weather.',
    x: 'Six extra boxes arrived.', y: 'You can try every day.', z: 'A lazy lizard zigzags.'
  };
  const features = {
    bowl: 'closed loops', dot: 'separate dots', size: 'consistent height',
    tall: 'tall stems', tail: 'tails below the line'
  };
  const reasons = {
    shape: 'A shape check flagged this letter.',
    reading: 'The reader was unsure here. Check the letter against your page.',
    line: 'The writing moved above and below the line.',
    review: 'The reader found no clear weak point. Try the same skill from memory.'
  };

  function clean(records) {
    const safe = {};
    for (const [key, value] of Object.entries(records || {})) {
      if (!/^([1-9]|[12]\d|30)$/.test(key)) continue;
      const record = coach.validate(value);
      if (!record) continue;
      record.fromCard = value.fromCard === true;
      if (value.source === 'scan') record.source = 'scan';
      record.date = /^\d{4}-\d\d-\d\d$/.test(value.date) ? value.date : '';
      record.match = Number.isInteger(value.match) && value.match >= 0 && value.match <= 100 ? value.match : null;
      safe[key] = record;
    }
    return safe;
  }

  function incoming() {
    if (!new URL(location.href).searchParams.has('review')) return null;
    try {
      const raw = JSON.parse(sessionStorage.getItem('inkback:review'));
      const value = coach.validate(raw);
      if (value && raw.source === 'scan') value.source = 'scan';
      sessionStorage.removeItem('inkback:review');
      history.replaceState(null, '', location.pathname + location.hash);
      return value;
    } catch { return null; }
  }

  async function analyse(blob, benchmark, progress) {
    const lines = await InkbackPage.prepare(blob);
    const { recognise } = await import('../recognition/reader.mjs');
    await recognise(lines, progress);
    const page = coach.prepare(lines);
    const comparison = coach.assess(page, benchmark);
    // Only score the fixed course sentence when enough of it was recognised.
    const matched = comparison.match.score >= 70;
    const record = coach.summary(page, matched ? benchmark : '');
    record.match = matched ? comparison.match.score : null;
    const marks = InkbackHighlights.collect(page, matched ? comparison : coach.assess(page, ''));
    return { record, transcript: page.text, marks };
  }

  function describe(step) {
    const drill = coach.practice(step.drill, step.letter);
    return drill.title + (step.letter ? ' · ' + step.letter : '');
  }

  function focus(state, day) {
    const days = Object.keys(state.reviews).map(Number).filter(n => n <= day).sort((a,b) => b - a);
    if (!days.length) return null;
    const source = days[0];
    // Only current issues can be assigned. Give recurring issues the first turn.
    const ranked = state.reviews[source].steps.map(step => {
      const repeats = days.slice(1, 4).filter(d => state.reviews[d].steps.some(s => s.drill === step.drill)).length;
      return { ...step, repeats };
    }).sort((a,b) => Number(!!b.chosen) - Number(!!a.chosen) || b.repeats - a.repeats);
    const age = day - source;
    const step = ranked[age % ranked.length];
    const exercise = coach.practice(step.drill, step.letter);
    // Keep building the skill across samples, including when a writer uploads daily.
    const previous = days.slice(1).filter(d => state.reviews[d].steps.some(s =>
      s.drill === step.drill && s.letter === step.letter)).length;
    const stage = (Math.floor(age / ranked.length) + (step.chosen ? 0 : previous)) % 3;
    const { letter, drill } = step;
    const word = words[letter];
    const lead = word ? letter + ' ' + letter + '   ' + word : '';
    const example = sentences[letter] || examples[drill];
    const model = stage === 0
      ? (word && !exercise.sample.includes(word) ? lead + '   ' : '') + exercise.sample
      : stage === 1 ? example : (word ? word + '   ' : '') + examples[drill];
    const action = [
      'Trace the model twice, then write it once without a guide.',
      'Carry the same movement into a sentence. Circle the clearest example.',
      'Read the model, cover it and write it from memory.'
    ][stage];
    return { ...exercise, ...step, stage, source, model, action, title: describe(step) };
  }

  function renderFocus(state, day, current) {
    $('personal-focus').hidden = !current;
    $('photo-link').textContent = 'Day ' + day + ' · Photos & analysis →';
    $('copy-workbook').textContent = current ? 'Make my workbook ↗' : 'Make a tracing sheet ↗';
    if (!current) return;
    const box = $('personal-focus');
    const title = $('copy-title');
    if (day === 1 || day === 30) $('copy-example').after(box);
    else title.before(box);
    $('personal-source').textContent = 'From Day ' + current.source + (current.repeats ? ' · Recurring focus' : '') +
      (day === 1 || day === 30 ? ' · After your baseline copy' : ' · Warm-up');
    $('personal-title').textContent = current.title;
    $('personal-source').textContent += ' · ' + ['Trace', 'Apply', 'Recall'][current.stage];
    const counts = state.reviews[current.source].shapes?.[current.drill + ':' + current.letter];
    const evidence = counts && current.reason === 'shape';
    $('personal-why').textContent = evidence
      ? 'Check the ' + features[current.drill] + ' on “' + current.letter + '”. The reader flagged ' +
        (counts[1] - counts[0]) + ' of ' + counts[1] + (counts[1] === 1 ? ' example.' : ' examples.')
      : reasons[current.reason];
    $('personal-model').textContent = current.model;
    $('personal-model').style.fontFamily = InkbackPlan.hands[state.hand][1];
    $('personal-how').textContent = current.how + ' ' + current.action;
    $('personal-check').textContent = current.test + (state.goal === 'faster'
      ? ' Repeat at your timed pace and count only clear words.' : '');
  }

  function daysWithScores(state) {
    return Object.keys(state.reviews).map(Number).sort((a,b) => a - b);
  }
  const metrics = ['Reading', 'Letter shapes', 'Alignment'];
  const display = value => value == null ? '—' : String(value);
  // Compare like with like. An unmeasured letter is never counted as a pass.
  function shapeHistory(state, day) {
    const list = $('shape-history');
    list.replaceChildren();
    const prior = daysWithScores(state).filter(n => n < day);
    const shapes = state.reviews[day]?.shapes || {};
    for (const [key, [passes, total]] of Object.entries(shapes)) {
      const earlier = prior.find(n => state.reviews[n].shapes?.[key]);
      const counts = state.reviews[earlier]?.shapes?.[key];
      if (passes === total && (!counts || counts[0] === counts[1])) continue;
      const [drill, letter] = key.split(':');
      const row = document.createElement('li');
      const baseline = counts ? 'Day ' + earlier + ' · ' + counts.join('/') + ' → ' : '';
      row.textContent = '“' + letter + '” · ' + features[drill] + ' · ' + baseline +
        'Day ' + day + ' · ' + passes + '/' + total;
      list.append(row);
    }
    $('shape-evidence').hidden = !list.children.length;
  }

  function renderHistory(state, selected) {
    const days = daysWithScores(state);
    const records = state.reviews;
    $('review-summary').textContent = days.length + ' of 30 days analysed';
    $('review-data').hidden = !days.length;
    $('review-empty').hidden = Boolean(days.length);
    if (!days.length) {
      $('review-range').textContent = '';
      $('review-days').replaceChildren();
      return;
    }
    const first = days[0], latest = days.at(-1);
    $('review-range').textContent = days.length === 1 ? 'Starting point · Day ' + first :
      'Day ' + first + ' → Day ' + latest;
    const cells = metrics.map((name, i) => {
      const cell = document.createElement('div');
      const a = records[first].values[i], b = records[latest].values[i];
      const delta = b - a;
      cell.innerHTML = '<span></span><strong></strong><small></small>';
      cell.children[0].textContent = name;
      cell.children[1].textContent = first === latest ? display(a) : display(a) + ' → ' + display(b);
      cell.children[2].textContent = a == null || b == null ? 'Too few clear shapes'
        : first === latest ? 'Out of 100' : delta ? (delta > 0 ? '+' : '') + delta + (Math.abs(delta) === 1 ? ' point' : ' points') : 'No change';
      return cell;
    });
    $('review-metrics').replaceChildren(...cells);
    const matches = days.filter(d => records[d].match != null);
    $('benchmark-history').textContent = matches.length
      ? 'Same sentence · ' + matches.map(d => 'Day ' + d + '  ' + records[d].match + '% match').join('  /  ')
      : 'Copy the course sentence in Photos to compare the same words over time.';
    const list = $('review-days');
    list.replaceChildren();
    for (let day = 1; day <= 30; day++) {
      const record = records[day];
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = day;
      button.dataset.reviewDay = day;
      button.setAttribute('aria-label', 'Day ' + day + (record ? ', reading ' + record.values[0] + ' out of 100' : ', no analysis'));
      if (record) button.className = 'measured';
      list.append(button);
    }
    showDay(state, selected && records[selected] ? selected : latest);
  }

  function showDay(state, day) {
    const record = state.reviews[day];
    for (const button of $('review-days').children) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.reviewDay) === day));
    }
    $('review-selected').textContent = 'Day ' + day + (record?.date ? ' · ' + record.date : '');
    $('review-detail').textContent = record
      ? metrics.map((name,i) => name + ' ' + display(record.values[i])).join('  ·  ') + '  ·  ' + record.steps.map(describe).join(', ')
      : 'No sample for this day yet.';
    shapeHistory(state, day);
    $('review-open').dataset.day = day;
    $('review-open').textContent = 'Open Day ' + day + ' in Photos →';
  }

  return { clean, incoming, analyse, describe, focus, renderFocus, renderHistory, showDay };
})();
