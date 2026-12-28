// A CTC peak is an approximate character position. Find the nearby ink valleys
// and only measure individual forms where there is a clear boundary.
window.InkbackForms = (() => {
  const median = values => [...values].sort((a,b) => a - b)[Math.floor(values.length / 2)];

  function locate(line) {
    const { width: w, height: h } = line.source;
    const columns = new Uint16Array(w);
    line.ink.forEach((v, i) => { columns[i % w] += v; });
    const edges = [0];
    for (let i = 1; i < line.letters.length; i++) {
      const a = line.letters[i - 1].x;
      const b = line.letters[i].x;
      const mid = (a + b) / 2;
      let best = Infinity, edge = Math.floor(mid);
      for (let x = Math.ceil(a + (b - a) * .12); x < b - (b - a) * .12; x++) {
        const cost = columns[x] + Math.abs(mid - x) * .14;
        if (cost < best) { edge = x; best = cost; }
      }
      edges.push(edge);
    }
    edges.push(w);
    line.letters.forEach((token, i) => {
      const left = edges[i], right = edges[i + 1];
      Object.assign(token, { line, left, right });
      if (!/[a-z]/i.test(token.char) || token.p < .55) return;
      if (columns[left] > 0 || (right < w && columns[right] > 0)) return;
      let x0 = left, x1 = right - 1;
      while (x0 < x1 && !columns[x0]) x0++;
      while (x1 > x0 && !columns[x1]) x1--;
      let y0 = h, y1 = 0;
      const rows = new Uint16Array(h);
      for (let y = 0; y < h; y++) {
        for (let x = x0; x <= x1; x++) {
          if (line.ink[y * w + x]) {
            rows[y]++;
            y0 = Math.min(y0, y);
            y1 = y;
          }
        }
      }
      const width = x1 - x0 + 1, height = y1 - y0 + 1;
      if (width < 3 || height < 8 || width > 1.65 * height || height < h * .21) return;
      const shape = { x0, y0, width, height, rows };
      token.shape = shape;
      shape.loop = hasCounter(line, shape);
    });
  }

  // Flood-fill the paper outside the glyph. Enclosed paper is a counter (as in o).
  function hasCounter(line, { x0, y0, width, height }) {
    const w = width + 2, h = height + 2;
    const grid = new Uint8Array(w * h);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        grid[(y + 1) * w + x + 1] = line.ink[(y0 + y) * line.source.width + x0 + x];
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
      const isolated = line.letters.filter(t => t.shape);
      const bodies = isolated.filter(t => /[acemnorsuvwxz]/.test(t.char));
      const body = median(bodies.map(t => t.shape.height));
      for (const token of isolated) {
        const { shape, char } = token;
        function check(pass, issue, drill) {
          checks.push({ pass, issue, drill, token });
        }
        if (/[oOabdqp]/.test(char)) {
          check(shape.loop, 'No clear enclosed space was visible inside this letter.', 'bowl');
        }
        if (/[ij]/.test(char)) {
          const upper = shape.rows.slice(shape.y0 + 1, shape.y0 + Math.ceil(shape.height * .55));
          check(upper.includes(0), 'The reader couldn’t separate the dot from the stem.', 'dot');
        }
        if (bodies.length < 3 || !body) continue;
        const ratio = shape.height / body;
        if (bodies.includes(token)) {
          check(ratio >= .68 && ratio <= 1.38, 'This small letter differs in height from nearby small letters.', 'size');
        }
        if (/[bdhkl]/.test(char)) {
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
  return { inspect };
})();
