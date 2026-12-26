import { evaluate, isName, namesIn, parseAssignments, parseAttributes, parseExpression } from './expr.js';
import { cssValue, formatValue, parseFormat, plain } from './format.js';
import { bindPanels, bindSteps, onOpen, openTarget } from './panels.js';
import { createState } from './state.js';
import STYLES from './styles.css';
import { bindTable } from './table.js';
import { words } from './words.js';

const state = createState();
const { get } = state;
const updates = new Set();
const controls = [];
let queued = false;
let ready = false;

const attribute = (el, name) => el.getAttribute(`ag-${name}`) ?? el.getAttribute(`data-ag-${name}`);

const errors = new WeakMap();

/** Records or clears one binding's error; an element shows the first of its errors. */
function report(el, binding, error) {
  if (!errors.has(el)) {
    if (!error) return;
    errors.set(el, new Map());
  }
  const found = errors.get(el);
  if (error) {
    if (found.get(binding) === error.message) return;
    found.set(binding, error.message);
    console.error(`[aglaea] ag-${binding}: ${error.message}`, el);
  } else if (!found.delete(binding)) return;
  const [message] = found.values();
  if (message) el.setAttribute('aglaea-error', message);
  else el.removeAttribute('aglaea-error');
}

/** Runs setup for every element with an attribute. One bad element never stops the others. */
function each(name, setup) {
  for (const el of document.querySelectorAll(`[ag-${name}],[data-ag-${name}]`)) {
    try {
      setup(el, attribute(el, name));
    } catch (error) {
      report(el, name, error);
    }
  }
}

/** Keeps an element up to date and clears its error once it works again. */
function live(el, binding, update) {
  updates.add(() => {
    try {
      update();
      report(el, binding);
    } catch (error) {
      report(el, binding, error);
    }
  });
}

function flush() {
  queued = false;
  for (const update of [...updates]) update();
  document.dispatchEvent(new CustomEvent('ag:change'));
}

function set(name, value) {
  if (state.set(name, value) && !queued) {
    queued = true;
    queueMicrotask(flush);
  }
}

function labelOf(el) {
  if (el.type === 'radio') return el.closest('fieldset')?.querySelector('legend')?.textContent.trim();
  const named = el.getAttribute('aria-label');
  if (named || !el.labels?.[0]) return named;
  const copy = el.labels[0].cloneNode(true);
  for (const extra of copy.querySelectorAll('input,select,textarea,output,[ag-text],[data-ag-text]')) extra.remove();
  return copy.textContent.replace(/\s+/g, ' ').trim().replace(/[:：]$/, '');
}

const labels = new Map();

function bindControl(el, name) {
  if (!isName(name)) throw new Error(`"${name}" is not a valid variable name`);
  const kind = el.type;
  if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.multiple || /^(file|password|submit|reset|button|image)$/.test(kind)) {
    throw new Error('ag-var needs an input, select or textarea that holds one value');
  }
  const numeric = kind === 'range' || kind === 'number' || attribute(el, 'type') === 'number';
  const convert = (text) => (numeric ? (text.trim() ? Number(text) : NaN) : text);
  const read = () => (kind === 'checkbox' ? el.checked : convert(el.value));

  if (kind === 'radio') {
    // A group may start unanswered, which leaves its variable empty.
    const group = [...document.querySelectorAll('input[type=radio]')].filter((r) => attribute(r, 'var')?.trim() === name);
    const pick = (test) => convert(group.find(test)?.value ?? '');
    state.declare(name, pick((r) => r.checked), pick((r) => r.defaultChecked));
  } else {
    let start;
    if (kind === 'checkbox') start = el.defaultChecked;
    else if (el.tagName === 'SELECT') start = convert(([...el.options].find((o) => o.defaultSelected) ?? el.options[0])?.value ?? '');
    else start = el.defaultValue === '' ? read() : convert(el.defaultValue);
    state.declare(name, read(), start);
  }

  if (!labels.get(name)) labels.set(name, labelOf(el));
  const sync = () => {
    if (kind !== 'radio' || el.checked) set(name, read());
  };
  el.addEventListener('input', sync);
  el.addEventListener('change', sync);
  controls.push(sync);

  live(el, 'var', () => {
    const value = get(name);
    if (kind === 'checkbox') el.checked = value;
    else if (kind === 'radio') el.checked = Object.is(read(), value);
    else if (!Object.is(read(), value)) {
      el.value = Number.isNaN(value) ? '' : value;
      if (el.tagName === 'SELECT' && el.selectedIndex < 0) throw new Error(`"${name}" has no option "${value}"`);
    }
  });
}

function bindText(el, source) {
  const tree = parseExpression(source);
  const options = parseFormat(attribute(el, 'format'));
  const locale = el.closest('[lang]')?.lang;
  live(el, 'text', () => {
    const text = formatValue(evaluate(tree, get), options, locale);
    if (el.textContent !== text) el.textContent = text;
  });
}

/** Splits the value of ag-copy into names. */
const namesToCopy = (source) => source.trim().split(/[\s,]+/).filter(Boolean);

/** Variables a link must not reset: open tabs and steps, and the answers ag-copy hands over. */
function keptNames() {
  const kept = new Set();
  each('tabs', (el, name) => kept.add(name.trim()));
  each('steps', (el, name) => kept.add(name.trim()));
  each('copy', (el, source) => {
    const names = namesToCopy(source);
    for (const name of names.length ? names : state.values.keys()) kept.add(name);
  });
  return kept;
}

/** Follows ag-let back to the variables a reader can change. */
function sources(tree, seen = new Set()) {
  return namesIn(tree).flatMap((name) => {
    if (seen.has(name)) return [];
    seen.add(name);
    return state.derived.has(name) ? sources(state.derived.get(name), seen) : name;
  });
}

/** Resets as few variables as possible to their starting values, so that the condition holds. Changes nothing if it cannot. */
function reveal(tree) {
  const holds = () => {
    try {
      return !!evaluate(tree, get);
    } catch {
      return false; // The element already shows this error.
    }
  };
  if (holds()) return;
  const kept = keptNames();
  const { values, initial } = state;
  const changed = sources(tree).filter((name) => values.has(name) && !kept.has(name) && !Object.is(values.get(name), initial.get(name)));
  const before = new Map(changed.map((name) => [name, values.get(name)]));
  const reset = new Set();
  for (const name of changed) {
    values.set(name, initial.get(name));
    reset.add(name);
    if (holds()) break;
  }
  const found = holds();
  for (const name of [...reset]) {
    values.set(name, before.get(name));
    if (!found || holds()) reset.delete(name);
    else values.set(name, initial.get(name));
  }
  for (const name of reset) {
    // Put the old value back first, so that set() sees the change and updates the page.
    values.set(name, before.get(name));
    set(name, initial.get(name));
  }
}

function bindShow(el, source) {
  const tree = parseExpression(source);
  live(el, 'show', () => el.toggleAttribute('hidden', !evaluate(tree, get)));
  onOpen(el, () => reveal(tree));
}

function bindAttributes(el, source) {
  const list = parseAttributes(source);
  const written = new Map();
  live(el, 'attr', () => {
    for (const { name, tree } of list) {
      const value = evaluate(tree, get);
      // Readers can change some attributes themselves, such as closing <details>, so only write new results.
      if (written.has(name) && Object.is(written.get(name), value)) continue;
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`"${name}" is not a finite number`);
      if (name.startsWith('--')) el.style.setProperty(name, cssValue(name, value));
      else if (typeof value === 'boolean' && !name.startsWith('aria-')) el.toggleAttribute(name, value);
      else el.setAttribute(name, plain(value));
      written.set(name, value);
    }
  });
}

function asButton(el, binding, action) {
  if (el.tagName === 'BUTTON' && !el.hasAttribute('type')) el.type = 'button';
  el.addEventListener('click', async () => {
    if (el.getAttribute('aria-disabled') === 'true') return;
    try {
      await action();
      report(el, binding);
    } catch (error) {
      report(el, binding, error);
    }
  });
}

function summary(names) {
  const lines = names.map((name) => {
    const label = labels.get(name);
    const value = get(name);
    const text = plain(value) || '(empty)';
    const head = `- ${label ? `${label} (${name})` : name}:`;
    if (text.includes('\n')) return `${head}\n${text.replace(/^/gm, '  > ')}`;
    const changed = state.values.has(name) && !Object.is(state.initial.get(name), value);
    return `${head} ${text}${changed ? ` (initial: ${plain(state.initial.get(name)) || '(empty)'})` : ''}`;
  });
  return `# ${document.title || 'Report'}\n\n${lines.join('\n')}\n`;
}

function bindCopy(el, source) {
  const names = namesToCopy(source);
  const target = names[0]?.startsWith('#') && document.getElementById(names[0].slice(1));
  if (names.some((name) => name.startsWith('#')) && (names.length > 1 || !target)) {
    throw new Error(names.length > 1 ? 'Copy either one #id or a list of variables' : `No element has the id "${names[0].slice(1)}"`);
  }
  let box;
  asButton(el, 'copy', async () => {
    const text = target ? (target.value ?? target.innerText).trimEnd() : summary(names.length ? names : [...state.values.keys()]);
    try {
      await navigator.clipboard.writeText(text);
      box?.remove();
      if (!el.querySelector('[aglaea-done]')) {
        const done = document.createElement('span');
        done.setAttribute('aglaea-done', '');
        done.setAttribute('role', 'status');
        done.textContent = ' ✓';
        el.append(done);
        setTimeout(() => done.remove(), 2000);
      }
    } catch {
      // The clipboard is often blocked inside embedded pages, so offer the text to copy by hand.
      box ??= Object.assign(document.createElement('textarea'), { readOnly: true, rows: 8 });
      box.setAttribute('aria-label', el.textContent.trim());
      box.value = text;
      el.after(box);
      box.focus();
      box.select();
    }
  });
}

function addStyles() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

function start() {
  addStyles();
  each('var', (el, name) => bindControl(el, name.trim()));
  // Before ag-table, which counts the rows that are left.
  each('show', bindShow);
  const tools = { state, get, set, live, labels, attribute, controls, words: words(document.documentElement.lang) };
  each('tabs', (el, source) => bindPanels(el, source, tools));
  each('steps', (el, source) => bindSteps(el, source, tools));
  each('table', (el, source) => bindTable(el, source, tools));
  each('let', (el, source) => parseAssignments(source).forEach(({ name, tree }) => state.derive(name, tree)));
  each('let', (el, source) => {
    const names = parseAssignments(source).map(({ name }) => name);
    live(el, 'let', () => names.forEach(get));
  });
  each('text', bindText);
  each('attr', bindAttributes);
  each('set', (el, source) => {
    const list = parseAssignments(source);
    asButton(el, 'set', () => list.forEach(({ name, tree }) => set(name, evaluate(tree, get))));
  });
  each('copy', bindCopy);
  ready = true;
  openTarget();
  flush();
  addEventListener('hashchange', openTarget);
  // Following the same link again does not change the address, but its target may be closed by now.
  addEventListener('click', ({ target }) => {
    if (target.closest?.('a[href^="#"]')?.hash === location.hash) openTarget();
  });
  // Browsers may restore form values after reload or back navigation.
  addEventListener('pageshow', () => controls.forEach((sync) => sync()));
}

function watch(names, callback) {
  let previous;
  const run = () => {
    try {
      const values = Object.fromEntries(names.map((name) => [name, get(name)]));
      if (previous && names.every((name) => Object.is(previous[name], values[name]))) return;
      previous = values;
      callback(values);
    } catch (error) {
      console.error('[aglaea]', error);
    }
  };
  updates.add(run);
  if (ready) run();
  return () => updates.delete(run);
}

globalThis.Aglaea = { version: __VERSION__, get, set, watch };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
