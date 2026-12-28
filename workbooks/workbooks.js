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

const categoryNames = { basics: 'Basics', cursive: 'Cursive', numbers: 'Numbers', words: 'Words', sentences: 'Sentences', mixed: 'Mixed practice', own: 'My own text' };
const resultGrid = $('#workbook-grid');
const searchInput = $('#workbook-search');
const libraryCount = $('#library-count');
const emptyLibrary = $('#empty-library');
let selectedFilter = 'all';
function makeThumbnail(workbook) {
  const category = workbook.category || 'own';
  const cover = element('div', 'workbook-thumbnail');
  cover.dataset.category = category;
  cover.setAttribute('aria-hidden', 'true');
  const ns = 'http://www.w3.org/2000/svg';
  const picture = document.createElementNS(ns, 'svg');
  const illustration = document.createElementNS(ns, 'use');
  illustration.setAttribute('href', './covers.svg#' + category);
  picture.append(illustration);
  const sample = element('span', 'cover-sample', workbook.text.split('\n')[0]);
  sample.style.fontFamily = '"' + (workbook.font || 'Caveat') + '", cursive';
  cover.append(picture, sample);
  return cover;
}

function makeCard(workbook) {
  const card = element('article', 'workbook-card');
  card.append(makeThumbnail(workbook));
  card.draggable = true;
  card.addEventListener('dragstart', event => {
    event.dataTransfer.setData('application/x-inkback', workbook.id);
    event.dataTransfer.effectAllowed = 'copy';
  });
  const add = element('button', 'add-book', '+');
  add.type = 'button';
  add.setAttribute('aria-label', 'Add ' + workbook.title + ' to collection');
  add.addEventListener('click', () => addBook(workbook));
  card.append(add);
  const copy = element('div', 'card-copy');
  copy.append(element('p', 'card-category', categoryNames[workbook.category]));
  copy.append(element('h3', '', workbook.title));
  copy.append(element('p', 'card-description', workbook.description));
  const meta = element('p', 'card-meta');
  const practiceLines = workbook.text.split(/\r?\n/).filter(line => line.trim()).length;
  meta.append(element('span', '', `${practiceLines} ${practiceLines === 1 ? 'practice line' : 'practice lines'}`));
  meta.append(element('span', '', workbook.level));
  copy.append(meta);
  const button = element('a', 'button button-outline card-load', 'Open workbook');
  button.href = 'editor.html?books=' + workbook.id;
  button.setAttribute('aria-label', `Open ${workbook.title} in the A4 maker to personalize, print, or save as PDF`);
  button.append(element('span', '', ' ↗'));

  copy.append(button);
  card.append(copy);
  return card;
}

const collection = [];
const drop = $('#combine-drop');
const counter = $('#combine-count');

function collectionText() {
  return collection.map(book => book.text).join('\n');
}

function updateCollection() {
  const length = collectionText().length;
  $('#combine-open').disabled = !length;
  $('#combine-clear').hidden = !length;
  counter.textContent = length
    ? collection.length + ' selected · ' + length + ' / 700 characters'
    : 'Drag a book here or tap + on a cover.';
  drop.title = collection.map(book => book.title).join(', ');
}

function addBook(book) {
  if (!book) return;
  if (collection.includes(book)) {
    counter.textContent = 'Already added · ' + book.title;
    return;
  }
  collection.push(book);
  if (collectionText().length > 700) {
    collection.pop();
    counter.textContent = 'Too long to combine. Open this book separately.';
    return;
  }
  updateCollection();
}

$('#combine-clear').addEventListener('click', () => {
  collection.length = 0;
  updateCollection();
});

$('#combine-open').addEventListener('click', () => {
  if (!collection.length) return;
  location.assign('editor.html?books=' + collection.map(book => book.id).join(','));
});

acceptDrop(drop, data => {
  const id = data.getData('application/x-inkback');
  addBook(workbooks.find(book => book.id === id));
});

function makeCustomCard() {
  const workbook = { title: 'Your words, your workbook', text: 'Name · word · sentence' };
  const card = element('article', 'workbook-card custom-workbook-card');
  card.append(makeThumbnail(workbook));
  const copy = element('div', 'card-copy');
  copy.append(element('p', 'card-category', 'Your own text'));
  copy.append(element('h3', '', 'Make a custom workbook'));
  copy.append(element('p', 'card-description', 'Practice any letters, name, words, sentences, or paragraph. Your text stays in this browser.'));
  const meta = element('p', 'card-meta');
  meta.append(element('span', '', 'Up to 700 characters'));
  meta.append(element('span', '', 'Live A4 preview'));
  copy.append(meta);
  const button = element('a', 'button button-primary card-load', 'Start with my own text');
  button.href = 'editor.html';
  copy.append(button);
  card.append(copy);
  return card;
}

function updateLibrary() {
  const rawQuery = searchInput.value.trim();
  const query = rawQuery.toLocaleLowerCase();
  const customSearchText = 'your words your workbook make a custom workbook my own text custom personal page practice any arbitrary text letters name words sentences paragraph paragraphs 700 characters live a4 preview';
  const shown = selectedFilter === 'own'
    ? []
    : workbooks.filter(workbook => {
      const matchesCollection = selectedFilter === 'all' || selectedFilter === workbook.category;
      const searchable = `${workbook.title} ${workbook.description} ${workbook.level} ${categoryNames[workbook.category]} ${workbook.text}`.toLocaleLowerCase();
      return matchesCollection && (!query || searchable.includes(query));
    });
  const showCustomOption = selectedFilter === 'own' && (!query || customSearchText.includes(query));
  const cards = selectedFilter === 'own' ? (showCustomOption ? [makeCustomCard()] : []) : shown.map(makeCard);
  resultGrid.replaceChildren(...cards);
  emptyLibrary.hidden = cards.length > 0;

  if (selectedFilter === 'own') {
    libraryCount.textContent = showCustomOption
      ? `1 custom workbook option${query ? ` matching “${rawQuery}”` : ' · use any text up to 700 characters'}`
      : `No custom workbook option matching “${rawQuery}”`;
  } else {
    const total = selectedFilter === 'all' ? workbooks.length : workbooks.filter(workbook => workbook.category === selectedFilter).length;
    const collection = selectedFilter === 'all' ? 'workbooks' : `${categoryNames[selectedFilter]} workbooks`;
    libraryCount.textContent = `${shown.length} of ${total} ${collection}${query ? ` matching “${rawQuery}”` : ''}`;
  }

  if (!cards.length) {
    if (selectedFilter === 'own' && !query) {
      $('#empty-title').textContent = 'Your own text is ready when you are.';
      $('#empty-copy').textContent = 'Type any letters, name, word, sentence, or paragraph in the workbook editor.';
    } else {
      $('#empty-title').textContent = 'No workbook found just yet.';
      $('#empty-copy').textContent = selectedFilter === 'own'
        ? 'Try a different search, or clear the search to see the custom workbook option.'
        : query ? 'Try a shorter search or choose another collection.' : 'Try another collection, or make a page with your own words.';
    }
  }
}

$$('[data-filter-count]').forEach(count => {
  const filter = count.dataset.filterCount;
  const total = filter === 'all' ? workbooks.length : filter === 'own' ? 1 : workbooks.filter(workbook => workbook.category === filter).length;
  count.textContent = String(total);
});
$('#workbook-total').textContent = String(workbooks.length);

$$('.filter-chip').forEach(button => button.addEventListener('click', () => {
  selectedFilter = button.dataset.filter;
  $$('.filter-chip').forEach(chip => {
    const active = chip === button;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', String(active));
  });
  updateLibrary();
}));
searchInput.addEventListener('input', updateLibrary);

if (location.hash === '#workbook-maker') location.replace('editor.html');
updateLibrary();
})();
