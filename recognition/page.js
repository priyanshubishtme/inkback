// Normalise a photographed page and isolate individual writing lines.
window.InkbackPage = (() => {
  const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
  const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const deviation = values => {
    const center = mean(values);
    return Math.sqrt(mean(values.map(value => (value - center) ** 2)));
  };
  const retry = 'I couldn’t separate the lines. Crop to 1–8 full lines of writing, with clear space between them, and try again.';

  // Compare each pixel to the paper around it to handle mild shadows.
  function findInk(pixels, w, h) {
    const gray = new Uint8Array(w * h);
    const stride = w + 1;
    const sum = new Uint32Array(stride * (h + 1));
    for (let y = 0; y < h; y++) {
      let total = 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        gray[i] = (pixels[i * 4] * 3 + pixels[i * 4 + 1] * 6 + pixels[i * 4 + 2]) / 10;
        total += gray[i];
        sum[(y + 1) * stride + x + 1] = total + sum[y * stride + x + 1];
      }
    }
    const xs = [], ys = [];
    const radius = Math.max(8, Math.round(w / 42));
    for (let y = 2; y < h - 2; y++) {
      const top = Math.max(0, y - radius), bottom = Math.min(h, y + radius);
      for (let x = 2; x < w - 2; x++) {
        const left = Math.max(0, x - radius), right = Math.min(w, x + radius);
        const area = sum[bottom * stride + right] - sum[top * stride + right]
          - sum[bottom * stride + left] + sum[top * stride + left];
        const paper = area / ((right - left) * (bottom - top));
        if (paper > 90 && gray[y * w + x] < paper - Math.max(30, paper * .20)) {
          xs.push(x);
          ys.push(y);
        }
      }
    }
    const ratio = xs.length / (w * h);
    if (ratio < .002 || ratio > .24) throw new Error(retry);
    return { xs, ys };
  }

  // Find the small camera tilt that gives the clearest horizontal bands.
  function segment(pixels, w, h) {
    const { xs, ys } = findInk(pixels, w, h);
    const pad = Math.ceil(w * .14);
    let rows, tilt, best = -1;
    for (let step = -24; step <= 24; step++) {
      const slope = step / 200;
      const histogram = new Uint16Array(h + 2 * pad);
      for (let i = 0; i < xs.length; i++) histogram[pad + ys[i] - Math.round(xs[i] * slope)]++;
      let contrast = 0;
      for (const n of histogram) contrast += Math.min(n, w * .45) ** 2;
      if (contrast > best) {
        best = contrast;
        rows = histogram;
        tilt = slope;
      }
    }
    const bands = [];
    const threshold = Math.max(5, Math.min(w * .04, mean(rows) * .46));
    for (let y = 0; y < rows.length; y++) {
      if (rows[y] < threshold || rows[y] > w * .62) continue;
      const last = bands.at(-1);
      if (!last || y - last.end > Math.max(2, Math.round(w / 280))) {
        bands.push({ start: y, end: y });
      } else last.end = y;
    }
    const lines = [];
    const widthCap = w * .62;
    // Put each row in the same coordinates as the recogniser, retaining the original grey levels.
    const upright = document.createElement('canvas');
    upright.width = w;
    upright.height = rows.length;
    const uprightCtx = upright.getContext('2d');
    const page = uprightCtx.createImageData(w, rows.length);
    page.data.fill(255);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dy = pad + y - Math.round(x * tilt);
        if (rows[dy] > widthCap) continue;
        const at = 4 * (dy * w + x);
        const i = 4 * (y * w + x);
        page.data[at] = page.data[at + 1] = page.data[at + 2] =
          (pixels[i] * 3 + pixels[i + 1] * 6 + pixels[i + 2]) / 10;
      }
    }
    uprightCtx.putImageData(page, 0, 0);
    const mask = new Uint8Array(w * rows.length);
    for (let i = 0; i < xs.length; i++) {
      const y = pad + ys[i] - Math.round(xs[i] * tilt);
      if (rows[y] <= widthCap) mask[y * w + xs[i]] = 1;
    }
    if (bands.length > 80) throw new Error(retry);
    // A narrow descender or dot may fall below the threshold used to find
    // text rows. Recover faint edges without crossing into the next line.
    for (let i = 0; i < bands.length; i++) {
      const band = bands[i];
      const reach = Math.ceil((band.end - band.start + 1) * .65);
      const extend = (from, step, bound) => {
        let edge = from;
        for (let k = 1; k <= reach; k++) {
          const row = from + k * step;
          if (step * (row - bound) >= 0 || Math.abs(row - edge) > Math.max(2, reach * .28)) break;
          if (rows[row] >= 2 && rows[row] < widthCap) edge = row;
        }
        return edge;
      };
      const start = extend(band.start, -1, bands[i-1]?.end ?? -1);
      const end = extend(band.end, 1, bands[i+1]?.start ?? rows.length);
      const height = end - start + 1;
      if (height < Math.max(5, w * .008) || height > h * .95) continue;
      const cols = Array.from({ length: 14 }, () => []);
      const occupied = new Uint8Array(w);
      let count = 0;
      for (let i = 0; i < xs.length; i++) {
        const y = pad + ys[i] - Math.round(xs[i] * tilt);
        if (y < start || y > end || rows[y] > w * .62) continue;
        cols[Math.floor(xs[i] * cols.length / w)].push(y);
        occupied[xs[i]] = 1;
        count++;
      }
      const width = occupied.lastIndexOf(1) - occupied.indexOf(1) + 1;
      const filled = cols.filter(col => col.length >= Math.max(5, height * .4));
      const density = count / (width * height);
      if (filled.length < 3 || width < height * 2 || density < .025 || density > .56) continue;
      const centers = filled.map(col => median(col));
      const edge = Math.max(3, Math.round(height * .12));
      const left = Math.max(0, occupied.indexOf(1) - edge);
      const top = Math.max(0, start - edge);
      const right = Math.min(w, occupied.lastIndexOf(1) + edge + 1);
      const bottom = Math.min(rows.length, end + edge + 1);
      const source = uprightCtx.getImageData(left, top, right - left, bottom - top);
      const ink = new Uint8Array(source.width * source.height);
      for (let row = start; row <= end; row++) {
        ink.set(mask.subarray(row * w + left, row * w + right), (row - top) * source.width);
      }
      lines.push({ source, ink, height, photo: { left, top: top - pad, tilt, w, h }, wobble: deviation(centers) / height });
    }
    if (!lines.length || lines.length > 8) throw new Error(retry);
    return lines;
  }

  async function prepare(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024) {
      throw new Error('Choose a JPG, PNG or WebP under 20 MB.');
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) throw new Error('This photo could not be opened. Try another image.');
    try {
      const scale = Math.min(1, 1536 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      const w = canvas.width = Math.round(bitmap.width * scale);
      const h = canvas.height = Math.round(bitmap.height * scale);
      if (w < 180 || h < 32) throw new Error('Use a larger, clearer photo of the page.');
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      return segment(ctx.getImageData(0, 0, w, h).data, w, h);
    } finally {
      bitmap.close();
    }
  }

  return { prepare };
})();
