import { evaluate, isName, parseAssignments, parseAttributes, parseExpression } from './expr.js';
import { formatValue, parseFormat, plain } from './format.js';
import { createState } from './state.js';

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

  let start;
  if (kind === 'checkbox') start = el.defaultChecked;
  else if (el.tagName === 'SELECT') start = convert(([...el.options].find((o) => o.defaultSelected) ?? el.options[0])?.value ?? '');
  else start = el.defaultValue === '' ? read() : convert(el.defaultValue);

  if (kind === 'radio') {
    if (el.defaultChecked) state.declare(name, read(), read());
    else if (!document.querySelector(`input[type=radio][ag-var="${name}"][checked],input[type=radio][data-ag-var="${name}"][checked]`)) {
      throw new Error(`One radio button for "${name}" needs the checked attribute`);
    }
  } else state.declare(name, read(), start);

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

function bindAttributes(el, source) {
  const list = parseAttributes(source);
  live(el, 'attr', () => {
    for (const { name, tree } of list) {
      const value = evaluate(tree, get);
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`"${name}" is not a finite number`);
      if (typeof value === 'boolean' && !name.startsWith('aria-')) el.toggleAttribute(name, value);
      else el.setAttribute(name, plain(value));
    }
  });
}

function asButton(el, binding, action) {
  if (el.tagName === 'BUTTON' && !el.hasAttribute('type')) el.type = 'button';
  el.addEventListener('click', async () => {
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
    const text = plain(value);
    const head = `- ${label ? `${label} (${name})` : name}:`;
    if (text.includes('\n')) return `${head}\n${text.replace(/^/gm, '  > ')}`;
    const changed = state.values.has(name) && !Object.is(state.initial.get(name), value);
    return `${head} ${text}${changed ? ` (initial: ${plain(state.initial.get(name))})` : ''}`;
  });
  return `# ${document.title || 'Report'}\n\n${lines.join('\n')}\n`;
}

function bindCopy(el, source) {
  const names = source.trim().split(/[\s,]+/).filter(Boolean);
  let box;
  asButton(el, 'copy', async () => {
    const text = summary(names.length ? names : [...state.values.keys()]);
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
  sheet.replaceSync(`
[ag-show][hidden],[data-ag-show][hidden]{display:none!important}
@media screen{
[aglaea-error]{outline:2px dashed #c00;outline-offset:2px}
[aglaea-error]::after{content:" ⚠ " attr(aglaea-error);color:#c00;font:12px/1.4 monospace}
}`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

function start() {
  addStyles();
  each('var', (el, name) => bindControl(el, name.trim()));
  each('let', (el, source) => parseAssignments(source).forEach(({ name, tree }) => state.derive(name, tree)));
  each('let', (el, source) => {
    const names = parseAssignments(source).map(({ name }) => name);
    live(el, 'let', () => names.forEach(get));
  });
  each('text', bindText);
  each('show', (el, source) => {
    const tree = parseExpression(source);
    live(el, 'show', () => el.toggleAttribute('hidden', !evaluate(tree, get)));
  });
  each('attr', bindAttributes);
  each('set', (el, source) => {
    const list = parseAssignments(source);
    asButton(el, 'set', () => list.forEach(({ name, tree }) => set(name, evaluate(tree, get))));
  });
  each('copy', bindCopy);
  ready = true;
  flush();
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
