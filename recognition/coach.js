window.InkbackCoach = (() => {
  const drills = {
    bowl: ['Close the bowl', 'o a d   cocoa   road', 'Draw a small oval. Return to the starting point before adding a stem. Keep the white centre open.', 'Hide the model. Can you tell the closed o from an open c?'],
    opening: ['Keep the opening clear', 'c e o   ice   coffee', 'Write a small c. Add a light cross stroke for e. Leave a gap on the right of both, then close o completely.', 'Cover the words around each letter. Can you pick out c, e and o?'],
    dot: ['Place the dots', 'i j l   join   little', 'Write each word, then dot i and j directly over their stems. Leave a sliver of white below each dot.', 'Count dots and stems. Each i or j should have one visible dot.'],
    arch: ['Separate the arches', 'n m rn   minimum   morning', 'Write n with one arch and m with two. Pause after r before starting n. Leave a window under every arch.', 'Read rn next to m. Can you still tell the pair from the single letter?'],
    tall: ['Give tall stems room', 'l h b   bell   behind', 'Draw three guides. Take l, h and b to the top guide, then return the small letters to half height.', 'Cover the model. Do the tall strokes stand above the short ones?'],
    tail: ['Drop the tails', 'g q y   play   going', 'Write the body of each letter on a ruled line. Let the tail fall below it. Turn g back toward the left and give q a distinct exit.', 'Check that each tail clears the next row. Read g and q in isolation.'],
    size: ['Match small letters', 'o n a   one   moon', 'Write a small o between two pencil guides. Copy its height for n and a. Repeat once without guides.', 'Compare the first and last small letters with the original o.'],
    cross: ['Make the cross visible', 't f l   lift   after', 'Write the stems first. Cross t below its tip and make the turn at the top of f visible.', 'Cover the rest of the word. Can you spot t, f and l?'],
    slant: ['Keep strokes distinct', 'u v w   wave   view', 'Round the bottom of u. Make one clear turn for v and two for w. Slow down at each turn.', 'Read each letter on its own before joining it to the next one.'],
    line: ['Steady the baseline', 'We rode home in the rain.', 'Slip a ruled sheet below your paper. Rest the bodies of the letters on one guide, then remove it for a second copy.', 'Lay a ruler under your sentence. Which letters drift away?'],
    recall: ['Write from memory', 'A clear line at a steady pace.', 'Copy a word slowly. Cover it, write it from memory and compare the two versions. Repeat at your everyday speed.', 'Wait a minute and read your second copy without the model.']
  };
  const letters = {
    b: ['b d   bell   boat', 'Start b at the top of its stem. Come down to the line, retrace halfway up and round out to the right. Close the curve against the stem.', 'Compare b and d. Is the stem on the left for b and on the right for d?'],
    a: ['a o   rain   away', 'Draw a small oval, close it at the top right, then come down the right side to the baseline.', 'Can you distinguish a from an open u?'],
    d: ['d a   dad   door', 'Make a small oval first. Take the right side up to a tall stem and come back down to the baseline.', 'Compare the stems on d and a. Does d rise above the oval?'],
    j: ['j i   joy   join', 'Start at the height of i. Drop below the baseline and turn left. Add a dot above the stem.', 'Can you see the dot and tail without reading the rest of the word?'],
    p: ['p q   pen   paper', 'Start at the small letter guide. Drop below the line, retrace upward and close the bowl on the right.', 'Check that the stem falls below the line and the bowl sits on it.'],
    y: ['y u   you   play', 'Write a small u, then take the right stroke below the line and curve back left.', 'Can you tell y from u without the surrounding letters?']
  };
  const family = c => /[ce]/i.test(c) ? 'opening' : /[gqypj]/i.test(c) ? 'tail'
    : /[aodb]/i.test(c) ? 'bowl' : /[mnr]/i.test(c) ? 'arch' : /i/i.test(c) ? 'dot'
    : /[tf]/i.test(c) ? 'cross' : /[lhk]/i.test(c) ? 'tall' : /[uvw]/i.test(c) ? 'slant' : 'recall';
  const letter = c => /[a-z]/i.test(c);
  const normalize = text => text.toLowerCase().replace(/[^a-z]/g, '');

  // Align without shifting every later letter when a single character is missed.
  function align(actual, expected) {
    const n = actual.length, m = expected.length;
    const grid = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let j = 0; j <= m; j++) grid[0][j] = j;
    for (let i = 1; i <= n; i++) {
      grid[i][0] = i;
      for (let j = 1; j <= m; j++) {
        grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1,
          grid[i - 1][j - 1] + Number(actual[i - 1] !== expected[j - 1]));
      }
    }
    const changes = [];
    let i = n, j = m;
    while (i || j) {
      if (i && j && actual[i - 1] === expected[j - 1]) { i--; j--; continue; }
      if (i && j && grid[i][j] === grid[i - 1][j - 1] + 1) {
        changes.push({ index: --i, wanted: expected[--j], seen: actual[i] });
      } else if (j && grid[i][j] === grid[i][j - 1] + 1) {
        changes.push({ index: Math.max(0, i - 1), wanted: expected[--j] });
      } else changes.push({ index: --i, seen: actual[i] });
    }
    return { changes: changes.reverse(), score: Math.round(100 * (1 - grid[n][m] / Math.max(n, m))) };
  }

  function prepare(lines) {
    const checks = InkbackForms.inspect(lines);
    const text = lines.map(l => l.letters.map(t => t.char).join('').trim()).join('\n');
    const tokens = lines.flatMap(l => l.letters.filter(t => letter(t.char)));
    const actual = tokens.map(t => t.char.toLowerCase()).join('');
    if (tokens.length < 6 || tokens.length > 650 || tokens.length < text.trim().length * .48 ||
        tokens.filter(t => t.p > .60).length < tokens.length / 2) {
      throw new Error('Too few letters were clear. Try a closer photo of one English sentence on plain paper.');
    }
    const other = normalize(lines.flatMap(l => l.alternate.map(t => t.char)).join(''));
    const repeat = align(actual, other);
    const confidence = tokens.reduce((s,t) => s + t.p, 0) / tokens.length;
    const reading = Math.round(repeat.score * .5 + confidence * 50);
    const shape = checks.length >= 3 ? Math.round(100 * checks.filter(c => c.pass).length / checks.length) : null;
    const steady = Math.round(100 / (1 + (lines.reduce((sum, l) => sum + l.wobble, 0) / lines.length / .26) ** 1.6));
    return { text, tokens, actual, repeat, reading, checks, shape, steady };
  }

  function practice(drill, wanted) {
    const [title, ...standard] = drills[drill];
    const [sample, how, test] = (drill !== 'size' && letters[wanted]) || standard;
    return { title, sample, how, test };
  }

  function assess(page, reference) {
    const { tokens, checks, actual, reading, shape, steady } = page;
    const target = normalize(reference);
    const match = target ? align(actual, target) : null;
    const comparable = !match || (target.length >= 6 && match.score >= 40);
    const issues = [];
    function add(token, issue, drill, wanted = token?.char) {
      if (issues.length >= 3 || issues.some(i => i.drill === drill)) return;
      const at = token?.line.letters.indexOf(token);
      let word = '';
      if (token) {
        let start = at, end = at + 1;
        const group = token.line.letters;
        while (start > 0 && letter(group[start - 1].char)) start--;
        while (end < group.length && letter(group[end].char)) end++;
        word = group.slice(start, end).map(t => t.char).join('');
      }
      issues.push({ token, word, issue, drill, wanted, ...practice(drill, wanted) });
    }
    if (match && comparable) {
      for (const { index, wanted, seen } of match.changes) {
        const message = wanted && seen ? 'Expected “' + wanted + '”. The reader saw “' + seen + '”.'
          : wanted ? 'The reader may have missed “' + wanted + '” near here.' : 'The reader picked up an extra “' + seen + '”.';
        add(tokens[index], message, family(wanted || seen), wanted || seen);
      }
    }
    for (const check of checks.filter(c => !c.pass)) add(check.token, check.issue, check.drill);
    if (!match || !comparable) {
      for (const change of page.repeat.changes) {
        const token = tokens[change.index];
        add(token, 'The two readings differed around this letter. Compare the ink with the transcript.', family(token.char));
      }
      for (const t of tokens.filter(t => t.p < .62).sort((a,b) => a.p - b.p)) {
        add(t, 'The reader was unsure about this letter. Check it against your original.', family(t.char));
      }
    }
    if (steady < 78) add(null, 'The middle of the writing moves up and down across a line.', 'line');
    if (!issues.length) add(null, 'No clear issue stood out. Try a recall round with the same words.', 'recall');
    const values = [match && comparable ? match.score : reading, shape, steady];
    const score = Math.round((values[0] * 5 + (shape ?? 0) * 4 + steady) / (shape === null ? 6 : 10));
    return { values, score, issues, comparable, match, target };
  }
  // Store measurements and drill IDs only. Photos and transcripts are separate.
  function summary(page, reference = '') {
    const automatic = assess(page, '');
    const reviewed = reference ? assess(page, reference) : automatic;
    const steps = reviewed.issues.map(({ drill, wanted, token, issue }) => ({
      drill, letter: wanted?.toLowerCase() || '',
      reason: drill === 'line' ? 'line' : drill === 'recall' && !token ? 'review'
        : page.checks.some(c => !c.pass && c.token === token && c.issue === issue) ? 'shape' : 'reading'
    }));
    const shapes = {};
    for (const { drill, token, pass } of page.checks) {
      const key = drill + ':' + token.char.toLowerCase();
      const counts = shapes[key] ??= [0, 0];
      counts[0] += Number(pass);
      counts[1]++;
    }
    return { values: automatic.values, steps, checked: page.checks.length, shapes };
  }

  function validate(record) {
    const valid = n => Number.isInteger(n) && n >= 0 && n <= 100;
    const { values, checked, steps } = record || {};
    if (!Array.isArray(values) || values.length !== 3 ||
        !valid(values[0]) || !(values[1] === null || valid(values[1])) || !valid(values[2]) ||
        !Number.isInteger(checked) || checked < 0 || checked > 2000 ||
        !Array.isArray(steps) || !steps.length || steps.length > 3) return null;
    const safe = [];
    for (const item of steps) {
      if (!item || typeof item.drill !== 'string' || !Object.hasOwn(drills, item.drill) ||
          typeof item.letter !== 'string' || !/^[a-z]?$/.test(item.letter) ||
          !['line','shape','reading','review'].includes(item.reason)) return null;
      safe.push({ drill: item.drill, letter: item.letter, reason: item.reason });
    }
    const shapes = {};
    let total = 0;
    for (const [key, pair] of Object.entries(record.shapes || {})) {
      if (!/^(bowl|dot|size|tail|tall):[a-z]$/.test(key) || !Array.isArray(pair) || pair.length !== 2 ||
          !pair.every(Number.isInteger) || pair[0] < 0 || pair[0] > pair[1] || pair[1] < 1) continue;
      total += pair[1];
      if (total > checked) return null;
      shapes[key] = pair;
    }
    return { values, checked, steps: safe, shapes };
  }
  return { prepare, assess, practice, summary, validate };
})();
