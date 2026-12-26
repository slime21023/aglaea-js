import { parse } from 'parse5';
import { asNumbers, isBlank, squash, tableOptions } from './cells.js';
import { evaluate, isName, moveOf, parseAssignments, parseAttributes, parseExpression } from './expr.js';
import { cssValue, formatValue, parseFormat, plain } from './format.js';
import { createState } from './state.js';

const KNOWN = ['var', 'type', 'let', 'text', 'format', 'show', 'attr', 'set', 'copy', 'tabs', 'steps', 'table', 'filter', 'value'];
const RECIPES = {
  note: 'Use <button popovertarget="id"> with an element that has popover and that id',
  quiz: 'Use radio buttons with ag-var, ag-show for the result and <details> for the answer',
};
const NO_VALUE = /^(file|password|submit|reset|button|image)$/;

const children = (node) => node.childNodes ?? [];
const elementsIn = (node) => children(node).filter((child) => child.tagName);
const textOf = (node) => (node.nodeName === '#text' ? node.value : children(node).map(textOf).join(''));

function* walk(node) {
  for (const child of children(node)) {
    if (child.tagName) yield child;
    yield* walk(child);
  }
}

const attr = (el, name) => el.attrs.find((a) => a.name === name)?.value;
const closest = (el, test) => {
  for (let node = el; node?.tagName; node = node.parentNode) if (test(node)) return node;
};

/** Finds an ag-* attribute in its short or data- form. */
const own = (el, name) => el.attrs.find((a) => a.name === `ag-${name}` || a.name === `data-ag-${name}`);

function distance(a, b) {
  let row = [...b].map((_, i) => i + 1);
  row.unshift(0);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

function closestName(name, options) {
  const [best] = [...options].map((o) => [distance(name.toLowerCase(), o.toLowerCase()), o]).sort((a, b) => a[0] - b[0]);
  return best && best[0] < name.length && best[0] <= Math.max(2, Math.floor(name.length / 3)) ? best[1] : undefined;
}

/** Works out the type of an expression in every branch, not only the ones used at the start. */
function infer(tree, typeOf) {
  const { type, args, op } = tree;
  if (type === 'value') return typeof tree.value;
  if (type === 'name') return typeOf(tree.name);
  const types = args.map((arg) => infer(arg, typeOf));
  const needNumbers = (label) => {
    const bad = types.find((t) => t !== 'number' && t !== 'any');
    if (bad) throw new Error(`"${label}" needs numbers, got a ${bad}`);
    return 'number';
  };
  if (type === 'if') return types[1] === types[2] ? types[1] : 'any';
  if (type === 'not') return 'boolean';
  if (type === 'negate') return needNumbers('-');
  if (type === 'call') return needNumbers(`${tree.name}()`);
  if (op === '&&' || op === '||') return types[0] === types[1] ? types[0] : 'any';
  if (/^([=!]=|[<>]=?)$/.test(op)) {
    if (types[0] !== types[1] && !types.includes('any')) throw new Error(`"${op}" compares a ${types[0]} with a ${types[1]}`);
    return 'boolean';
  }
  if (op === '+' && types.includes('string')) return 'string';
  if (op === '+' && types.includes('any')) return 'any';
  return needNumbers(op);
}

function rangeValue(el) {
  const number = (name, fallback) => {
    const value = parseFloat(attr(el, name));
    return Number.isFinite(value) ? value : fallback;
  };
  const min = number('min', 0);
  const max = Math.max(min, number('max', 100));
  const value = Math.min(max, Math.max(min, number('value', min + (max - min) / 2)));
  if (attr(el, 'step') === 'any') return value;
  const step = number('step', 1);
  const steps = Math.min(Math.round((value - min) / step), Math.floor((max - min) / step + 1e-9));
  return +(min + steps * step).toPrecision(12);
}

/** Reads what the browser would report for a control when the page opens. */
function readControl(el) {
  const kind = el.tagName === 'input' ? (attr(el, 'type') ?? 'text').toLowerCase() : el.tagName;
  if (!['input', 'select', 'textarea'].includes(el.tagName) || attr(el, 'multiple') !== undefined || NO_VALUE.test(kind)) {
    throw new Error('ag-var needs an input, select or textarea that holds one value');
  }
  const numeric = kind === 'range' || kind === 'number' || own(el, 'type')?.value === 'number';
  const convert = (text) => (numeric ? (text.trim() ? Number(text) : NaN) : text);
  if (kind === 'checkbox') return { kind, value: attr(el, 'checked') !== undefined };
  if (kind === 'range') return { kind, value: rangeValue(el) };
  if (kind === 'radio') return { kind, value: convert(attr(el, 'value') ?? 'on'), checked: attr(el, 'checked') !== undefined };
  if (kind === 'textarea') return { kind, value: convert(textOf(el)) };
  if (kind === 'select') {
    const options = [...walk(el)].filter((o) => o.tagName === 'option');
    const valueOf = (o) => convert(attr(o, 'value') ?? squash(textOf(o)));
    const chosen = options.filter((o) => attr(o, 'selected') !== undefined).at(-1) ?? options[0];
    if (!chosen) throw new Error('This select has no options');
    return { kind, value: valueOf(chosen), options: options.map(valueOf) };
  }
  return { kind, value: convert(attr(el, 'value') ?? '') };
}

/**
 * Checks a report without a browser.
 * Returns problems as { level, line, column, message, fix }, ordered by position.
 */
export function check(html) {
  const problems = [];
  const document = parse(html, { sourceCodeLocationInfo: true });
  const elements = [...walk(document)];
  const state = createState();
  const choices = new Map();
  const controls = new Map();
  const limits = new Map();

  const add = (level, el, name, message, fix) => {
    const place = el?.sourceCodeLocation;
    const at = place?.attrs?.[name] ?? place;
    problems.push({ level, line: at?.startLine ?? 1, column: at?.startCol ?? 1, message, ...(fix && { fix }) });
  };

  const hint = (message) => {
    const [, name] = /^Unknown variable "(.+)"$/.exec(message) ?? [];
    if (!name) return undefined;
    const all = [...state.values.keys(), ...state.derived.keys()];
    const near = closestName(name, all);
    if (near) return `Did you mean "${near}"?`;
    return `Declare it with ag-var or ag-let. Declared: ${all.join(', ') || 'none'}`;
  };

  /** Runs one check per attribute, turning anything it throws into a problem. */
  const each = (name, run) => {
    for (const el of elements) {
      const found = own(el, name);
      if (!found) continue;
      try {
        run(el, found.value, found.name);
      } catch (error) {
        add('error', el, found.name, `${found.name}: ${error.message}`, hint(error.message));
      }
    }
  };

  const typing = new Set();
  const typeOf = (name) => {
    if (state.derived.has(name) && !typing.has(name)) {
      typing.add(name);
      try {
        return infer(state.derived.get(name), typeOf);
      } finally {
        typing.delete(name);
      }
    }
    return typeof state.get(name);
  };
  const compute = (tree) => {
    infer(tree, typeOf);
    return evaluate(tree, state.get);
  };

  for (const el of elements) {
    for (const { name } of el.attrs) {
      const [, short] = /^(?:data-)?ag-(.+)$/.exec(name) ?? [];
      if (!short || KNOWN.includes(short)) continue;
      if (Object.hasOwn(RECIPES, short)) add('error', el, name, `There is no ${name}`, RECIPES[short]);
      else {
        const near = closestName(short, KNOWN);
        add('error', el, name, `Unknown attribute ${name}`, near ? `Did you mean "ag-${near}"?` : `Available: ${KNOWN.map((k) => `ag-${k}`).join(', ')}`);
      }
    }
  }

  const uses = elements.some((el) => KNOWN.some((name) => own(el, name)));
  const loaded = elements.some(
    (el) => el.tagName === 'script' && (/aglaea/i.test(attr(el, 'src') ?? '') || textOf(el).includes('aglaea-js')),
  );
  if (uses && !loaded) add('error', null, '', 'The page does not load AglaeaJS', 'Add the contents of aglaea.min.js in a <script>, or load it with src');

  const ids = new Map();
  for (const el of elements) {
    const id = attr(el, 'id');
    if (id === undefined) continue;
    if (ids.has(id)) add('error', el, 'id', `The id "${id}" is used more than once`);
    else ids.set(id, el);
  }

  for (const el of elements) {
    const href = el.tagName === 'a' ? attr(el, 'href')?.trim() : undefined;
    if (!/^#./.test(href ?? '') || href.startsWith('#:~:')) continue;
    let id = href.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Keep the raw text when it is not valid encoding.
    }
    if (!ids.has(id) && id.toLowerCase() !== 'top') {
      const near = closestName(id, ids.keys());
      add('error', el, 'href', `This link goes to "#${id}", but no element has that id`, near ? `Did you mean "#${near}"?` : `Add id="${id}" to the element it should open`);
    }
  }

  for (const el of elements) {
    for (const id of (attr(el, 'aria-controls') ?? '').split(/\s+/).filter(Boolean)) {
      if (ids.has(id)) continue;
      const near = closestName(id, ids.keys());
      add('error', el, 'aria-controls', `aria-controls names "${id}", but no element has that id`, near && `Did you mean "${near}"?`);
    }
  }

  const radios = new Map();
  each('var', (el, raw, attribute) => {
    const name = raw.trim();
    if (!isName(name)) throw new Error(`"${name}" is not a valid variable name`);
    const control = readControl(el);
    controls.set(name, [...(controls.get(name) ?? []), el]);
    if (control.kind === 'radio') {
      const group = radios.get(name) ?? { value: own(el, 'type')?.value === 'number' ? NaN : '' };
      if (!radios.has(name)) choices.set(name, [group.value]);
      radios.set(name, group);
      if (control.checked) group.value = control.value;
      choices.get(name).push(control.value);
      return;
    }
    if (control.options) choices.set(name, control.options);
    if (typeof control.value === 'number' && Number.isNaN(control.value)) {
      add('warning', el, attribute, `"${name}" starts empty, so results that use it show "—"`, 'Give the control a numeric value');
    }
    state.declare(name, control.value);
  });
  for (const [name, { value }] of radios) state.declare(name, value);
  for (const [name, list] of controls) {
    const [, ...others] = list.filter((el) => el.tagName === 'input' && attr(el, 'type')?.toLowerCase() === 'checkbox');
    for (const el of others) {
      add('warning', el, own(el, 'var').name, `Another checkbox already uses "${name}", so ticking one ticks both`, 'Give each checkbox its own variable, or use radio buttons to choose one');
    }
  }

  /** Declares a variable that belongs to the element itself, not to a form control. */
  const declare = (name, value) => {
    if (!isName(name)) throw new Error(`"${name}" is not a valid variable name`);
    if (state.values.has(name)) throw new Error(`"${name}" is declared twice. This attribute already declares it, so remove the other one`);
    state.declare(name, value);
  };

  const panelsOf = (el, own) => {
    const panels = elementsIn(el).filter((child) => child !== own);
    if (panels.length < 2) throw new Error('This needs at least two child elements');
    return panels;
  };

  const isTablist = (el) => attr(el, 'role') === 'tablist';
  const tabsIn = (list) => [...walk(list)].filter((el) => el.tagName === 'button');

  each('tabs', (el, source) => {
    const list = elementsIn(el).find(isTablist);
    const panels = panelsOf(el, list);
    declare(source.trim(), attr(panels[0], 'id') ?? '');
    choices.set(source.trim(), panels.map((panel) => attr(panel, 'id')));
    for (const panel of panels) {
      const title = attr(panel, 'aria-label') ?? [...walk(panel)].find((node) => /^h[1-6]$/.test(node.tagName));
      if (!attr(panel, 'id')) add('error', panel, '', 'This tab has no id', 'Add an id; it becomes the value of the variable');
      if (!title && !list) add('error', panel, '', 'This tab has no title', 'Start it with a heading, or add aria-label');
    }
  });

  each('tabs', (el) => {
    const list = elementsIn(el).find(isTablist);
    if (!list) return;
    const wanted = panelsOf(el, list).map((panel) => attr(panel, 'id'));
    const found = tabsIn(list).map((tab) => attr(tab, 'aria-controls'));
    if (wanted.includes(undefined) || (found.length === wanted.length && found.every((id, i) => id === wanted[i]))) return;
    const fix = `Write these in order: ${wanted.map((id) => `<button aria-controls="${id}">`).join(' ')}`;
    add('error', list, '', 'The tablist needs one <button aria-controls="id"> for each tab, in the same order', fix);
  });
  for (const list of elements.filter(isTablist)) {
    if (own(list.parentNode, 'tabs')) continue;
    const lost = tabsIn(list).some((tab) => {
      const panel = ids.get(attr(tab, 'aria-controls'));
      return panel && own(panel.parentNode, 'tabs');
    });
    if (lost) add('error', list, '', 'This tablist is outside the element with ag-tabs, so its buttons do nothing', 'Make it a direct child of that element');
  }

  each('steps', (el, source) => {
    const panels = panelsOf(el);
    declare(source.trim(), 1);
    limits.set(source.trim(), [1, panels.length]);
  });

  /** Checks a control the page wrote for ag-filter. Its values must be ones the column has. */
  const checkFilterControl = (name, values) => {
    const typed = controls.get(name).some((el) => el.tagName === 'textarea' || (el.tagName === 'input' && !/^(radio|hidden)$/i.test(attr(el, 'type') ?? '')));
    if (typed || typeof state.get(name) !== 'string') throw new Error(`The control for "${name}" must be a select, radio buttons or a hidden input that holds text`);
    const offered = choices.get(name) ?? [state.get(name)];
    const wrong = offered.find((value) => !values.includes(value));
    if (wrong !== undefined) throw new Error(`The control for "${name}" offers "${wrong}", which is not in this column. Values: ${[...new Set(values)].filter(Boolean).join(', ')}`);
    if (choices.has(name) && !offered.includes('')) throw new Error(`The control for "${name}" cannot show every row. Add an option with value=""`);
    if (!choices.has(name)) choices.set(name, values);
  };

  each('table', (el, source, attribute) => {
    const options = tableOptions(source);
    const search = attr(el, 'id') && elements.find((node) => node.tagName === 'input' && attr(node, 'aria-controls')?.split(/\s+/).includes(attr(el, 'id')));
    if (search && !options.includes('search')) add('error', search, 'aria-controls', `This input does nothing, because ${attribute} does not include "search"`, `Add "search" to ${attribute}`);
    const parts = (tag) => elementsIn(el).filter((child) => child.tagName === tag);
    const rowsOf = (part) => elementsIn(part).filter((row) => row.tagName === 'tr');
    const [head] = parts('thead');
    const [body, ...others] = parts('tbody');
    if (el.tagName !== 'table' || !head || !body || others.length || rowsOf(head).length !== 1) {
      throw new Error('ag-table needs a <table> with one <thead> row and one <tbody>');
    }
    const headers = elementsIn(rowsOf(head)[0]);
    const rows = rowsOf(body);
    const merged = [...headers, ...rows.flatMap(elementsIn)].find((cell) => attr(cell, 'colspan') ?? attr(cell, 'rowspan'));
    if (merged) throw new Error('ag-table does not support merged cells');
    for (const row of rows) {
      const { length } = elementsIn(row);
      if (length !== headers.length) add('error', row, '', `This row has ${length} cells, but the table has ${headers.length} columns`);
    }
    headers.forEach((header, column) => {
      const cells = rows.map((row) => elementsIn(row)[column]).filter(Boolean);
      const filter = own(header, 'filter');
      if (filter) {
        try {
          const name = filter.value.trim();
          const values = ['', ...cells.map((cell) => squash(textOf(cell)))];
          if (controls.has(name)) checkFilterControl(name, values);
          else {
            declare(name, '');
            choices.set(name, values);
          }
        } catch (error) {
          add('error', header, filter.name, `${filter.name}: ${error.message}`);
        }
      }
      if (!options.includes('sort')) return;
      const texts = cells.map((cell) => own(cell, 'value')?.value ?? squash(textOf(cell)));
      const filled = texts.filter((text) => !isBlank(text));
      const title = squash(textOf(header));
      if (asNumbers(texts) || !filled.length) return;
      if (filled.some((text) => /^\d{1,2}[/.]\d{1,2}([/.]\d{2,4})?$/.test(text))) {
        add('warning', header, '', `The dates in "${title}" would sort as text`, 'Add ag-value="YYYY-MM-DD" to each cell');
      } else if (filled.some((text) => /\d.*(±|\+\/-|×\s*10)/.test(text))) {
        add('warning', header, '', `Some values in "${title}" cannot be read as numbers in one unit, so the column would sort as text`, 'Add ag-value to each cell with the main number in one unit');
      } else if (filled.every((text) => /^[^\d]{0,4}[-−]?[\d,.]+\s*\D{0,6}$/.test(text))) {
        add('warning', header, '', `The numbers in "${title}" use different units and would sort as text`, 'Add ag-value to each cell with the number in one unit');
      }
    });
    if (!options.length && !headers.some((header) => own(header, 'filter'))) {
      add('warning', el, attribute, `${attribute} is empty, so it does nothing`, 'Use "sort" or "search", or add ag-filter to a <th>');
    }
  });

  each('filter', (el, source, attribute) => {
    const table = closest(el, (node) => node.tagName === 'table');
    if (el.tagName !== 'th' || !table || !own(table, 'table')) throw new Error(`${attribute} only works on a <th> inside a table with ag-table`);
  });
  each('value', (el, source, attribute) => {
    const table = closest(el, (node) => node.tagName === 'table');
    if (!['td', 'th'].includes(el.tagName) || !table || !own(table, 'table')) throw new Error(`${attribute} only works on a cell inside a table with ag-table`);
  });

  each('let', (el, source) => parseAssignments(source).forEach(({ name, tree }) => state.derive(name, tree)));
  each('let', (el, source) => {
    let list;
    try {
      list = parseAssignments(source);
    } catch {
      return; // Already reported above.
    }
    for (const { tree } of list) compute(tree);
  });

  // Other tools' ways of using a variable, which the library ignores.
  const isVariable = (name) => state.values.has(name) || state.derived.has(name);
  const scripts = elements.filter((el) => el.tagName === 'script').map(textOf).join('\n');
  for (const el of elements) {
    for (const { name: event, value } of el.attrs.filter(({ name }) => /^on[a-z]+$/.test(name))) {
      const code = value.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, "''");
      const changed = [...code.matchAll(/(?<![\w$.])([A-Za-z_]\w*)\s*(?:=(?![=>])|\+\+|--|(?:[-+*/%]|\*\*)=)/g)].map(([, name]) => name);
      // A script on the page may have its own variable with the same name.
      const name = changed.find((each) => isVariable(each) && !new RegExp(`\\b(?:var|let|const)\\s+${each}\\b`).test(`${scripts}\n${code}`));
      if (name) add('warning', el, event, `${event} does not change the AglaeaJS variable "${name}"`, `Use <button ag-set="${name} = ...">`);
    }
    if (/^(script|style|template|textarea|title)$/.test(el.tagName) || closest(el, (node) => /^(code|pre)$/.test(node.tagName))) continue;
    for (const node of children(el).filter(({ nodeName }) => nodeName === '#text')) {
      for (const [whole, source] of node.value.matchAll(/\{\{([^{}]+)\}\}/g)) {
        const code = source.trim();
        if (![...code.matchAll(/(?<![\w$.])[A-Za-z_]\w*/g)].some(([name]) => isVariable(name))) continue;
        add('warning', el, '', `"${whole}" is shown as it is, because AglaeaJS does not use {{ }}`, `Use <span ag-text="${code}"> with the starting result inside`);
      }
    }
  }

  each('format', (el, source, attribute) => {
    parseFormat(source);
    if (!own(el, 'text')) add('error', el, attribute, `${attribute} has no effect without ag-text`);
  });

  each('text', (el, source, attribute) => {
    if (children(el).some((child) => child.tagName)) {
      throw new Error('This element contains other elements, which ag-text would remove');
    }
    const value = compute(parseExpression(source));
    let options;
    try {
      options = parseFormat(own(el, 'format')?.value);
    } catch {
      return; // Reported by the ag-format check.
    }
    const locale = attr(closest(el, (node) => attr(node, 'lang')) ?? el, 'lang');
    const expected = squash(formatValue(value, options, locale));
    const actual = squash(textOf(el));
    if (actual !== expected) {
      add('warning', el, attribute, `The text without scripts is "${actual}", but the starting value is "${expected}"`, `Write "${expected}" inside the element`);
    }
  });

  each('show', (el, source, attribute) => {
    const visible = !!compute(parseExpression(source));
    const hidden = attr(el, 'hidden') !== undefined;
    if (visible === hidden) {
      add('warning', el, attribute, `The condition starts ${visible ? 'true' : 'false'}, but the element is ${hidden ? 'hidden' : 'visible'} without scripts`, `${hidden ? 'Remove' : 'Add'} the hidden attribute`);
    }
  });

  // The library shows and hides with attributes. A class or style that hides the element stays, so it never appears.
  const checkHidden = (el) => {
    let changes = [];
    try {
      changes = parseAttributes(own(el, 'attr')?.value ?? '').map(({ name }) => name);
    } catch {
      // Empty, or reported by the ag-attr check.
    }
    const classes = (attr(el, 'class') ?? '').split(/\s+/);
    const hides = classes.find((name) => /^(hidden|d-none)$/.test(name));
    // "hidden md:block" and "d-none d-md-block" only hide on some screens.
    const shows = classes.some((name) => /(:|^d-\w+-)(block|flex|grid|inline|contents|flow-root|table|list-item)/.test(name));
    const fix = own(el, 'show') ? 'Use the hidden attribute instead' : 'Remove it; the library hides closed panels itself';
    if (hides && !shows && !changes.includes('class')) add('error', el, 'class', `class="${hides}" keeps this hidden, so it never appears`, fix);
    if (/(^|;)\s*display\s*:\s*none/i.test(attr(el, 'style') ?? '')) add('error', el, 'style', 'display: none keeps this hidden, so it never appears', fix);
  };
  each('show', checkHidden);
  for (const name of ['tabs', 'steps']) each(name, (el) => elementsIn(el).filter((panel) => !own(panel, 'show')).forEach(checkHidden));

  each('attr', (el, source, attribute) => {
    for (const { name, tree } of parseAttributes(source)) {
      const value = compute(tree);
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`"${name}" is not a finite number`);
      if (name.startsWith('--')) {
        const expected = cssValue(name, value);
        const written = (attr(el, 'style') ?? '').split(';').map((part) => part.split(/:([^]*)/)).find(([key]) => key.trim() === name)?.[1].trim();
        if (written === undefined || (written !== expected && !(typeof value === 'number' && written && Number(written) === Number(expected)))) {
          add('warning', el, attribute, `"${name}" without scripts does not match its starting value`, `Write style="${name}: ${expected}"`);
        }
        continue;
      }
      const actual = attr(el, name) ?? attr(el, name.toLowerCase());
      const flag = typeof value === 'boolean' && !name.startsWith('aria-');
      const same = flag ? (actual !== undefined) === value : actual !== undefined && (actual === plain(value) || (typeof value === 'number' && Number(actual) === +plain(value)));
      if (!same) {
        const fix = flag ? `${value ? 'Add' : 'Remove'} ${name}` : `Write ${name}="${plain(value)}"`;
        add('warning', el, attribute, `"${name}" without scripts does not match its starting value`, fix);
      }
    }
  });

  const needsButton = (el, attribute) => {
    if (el.tagName === 'button') return;
    const isPageLink = el.tagName === 'a' && attr(el, 'href')?.startsWith('#');
    const fix = isPageLink
      ? `Remove ${attribute}; a link to the id of a tab or step already opens it. For anything else use <button>`
      : 'Use <button> so keyboards can reach it';
    add('error', el, attribute, `${attribute} only works on a <button>`, fix);
  };

  each('set', (el, source, attribute) => {
    needsButton(el, attribute);
    const before = new Map(state.values);
    try {
      for (const { name, tree } of parseAssignments(source)) {
        const type = infer(tree, typeOf);
        const value = evaluate(tree, state.get);
        if (state.values.has(name) && type !== 'any' && type !== typeof state.values.get(name)) {
          throw new Error(`"${name}" is a ${typeof state.values.get(name)}, cannot set it to a ${type}`);
        }
        state.set(name, value);
        if (choices.has(name) && !choices.get(name).includes(value)) {
          throw new Error(`"${name}" has no option "${value}". Options: ${choices.get(name).filter((option) => option !== '').join(', ')}`);
        }
        const [first, last] = limits.get(name) ?? [];
        // Buttons that move by a number of steps stop at both ends by themselves.
        if ((value < first || value > last) && !moveOf(source, name)) throw new Error(`"${name}" goes from ${first} to ${last}, cannot set it to ${value}`);
        const range = controls.get(name)?.find((c) => c.tagName === 'input' && attr(c, 'type') === 'range');
        const min = Number(attr(range ?? el, 'min') ?? 0);
        const max = Number(attr(range ?? el, 'max') ?? 100);
        if (range && (value < min || value > max)) throw new Error(`"${name}" goes from ${min} to ${max}, cannot set it to ${value}`);
      }
    } finally {
      for (const [name, value] of before) state.values.set(name, value);
    }
  });

  each('copy', (el, source, attribute) => {
    needsButton(el, attribute);
    const names = source.trim().split(/[\s,]+/).filter(Boolean);
    if (names.some((name) => name.startsWith('#'))) {
      if (names.length > 1) throw new Error('Copy either one #id or a list of variables');
      if (!ids.has(names[0].slice(1))) throw new Error(`No element has the id "${names[0].slice(1)}"`);
      return;
    }
    names.forEach(state.get);
    if (!elements.some((node) => node.tagName === 'title' && textOf(node).trim())) {
      add('warning', el, attribute, 'The copied text starts with the page title, but the page has no <title>');
    }
  });

  return problems.sort((a, b) => a.line - b.line || a.column - b.column);
}
