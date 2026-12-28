(() => {
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const workbooks = window.InkbackBooks;
function acceptDrop(target, callback) {
  target.addEventListener('dragover', event => {
    event.preventDefault();
    target.classList.add('dragging');
  });
  target.addEventListener('dragleave', () => target.classList.remove('dragging'));
  target.addEventListener('drop', event => {
    event.preventDefault();
    target.classList.remove('dragging');
    callback(event.dataTransfer);
  });
}

const personalWorkbookKey = 'inkback-workbook-maker-v1';
const handwritingFonts = ['Caveat', 'Patrick Hand', 'Dancing Script', 'Homemade Apple'];
const fontControl = $('#handwriting-font');
const textControl = $('#practice-text');
const sizeControl = $('#letter-size');
const lineControl = $('#line-style');
const traceControl = $('#trace-style');
const guideRows = $('#guide-rows');
const repeatControl = $('#repeat-count');
const nameControl = $('#learner-name');
const dateControl = $('#practice-date');
const showNameControl = $('#show-name');
const showDateControl = $('#show-date');
const previewPages = $('#preview-pages');
const makerStatus = $('#maker-status');
const personalSaveStatus = $('#personal-save-status');
const printButton = $('#print-workbook');
const pageCountLabel = $('#preview-page-count');
let workbookTitle = 'My own practice';
let previewVersion = 0;

function readPersonalWorkbook(raw) {
  try {
    const saved = JSON.parse(raw ?? localStorage.getItem(personalWorkbookKey) ?? 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
    return {
      title: typeof saved.title === 'string' ? saved.title.slice(0, 60) : 'My own practice',
      text: typeof saved.text === 'string' ? saved.text.slice(0, 700) : '',
      font: handwritingFonts.includes(saved.font) ? saved.font : 'Caveat',
      size: Math.max(20, Math.min(52, Number(saved.size) || 34)),
      lineStyle: ['four-line', 'ruled', 'blank'].includes(saved.lineStyle) ? saved.lineStyle : 'four-line',
      traceStyle: ['dark', 'light', 'dotted', 'empty'].includes(saved.traceStyle) ? saved.traceStyle : 'light',
      guideRows: saved.guideRows === 'first' ? 'first' : 'all',
      repeats: [1, 2, 3, 4, 5].includes(Number(saved.repeats)) ? String(saved.repeats) : '3',
      name: typeof saved.name === 'string' ? saved.name.slice(0, 40) : '',
      date: typeof saved.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.date) ? saved.date : '',
      showName: typeof saved.showName === 'boolean' ? saved.showName : true,
      showDate: typeof saved.showDate === 'boolean' ? saved.showDate : true
    };
  } catch (error) {
    return null;
  }
}

function currentSheet() {
  return {
    title: workbookTitle,
    text: textControl.value.slice(0, 700),
    font: fontControl.value,
    size: Number(sizeControl.value),
    lineStyle: lineControl.value,
    traceStyle: traceControl.value,
    guideRows: guideRows.value,
    repeats: Number(repeatControl.value),
    name: nameControl.value.slice(0, 40),
    date: dateControl.value,
    showName: showNameControl.checked,
    showDate: showDateControl.checked
  };
}

function savePersonalWorkbook() {
  try {
    localStorage.setItem(personalWorkbookKey, JSON.stringify(currentSheet()));
    if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  } catch (error) {
    personalSaveStatus.textContent = 'This browser could not save the workbook. Export or print it before leaving this page.';
  }
}

function applyPersonalWorkbook(saved) {
  if (!saved) return;
  workbookTitle = saved.title || 'My own practice';
  textControl.value = saved.text;
  fontControl.value = saved.font;
  sizeControl.value = String(saved.size);
  lineControl.value = saved.lineStyle;
  traceControl.value = saved.traceStyle;
  guideRows.value = saved.guideRows;
  repeatControl.value = saved.repeats;
  nameControl.value = saved.name;
  dateControl.value = saved.date;
  showNameControl.checked = saved.showName;
  showDateControl.checked = saved.showDate;
  updateLearnerFields();
}

const sheetStatus = $('#sheet-status');
function openText(words) {
  if (!words.trim() || words.length > textControl.maxLength) {
    sheetStatus.textContent = 'Use 1 to 700 characters. Your sheet has not changed.';
    return;
  }
  textControl.value = words;
  textControl.dispatchEvent(new Event('input', { bubbles: true }));
  sheetStatus.textContent = 'Text imported.';
}

async function openFile(file) {
  if (!file) return;
  try {
    if (file.size > 64000) throw new Error();
    const raw = await file.text();
    if (/\.txt$/i.test(file.name)) return openText(raw);
    const data = JSON.parse(raw);
    if (data.format !== 'inkback-sheet' || typeof data.text !== 'string' || data.text.length > 700) {
      throw new Error();
    }
    applyPersonalWorkbook(readPersonalWorkbook(raw));
    updatePreview();
    savePersonalWorkbook();
    sheetStatus.textContent = 'Workbook opened.';
  } catch {
    sheetStatus.textContent = 'Choose an Inkback editable sheet or a short .txt file.';
  }
}

$('#sheet-file').addEventListener('change', event => {
  openFile(event.target.files[0]);
  event.target.value = '';
});
acceptDrop(textControl, data => {
  if (data.files.length) return openFile(data.files[0]);
  const book = workbooks.find(item => item.id === data.getData('application/x-inkback'));
  if (book) loadWorkbook(book);
  else openText(data.getData('text/plain'));
});

$('#download-sheet').addEventListener('click', () => {
  const content = JSON.stringify({ format: 'inkback-sheet', ...currentSheet() });
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'inkback-sheet.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function loadWorkbook(workbook) {
  workbookTitle = workbook.title;
  textControl.value = workbook.text;
  fontControl.value = workbook.font;
  sizeControl.value = String(workbook.size);
  lineControl.value = workbook.category === 'basics' || workbook.category === 'numbers' ? 'four-line' : 'ruled';
  traceControl.value = workbook.category === 'basics' ? 'light' : 'dotted';
  guideRows.value = 'all';
  repeatControl.value = workbook.category === 'basics' ? '4' : '3';
  showNameControl.checked = true;
  showDateControl.checked = true;
  updateLearnerFields();
  updatePreview();
  makerStatus.textContent = `${workbook.title} is ready to personalize. You can change any setting before printing.`;

}

function setToday() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  dateControl.value = localDate;
}

function updateLearnerFields() {
  $('#name-field').hidden = !showNameControl.checked;
  $('#date-field').hidden = !showDateControl.checked;
}

function getLayout() {
  return window.InkbackTracing.layout(fontControl.value, Number(sizeControl.value));
}

function getPrompts() {
  return getLayout().wrap(textControl.value);
}

function groupPrompts(prompts) {
  const size = Number(sizeControl.value);
  const repeats = Number(repeatControl.value);
  const lineHeightMm = Math.max(9, size * 0.2646 * 1.3);
  // Keep space for a two-line title, learner fields and the physical margins.
  const maxPageContent = 220;
  const groups = [];
  let group = [];
  let usedHeight = 0;
  prompts.forEach(prompt => {
    const activityHeight = 12 + repeats * lineHeightMm;
    if (group.length && usedHeight + activityHeight > maxPageContent) {
      groups.push(group);
      group = [];
      usedHeight = 0;
    }
    group.push(prompt);
    usedHeight += activityHeight;
  });
  if (group.length) groups.push(group);
  return groups;
}

function formattedDate() {
  if (!dateControl.value) return '';
  const [year, month, day] = dateControl.value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function addLearnerDetails(header) {
  if (!showNameControl.checked && !showDateControl.checked) return;
  const row = element('div', 'page-learner-row');
  if (showNameControl.checked) {
    const name = element('div', 'learner-print-field');
    name.append(element('strong', '', 'NAME'));
    name.append(element('span', 'learner-print-value', nameControl.value.trim()));
    row.append(name);
  }
  if (showDateControl.checked) {
    const date = element('div', 'learner-print-field');
    date.append(element('strong', '', 'DATE'));
    date.append(element('span', 'learner-print-value', formattedDate()));
    row.append(date);
  }
  header.append(row);
}

// Print actual dots as foreground ink. Background-clipped text can leave
// boxes or vanish with a printer's background graphics setting turned off.
function dottedModel(prompt) {
  const size = Number(sizeControl.value);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = size + 'px "' + fontControl.value + '"';
  ctx.font = font;
  const metrics = ctx.measureText(prompt);
  const pad = size * .25;
  const scale = 3;
  canvas.width = Math.ceil((metrics.width + pad * 2) * scale);
  canvas.height = Math.ceil(size * 1.6 * scale);
  ctx.scale(scale, scale);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillText(prompt, pad, size * .8);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#615e56';
  const pitch = Math.min(4, size * .105);
  ctx.beginPath();
  for (let y = pitch / 2; y < canvas.height / scale; y += pitch) {
    for (let x = pitch / 2; x < canvas.width / scale; x += pitch) {
      ctx.moveTo(x + pitch * .34, y);
      ctx.arc(x, y, pitch * .34, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  const image = element('img', 'dot-model');
  image.alt = '';
  image.src = canvas.toDataURL();
  image.width = Math.round(canvas.width / scale);
  return image;
}

function buildPage(prompts, pageNumber, totalPages, offset) {
  const page = element('article', 'workbook-page');
  page.dataset.lineStyle = lineControl.value;
  page.dataset.traceStyle = traceControl.value;
  page.style.setProperty('--practice-font', `'${fontControl.value}'`);
  page.style.setProperty('--practice-size', `${sizeControl.value}px`);

  const header = element('header', 'page-header');
  const headingRow = element('div', 'page-heading-row');
  const headingCopy = element('div', 'page-heading-copy');
  headingCopy.append(element('p', 'page-kicker', 'INKBACK · HANDWRITING PRACTICE'));
  headingCopy.append(element('h2', 'page-title', workbookTitle));
  headingRow.append(headingCopy);
  headingRow.append(element('span', 'page-count', `PAGE ${pageNumber} / ${totalPages}`));
  header.append(headingRow);
  addLearnerDetails(header);
  page.append(header);

  const activityList = element('div', `page-activities line-${lineControl.value} trace-${traceControl.value}`);
  const repeats = Number(repeatControl.value);
  const layout = getLayout();
  prompts.forEach((prompt, index) => {
    const activity = element('section', 'activity-block');
    const label = element('p', 'activity-label');
    label.append(element('span', 'activity-number', `${String(offset + index + 1).padStart(2, '0')}.`));
    label.append(element('span', 'activity-prompt', prompt));
    activity.append(label);
    const lanes = element('div', 'practice-lanes');
    const dots = traceControl.value === 'dotted' ? dottedModel(prompt) : null;
    for (let line = 0; line < repeats; line += 1) {
      const practiceLine = element('div', 'practice-line');
      if (traceControl.value !== 'empty' && (line === 0 || guideRows.value === 'all')) {
        layout.fill(practiceLine, prompt);
        if (dots) {
          for (const sample of practiceLine.children) sample.append(dots.cloneNode());
        }
      }
      if (lineControl.value === 'four-line') practiceLine.append(element('i', 'inner-guides'));
      lanes.append(practiceLine);
    }
    activity.append(lanes);
    activityList.append(activity);
  });
  page.append(activityList);
  return page;
}

// Scale the entire sheet for small screens, preserving printed line breaks.
function scalePreview() {
  const scale = Math.min(1, previewPages.clientWidth / (210 * 96 / 25.4));
  previewPages.style.setProperty('--sheet-scale', scale);
}
new ResizeObserver(scalePreview).observe(previewPages);
scalePreview();

function appendSheet(sheet) {
  const frame = element('div', 'sheet-frame');
  frame.append(sheet);
  previewPages.append(frame);
}

function updatePreview() {
  if (!textControl.value.trim()) workbookTitle = 'My own practice';
  $('#sheet-title').textContent = workbookTitle;
  document.title = workbookTitle + ' · Inkback';
  guideRows.disabled = traceControl.value === 'empty' || repeatControl.value === '1';
  const version = ++previewVersion;
  const prompts = getPrompts();
  $('#letter-size-value').value = `${sizeControl.value} px`;
  $('#letter-size-value').textContent = `${sizeControl.value} px`;
  $('#practice-count').textContent = `${textControl.value.length} / 700`;
  printButton.disabled = $('#preview-print').disabled = prompts.length === 0;
  previewPages.replaceChildren();
  if (!prompts.length) {
    workbookTitle = 'My own practice';
    const page = element('article', 'workbook-page');
    const artwork = element('img', 'empty-art');
    artwork.src = './books.svg';
    artwork.alt = '';
    page.append(artwork);
    page.append(element('div', 'empty-preview-note', 'Add a word or a short sentence to see your A4 practice page.'));
    appendSheet(page);
    pageCountLabel.textContent = 'Waiting for your words';
    makerStatus.textContent = 'Your preview is ready when you are. Add a word or sentence above.';
    return;
  }
  const face = sizeControl.value + 'px "' + fontControl.value + '"';
  if (document.fonts && !document.fonts.check(face, textControl.value)) {
    document.fonts.load(face, textControl.value).then(() => {
      if (previewVersion === version && document.fonts.check(face, textControl.value)) updatePreview();
    }).catch(() => { makerStatus.textContent = 'Using a fallback font. Reload to retry.'; });
  }
  const pages = groupPrompts(prompts);
  let offset = 0;
  pages.forEach((group, index) => {
    appendSheet(buildPage(group, index + 1, pages.length, offset));
    offset += group.length;
  });
  pageCountLabel.textContent = `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} · ${prompts.length} practice ${prompts.length === 1 ? 'prompt' : 'prompts'}`;
  if (version === previewVersion) makerStatus.textContent = `${prompts.length} practice ${prompts.length === 1 ? 'prompt' : 'prompts'} arranged across ${pages.length} A4 ${pages.length === 1 ? 'page' : 'pages'}.`;
}

function updateTitleForOwnText() {
  workbookTitle = 'My own practice';
  updatePreview();
}

[textControl, nameControl, dateControl].forEach(input => input.addEventListener('input', () => {
  if (input === textControl) updateTitleForOwnText();
  else updatePreview();
  savePersonalWorkbook();
}));
[fontControl, sizeControl, lineControl, traceControl, repeatControl, guideRows].forEach(input => input.addEventListener('input', () => {
  updatePreview();
  savePersonalWorkbook();
}));
showNameControl.addEventListener('change', () => { updateLearnerFields(); updatePreview(); savePersonalWorkbook(); });
showDateControl.addEventListener('change', () => { updateLearnerFields(); updatePreview(); savePersonalWorkbook(); });

async function waitForFonts() {
  if (!document.fonts) return;
  const font = fontControl.value;
  const sample = getPrompts().join(' ') || 'Handwriting practice';
  const fontPromise = Promise.all([
    document.fonts.load(`${sizeControl.value}px "${font}"`, sample),
    document.fonts.load('16px "DM Sans"', 'Handwriting practice'),
    document.fonts.load('22px "Bricolage Grotesque"', workbookTitle)
  ]).then(() => document.fonts.ready);
  let timeoutId;
  const timeout = new Promise((resolve, reject) => {
    timeoutId = window.setTimeout(() => reject(new Error('The handwriting font is taking a while to load. Check your connection and try printing again.')), 12000);
  });
  try {
    await Promise.race([fontPromise, timeout]);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

$('#preview-print').addEventListener('click', () => printButton.click());
printButton.addEventListener('click', async () => {
  if (!getPrompts().length) return;
  printButton.disabled = true;
  const originalText = printButton.textContent;
  printButton.textContent = 'Preparing your pages…';
  makerStatus.textContent = 'Waiting for the handwriting font before opening the print dialog…';
  try {
    await waitForFonts();
    // Re-render after the selected face is ready, then invoke the browser's own print / PDF dialog.
    updatePreview();
    await Promise.all([...previewPages.querySelectorAll('img')].map(img => img.decode()));
    window.print();
    makerStatus.textContent = 'Print dialog closed. Your workbook is still here if you would like to make changes.';
  } catch (error) {
    makerStatus.textContent = error.message || 'The page could not prepare for printing. Please try again.';
  } finally {
    printButton.textContent = originalText;
    printButton.disabled = getPrompts().length === 0;
  }
});

$('#reset-workbook').addEventListener('click', () => {
  workbookTitle = 'My own practice';
  textControl.value = '';
  nameControl.value = '';
  fontControl.value = 'Caveat';
  sizeControl.value = '34';
  lineControl.value = 'four-line';
  traceControl.value = 'light';
  guideRows.value = 'all';
  repeatControl.value = '3';
  showNameControl.checked = true;
  showDateControl.checked = true;
  setToday();
  updateLearnerFields();
  updatePreview();
  savePersonalWorkbook();
  textControl.focus();
});

// The parent-provided backup script can use these controls. Keep updates in sync after a restore.
document.addEventListener('backup:restored', () => {
  applyPersonalWorkbook(readPersonalWorkbook());
  updateLearnerFields();
  updatePreview();
});

setToday();
applyPersonalWorkbook(readPersonalWorkbook());
updateLearnerFields();
const ids = new URLSearchParams(location.search).get('books');
const selected = ids?.split(',').slice(0, workbooks.length).map(id => workbooks.find(book => book.id === id));
const incoming = !ids && window.InkbackDrafts.take('workbook');
if (incoming) {
  textControl.value = incoming.message;
  workbookTitle = incoming.source === 'home' ? 'My own practice' : 'A page from Scan';
  if (incoming.source === 'journey' && Number.isInteger(incoming.day)) {
    const focusTitle = typeof incoming.focusTitle === 'string' ? incoming.focusTitle.slice(0, 45) : '';
    workbookTitle = 'Day ' + incoming.day + (focusTitle ? ' · ' + focusTitle : ' practice');
    guideRows.value = incoming.independent === true ? 'first' : 'all';
    traceControl.value = 'light';
    repeatControl.value = [3, 4, 5].includes(incoming.repeats) ? String(incoming.repeats) : '4';
    lineControl.value = incoming.goal === 'faster' ? 'ruled' : 'four-line';
    sizeControl.value = [26, 32, 40].includes(incoming.size) ? String(incoming.size) : '32';
  }
  if (handwritingFonts.includes(incoming.font)) fontControl.value = incoming.font;
}
if (selected?.every(Boolean) && selected.map(book => book.text).join('\n').length <= textControl.maxLength) {
  loadWorkbook(selected.length === 1 ? selected[0] : {
    ...selected[0], title: 'My collection', text: selected.map(book => book.text).join('\n')
  });
} else {
  updatePreview();
  if (ids) makerStatus.textContent = 'That collection is unavailable. Choose a workbook from the library.';
}
})();
