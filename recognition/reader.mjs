// Lazy-loaded only after an image has been selected. No network inference.
import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';
let session;

// CTC column 0 is blank, and the last column is a space. Keep English and punctuation.
const alphabet = '\0' + '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' +
  '!"#$%&\'()*+,-./:;<=>?@[\\]_`{|}^~';

function decode(output, scale) {
  const [, steps, classes] = output.dims;
  const letters = [];
  let previous = 0;
  for (let t = 0; t < steps; t++) {
    const row = output.data.subarray(t * classes, (t + 1) * classes);
    let best = 0;
    for (let i = 1; i < classes; i++) if (row[i] > row[best]) best = i;
    const x = (t + .5) * scale / steps;
    const p = row[best];
    if (best && best !== previous) {
      letters.push({ char: best === classes - 1 ? ' ' : alphabet[best] || '·', p, x });
    } else if (best && p > letters.at(-1).p) {
      Object.assign(letters.at(-1), { p, x });
    }
    previous = best;
  }
  return letters;
}

async function read(engine, line, binary) {
  const { source, ink } = line;
  const original = document.createElement('canvas');
  original.width = source.width;
  original.height = source.height;
  const input = binary ? new ImageData(source.width, source.height) : source;
  if (binary) {
    input.data.fill(255);
    for (let i = 0; i < ink.length; i++) {
      if (ink[i]) input.data.fill(0, i * 4, i * 4 + 3);
    }
  }
  original.getContext('2d').putImageData(input, 0, 0);
  const canvas = document.createElement('canvas');
  const width = canvas.width = Math.min(2048, Math.max(64, Math.round(source.width / source.height * 6) * 8));
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(original, 0, 0, width, 48);
  const data = ctx.getImageData(0, 0, width, 48).data;
  const count = width * 48;
  const pixels = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pixels[i] = data[i * 4] / 127.5 - 1;
  pixels.set(pixels.subarray(0, count), count);
  pixels.set(pixels.subarray(0, count), count * 2);
  const tensor = new ort.Tensor('float32', pixels, [1, 3, 48, width]);
  const outputs = await engine.run({ [engine.inputNames[0]]: tensor });
  const output = outputs[engine.outputNames[0]];
  const prediction = decode(output, source.width);
  tensor.dispose();
  output.dispose();
  return prediction;
}

export async function recognise(lines, progress) {
  session ??= ort.InferenceSession.create(new URL('english.onnx', import.meta.url).href,
    { executionProviders: ['wasm'], logSeverityLevel: 3 });
  const engine = await session.catch(() => {
    session = null;
    throw new Error('The letter reader couldn’t start. Check your connection and retry in a current browser.');
  });
  for (const [index, line] of lines.entries()) {
    progress(index + 1);
    line.letters = await read(engine, line, false);
    line.alternate = await read(engine, line, true);
    const quality = run => run.reduce((sum, token) => sum + (/^[a-z]$/i.test(token.char) ? token.p : 0), 0);
    if (quality(line.alternate) > quality(line.letters) * 1.08) {
      [line.letters, line.alternate] = [line.alternate, line.letters];
    }
  }
  return lines;
}
