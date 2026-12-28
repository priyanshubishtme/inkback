// Photo coordinates are fractions of the original image. Keep them independent
// of the rendered size so the same marks also work in the magnified crop.
window.InkbackHighlights = (() => {
  function collect(page, review) {
    const lines = [...new Set(page.tokens.map(t => t.line))];
    return review.spots.map(item => {
      const { token, ...detail } = item;
      const pos = token.line.letters.indexOf(token);
      const prior = token.line.letters[pos - 1]?.char;
      const next = token.line.letters[pos + 1]?.char;
      if (token.joined && item.wanted) {
        const pair = next && /^[a-z]$/i.test(next) ? item.wanted + next
          : prior && /^[a-z]$/i.test(prior) ? prior + item.wanted : '';
        if (pair) {
          detail.sample = pair + '   ' + detail.sample;
          detail.how += ' Write “' + pair + '” once apart and once joined. Keep both letter shapes visible.';
        }
      }
      return {
        ...detail, joined: token.joined, row: lines.indexOf(token.line) + 1,
        outline: InkbackForms.outline(token, item.kind === 'shape' ? item.drill : null)
      };
    });
  }

  function describe(item) {
    return (item.kind === 'shape' ? 'Shape check' : 'Check the reading') + ' · Line ' + item.row + (item.word ? ' · “' + item.word + '”' : '') +
      (item.joined ? ' · Joined strokes' : '') + '. ' + item.issue;
  }

  function magnify(canvas, image, item) {
    const ctx = canvas.getContext('2d');
    const w = image.naturalWidth, h = image.naturalHeight;
    const points = item.outline.map(([x, y]) => [x * w, y * h]);
    const center = axis => points.reduce((sum, p) => sum + p[axis], 0) / 4;
    const height = Math.max(points[3][1] - points[0][1], points[1][0] - points[0][0], 2);
    const scale = canvas.height / (height * 1.9);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2 - center(0) * scale, canvas.height / 2 - center(1) * scale);
    ctx.scale(scale, scale);
    ctx.drawImage(image, 0, 0);
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.lineWidth = 3 / scale;
    ctx.strokeStyle = item.kind === 'shape' ? '#b43b11' : '#1c4795';
    ctx.fillStyle = '#ffca3245';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    canvas.setAttribute('aria-label', 'Enlarged area for “' + item.wanted + '” on line ' + item.row);
  }

  // The image and SVG use the same contain fit. Navigation also works for
  // overlapping marks, very small touch targets and keyboard-only readers.
  function viewer(image, bar, canvas, onSelect) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    image.after(svg);
    bar.classList.add('ink-controls');
    bar.innerHTML = `
      <div class="ink-nav">
        <button type="button" aria-label="Previous letter">←</button>
        <strong aria-live="polite"></strong>
        <button type="button" aria-label="Next letter">→</button>
        <button type="button" class="ink-toggle">Hide marks</button>
      </div>
      <p class="ink-key"><span>Shape check</span><span>Uncertain reading</span></p>
      <p class="ink-hint"></p>`;
    const [prev, next, toggle] = bar.querySelectorAll('button');
    const label = bar.querySelector('strong');
    const hint = bar.querySelector('.ink-hint');
    let marks = [], current = -1, visible = true;

    function display() {
      svg.style.display = visible && marks.length ? 'block' : 'none';
      toggle.textContent = visible ? 'Hide marks' : 'Show marks';
      toggle.setAttribute('aria-pressed', String(visible));
    }

    function draw() {
      if (!image.naturalWidth || !image.naturalHeight || !marks.length) return;
      svg.setAttribute('viewBox', '0 0 ' + image.naturalWidth + ' ' + image.naturalHeight);
      const polygons = marks.map((item, i) => {
        const polygon = document.createElementNS(ns, 'polygon');
        polygon.setAttribute('points', item.outline.map(([x,y]) =>
          x * image.naturalWidth + ',' + y * image.naturalHeight).join(' '));
        polygon.setAttribute('class', item.kind + (current === i ? ' active' : ''));
        polygon.addEventListener('click', () => select(i));
        return polygon;
      });
      svg.replaceChildren(...polygons);
      if (marks[current]) {
        svg.append(polygons[current]);
        magnify(canvas, image, marks[current]);
      }
    }

    function select(index) {
      current = index;
      const item = marks[index];
      canvas.hidden = !item;
      visible = true;
      display();
      draw();
      if (item) {
        label.textContent = '“' + item.wanted + '” · ' + (index + 1) + ' of ' + marks.length;
        onSelect(item, index);
      } else if (marks.length) label.textContent = marks.length + ' to review';
    }

    function set(items, initial = 0) {
      marks = items;
      svg.replaceChildren();
      prev.hidden = next.hidden = items.length < 2;
      toggle.hidden = !items.length;
      bar.querySelector('.ink-nav').hidden = !items.length;
      bar.querySelector('.ink-key').hidden = !items.length;
      hint.textContent = items.length
        ? 'Tap a mark to inspect it. Positions are approximate, especially where letters join.'
        : 'No individual letters stood out. The reader skips shapes it can’t separate reliably.';
      select(items.length ? initial : -1);
    }

    image.addEventListener('load', draw);
    prev.onclick = () => select(current <= 0 ? marks.length - 1 : current - 1);
    next.onclick = () => select((current + 1) % marks.length);
    toggle.onclick = () => { visible = !visible; display(); };
    return { set, select };
  }

  return { collect, describe, viewer };
})();
