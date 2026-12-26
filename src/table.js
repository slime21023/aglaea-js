import { asNumbers, isBlank, squash, tableOptions } from './cells.js';
import { isName } from './expr.js';
import { make, onOpen, screenOnly } from './panels.js';

const fold = (text) => squash(text).normalize('NFKC').toLowerCase();

export function bindTable(table, source, { state, get, set, live, labels, attribute, controls, words }) {
  const options = tableOptions(source);
  const [body, ...others] = table.tBodies ?? [];
  const heads = [...(table.tHead?.rows ?? [])];
  if (!body || others.length || heads.length !== 1) throw new Error('ag-table needs a <table> with one <thead> row and one <tbody>');
  if (table.querySelector('thead [colspan],tbody [colspan],tbody [rowspan]')) throw new Error('ag-table does not support merged cells');

  const headers = [...heads[0].cells];
  const rows = [...body.rows];
  const cellText = (row, column) => squash(row.cells[column]?.textContent ?? '');
  const sortText = (row, column) => (row.cells[column] && attribute(row.cells[column], 'value')) ?? cellText(row, column);
  const lang = table.closest('[lang]')?.lang || undefined;

  const bar = make('div', '', { 'aglaea-ui': 'table' });
  const field = (text, control) => {
    const label = make('label', `${text} `);
    label.append(control);
    bar.append(label, ' ');
    return control;
  };

  // The page may write any of these controls itself. Only the missing ones are made.
  const own = (selector) => table.id && document.querySelector(selector.replace('ID', () => CSS.escape(table.id)));

  let search;
  if (options.includes('search')) {
    search = own('input[aria-controls~=ID]');
    if (search) [search, ...search.labels].forEach(screenOnly);
    else search = field(words.search, make('input', '', { type: 'search' }));
    search.addEventListener('input', update);
    // Browsers may restore what was typed after reload or back navigation.
    controls.push(update);
  }

  const filters = headers.flatMap((header, column) => {
    const name = attribute(header, 'filter')?.trim();
    if (name === undefined) return [];
    if (!isName(name)) throw new Error(`"${name}" is not a valid variable name`);
    const collator = new Intl.Collator(lang, { numeric: true });
    const values = [...new Set(rows.map((row) => cellText(row, column)))].filter(Boolean).sort(collator.compare);
    const written = [...document.querySelectorAll('[ag-var],[data-ag-var]')].some((el) => attribute(el, 'var').trim() === name);
    if (written) return [{ name, column, values }];
    state.declare(name, '');
    labels.set(name, squash(header.textContent));
    const select = field(squash(header.textContent), make('select'));
    select.append(new Option(words.all, ''), ...values.map((value) => new Option(value, value)));
    select.addEventListener('change', () => set(name, select.value));
    return [{ name, column, values, select }];
  });

  const ownCount = own('output[for~=ID]');
  const count = ownCount || make('span', '', { role: 'status' });

  function update() {
    const needle = search ? fold(search.value) : '';
    const wanted = filters.map(({ name, column }) => [column, get(name)]);
    let shown = 0;
    for (const row of rows) {
      const match =
        wanted.every(([column, value]) => !value || cellText(row, column) === value) &&
        (!needle || fold(row.textContent).includes(needle));
      row.toggleAttribute('aglaea-filtered', !match);
      // The page may hide rows itself, with ag-show.
      if (match && !row.hidden) shown++;
    }
    const text = words.rows(shown, rows.length);
    if (count.textContent !== text) count.textContent = text;
  }

  if (options.includes('sort')) {
    headers.forEach((header, column) => {
      if (!squash(header.textContent)) return;
      const button = make('button', '', { 'aglaea-sort': '' });
      button.append(...header.childNodes);
      header.append(button);
      button.addEventListener('click', () => {
        const order = { ascending: 'descending', descending: null }[header.getAttribute('aria-sort')];
        headers.forEach((other) => other.removeAttribute('aria-sort'));
        if (order === null) return body.append(...rows);
        header.setAttribute('aria-sort', order ?? 'ascending');
        return body.append(...sorted(column, order ? -1 : 1));
      });
    });
  }

  function sorted(column, direction) {
    const texts = rows.map((row) => sortText(row, column));
    const numbers = asNumbers(texts);
    const collator = new Intl.Collator(lang, { numeric: true });
    return rows
      .map((row, i) => ({ row, i, blank: isBlank(texts[i]) }))
      .sort((a, b) => {
        // Blank cells stay last in both directions.
        if (a.blank || b.blank) return a.blank - b.blank || a.i - b.i;
        const order = numbers ? numbers[a.i] - numbers[b.i] : collator.compare(texts[a.i], texts[b.i]);
        return order * direction || a.i - b.i;
      })
      .map(({ row }) => row);
  }

  // A link to a row that is filtered out clears the search and the filters.
  for (const row of rows) {
    onOpen(row, () => {
      if (!row.hasAttribute('aglaea-filtered')) return;
      if (search) {
        search.value = '';
        search.dispatchEvent(new Event('input'));
      }
      for (const { name } of filters) set(name, '');
      update();
    });
  }

  if (search || filters.length) {
    if (!ownCount) bar.append(count);
    if (bar.firstChild) table.before(bar);
    live(table, 'table', () => {
      for (const { name, values, select } of filters) {
        const value = get(name);
        if (value && !values.includes(value)) throw new Error(`"${name}" has no value "${value}" to filter by`);
        if (select) select.value = value;
      }
      update();
    });
  }
}
