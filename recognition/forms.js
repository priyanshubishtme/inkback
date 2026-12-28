// Work in line coordinates, keeping the inverse transform for photo annotations.
window.InkbackForms = (() => {
  const median = values => [...values].sort((a,b) => a - b)[Math.floor(values.length / 2)];

  // Upright stems concentrate ink in fewer columns. Search both slant directions
  // independently for each line, with a small preference for no correction.
  function straighten(line) {
    const { width, height } = line.source;
    const pad = Math.ceil(height * .35);
    const w = width + pad * 2;
    const pixels = [];
    line.ink.forEach((v, i) => { if (v) pixels.push(i); });
    const histogram = new Uint16Array(w);
    let slope = 0, best = 0;
    for (let step = -13; step <= 13; step++) {
      const lean = step / 20;
      histogram.fill(0);
      for (const i of pixels) {
        const shift = Math.round((Math.floor(i / width) - height / 2) * lean);
        histogram[pad + i % width + shift]++;
      }
      let score = 0;
      for (const n of histogram) score += n * n;
      score *= 1 - Math.abs(lean) * .12;
      if (score > best) { best = score; slope = lean; }
    }
    const ink = new Uint8Array(w * height);
    for (let y = 0; y < height; y++) {
      const shift = Math.round((y - height / 2) * slope);
      ink.set(line.ink.subarray(y * width, (y + 1) * width), y * w + pad + shift);
    }
    line.slope = slope;
    line.inset = pad;
    return { ink, w, h: height };
  }

  function locate(line) {
    const { ink, w, h } = straighten(line);
    const columns = new Uint16Array(w);
    const runs = new Uint16Array(w);
    for (let i = 0; i < ink.length; i++) {
      if (!ink[i]) continue;
      columns[i % w]++;
      if (i < w || !ink[i - w]) runs[i % w]++;
    }
    const thin = Math.max(2, Math.min(line.height * .16, median([...columns].filter(Boolean)) * .8));
    const cut = x => !columns[x] || (runs[x] === 1 && columns[x] <= thin);
    const edges = [0];
    for (let i = 1; i < line.letters.length; i++) {
      const a = line.letters[i - 1].x + line.inset;
      const b = line.letters[i].x + line.inset;
      const mid = (a + b) / 2;
      let best = Infinity, edge = Math.floor(mid);
      for (let x = Math.ceil(a + (b - a) * .10); x < b - (b - a) * .10; x++) {
        const cost = columns[x] + Math.abs(mid - x) * .5 + (cut(x) ? 0 : h * .22);
        if (cost < best) { edge = x; best = cost; }
      }
      edges.push(edge);
    }
    edges.push(w);
    line.letters.forEach((token, i) => {
      const left = edges[i], right = edges[i + 1];
      const joined = Boolean(columns[left] || columns[right]);
      const neighbours = [line.letters[i - 1]?.char, line.letters[i + 1]?.char].join('');
      Object.assign(token, { line, left, right, joined, neighbours });
      if (!/[a-z]/i.test(token.char)) return;
      let x0 = left, x1 = right - 1;
      while (x0 < x1 && !columns[x0]) x0++;
      while (x1 > x0 && !columns[x1]) x1--;
      let y0 = h, y1 = 0;
      const rows = new Uint16Array(h);
      for (let y = 0; y < h; y++) {
        for (let x = x0; x <= x1; x++) {
          if (ink[y * w + x]) {
            rows[y]++;
            y0 = Math.min(y0, y);
            y1 = y;
          }
        }
      }
      // Ignore a stray pixel or tip of a neighbouring crossbar at the cut.
      while (y0 < y1 && rows[y0] <= 1) y0++;
      while (y1 > y0 && rows[y1] <= 1) y1--;
      const width = x1 - x0 + 1, height = y1 - y0 + 1;
      if (height > 0) token.bounds = { x0, y0, width, height };
      if (!cut(left) || !cut(right) || token.p < (joined ? .78 : .55)) return;
      if (width < 3 || height < 8 || width > 1.65 * height || height < h * .21) return;
      if (joined) {
        // Require a second reading at this location before measuring shared ink.
        const agree = line.alternate.some(t => t.char === token.char && t.p > .55 &&
          Math.abs(t.x - token.x) < width * .6);
        if (!agree || width < line.height * .13 || width > line.height * 1.1) return;
      }
      const shape = { ...token.bounds, rows, joined };
      token.shape = shape;
      shape.loop = hasCounter(ink, w, shape);
    });
  }

  // Flood-fill the paper outside the glyph. Enclosed paper is a counter (as in o).
  function hasCounter(ink, stride, { x0, y0, width, height }) {
    const w = width + 2, h = height + 2;
    const grid = new Uint8Array(w * h);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixel = (y0 + y) * stride + x0 + x;
        grid[(y + 1) * w + x + 1] = ink[pixel];
      }
    }
    // Bridge hairline breaks from thresholding. Keep a paper border for flood fill.
    const gap = Math.min(4, Math.floor(Math.min(width, height) * .14));
    const original = grid.slice();
    for (let y = 1; y <= height; y++) {
      for (let x = 1; x <= width; x++) {
        const i = y * w + x;
        if (!original[i]) continue;
        for (const d of [1, w, w - 1, w + 1]) {
          for (let k = 2; k <= gap + 1; k++) {
            if (d !== 1 && y + k > height) break;
            if (d === w - 1 ? x <= k : d !== w && x + k > width) break;
            if (!original[i + k * d]) continue;
            for (let j = 1; j < k; j++) grid[i + j * d] = 1;
            break;
          }
        }
      }
    }
    const todo = [0];
    grid[0] = 1;
    while (todo.length) {
      const i = todo.pop();
      for (const j of [i - w, i + w, i - 1, i + 1]) {
        if (grid[j] === 0) {
          grid[j] = 1;
          todo.push(j);
        }
      }
    }
    return grid.filter(v => !v).length >= Math.max(4, width * height * .025);
  }

  function inspect(lines) {
    const checks = [];
    for (const line of lines) {
      locate(line);
      const measured = line.letters.filter(t => t.shape);
      const bodies = measured.filter(t => /[acemnorsuvwxz]/.test(t.char));
      const body = median(bodies.map(t => t.shape.height));
      for (const token of measured) {
        const { shape, char } = token;
        function check(pass, issue, drill) {
          checks.push({ pass, issue, drill, token });
        }
        // A cursive b or p may leave its bowl open by design.
        if (/[oOadq]/.test(char) || (!shape.joined && /[bp]/.test(char))) {
          check(shape.loop, 'No clear enclosed space was visible inside this letter.', 'bowl');
        }
        if (/[ij]/.test(char)) {
          const upper = shape.rows.slice(shape.y0 + 1, shape.y0 + Math.ceil(shape.height * .55));
          check(upper.includes(0), 'The reader couldn’t separate the dot from the stem.', 'dot');
        }
        if (bodies.length < 3 || !body) continue;
        const ratio = shape.height / body;
        // Adjacent tall strokes and capital crossbars can extend across the cut.
        const crowded = /[A-Zbdfhklt]/.test(token.neighbours);
        if (bodies.includes(token) && !(crowded && ratio > 1.38)) {
          check(ratio >= .68 && ratio <= 1.38, ratio < .68
            ? 'This letter looks shorter than nearby small letters.'
            : 'This letter looks taller than nearby small letters.', 'size');
        }
        if (/[bdhkl]/.test(char) && !(shape.joined && crowded)) {
          check(ratio >= 1.16, 'This tall letter barely rises above the smaller letters.', 'tall');
        }
        if (/[gpqy]/.test(char)) {
          const base = median(bodies.map(t => t.shape.y0 + t.shape.height));
          check(shape.y0 + shape.height > base + .14 * body, 'The tail ends close to the writing line.', 'tail');
        }
      }
    }
    return checks;
  }
  // Undo the local stem shear, line crop and camera tilt, in that order.
  function outline(token, drill) {
    const { line, bounds } = token;
    const { source, slope, inset, photo } = line;
    const { x0, y0, width, height } = bounds || {
      x0: token.left, y0: 0, width: token.right - token.left, height: source.height
    };
    const margin = Math.max(1, line.height * .045);
    const point = (x, y) => {
      const px = photo.left + x - inset - (y - source.height / 2) * slope;
      const py = photo.top + y + px * photo.tilt;
      return [px / photo.w, py / photo.h];
    };
    const l = x0 - margin, r = x0 + width + margin;
    const up = drill === 'dot' || drill === 'tall' ? height * .5 : 0;
    const down = drill === 'tail' ? height * .45 : 0;
    const t = Math.max(0, y0 - margin - up);
    const b = Math.min(source.height, y0 + height + margin + down);
    return [point(l, t), point(r, t), point(r, b), point(l, b)];
  }
  return { inspect, outline };
})();
