import { parse } from 'parse5';
import { evaluate, isName, parseAssignments, parseAttributes, parseExpression } from './expr.js';
import { formatValue, parseFormat, plain } from './format.js';
import { createState } from './state.js';

const KNOWN = ['var', 'type', 'let', 'text', 'format', 'show', 'attr', 'set', 'copy'];
const PLANNED = ['tabs', 'steps', 'table', 'note', 'quiz', 'filter', 'value'];
const NO_VALUE = /^(file|password|submit|reset|button|image)$/;

const squash = (text) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const children = (node) => node.childNodes ?? [];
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
      if (PLANNED.includes(short)) add('error', el, name, `${name} is not available in this version`);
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

  const radios = new Map();
  each('var', (el, raw, attribute) => {
    const name = raw.trim();
    if (!isName(name)) throw new Error(`"${name}" is not a valid variable name`);
    const control = readControl(el);
    controls.set(name, [...(controls.get(name) ?? []), el]);
    if (control.kind === 'radio') {
      const group = radios.get(name) ?? { el, attribute, checked: false };
      radios.set(name, group);
      group.checked ||= control.checked;
      choices.set(name, [...(choices.get(name) ?? []), control.value]);
      if (!control.checked) return;
    }
    if (control.options) choices.set(name, control.options);
    if (typeof control.value === 'number' && Number.isNaN(control.value)) {
      add('warning', el, attribute, `"${name}" starts empty, so results that use it show "—"`, 'Give the control a numeric value');
    }
    state.declare(name, control.value);
  });
  for (const [name, { el, attribute, checked }] of radios) {
    if (!checked) add('error', el, attribute, `No radio button for "${name}" is selected`, 'Add checked to one of them');
  }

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

  each('attr', (el, source, attribute) => {
    for (const { name, tree } of parseAttributes(source)) {
      const value = compute(tree);
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`"${name}" is not a finite number`);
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
    if (el.tagName !== 'button') add('error', el, attribute, `${attribute} only works on a <button>`, 'Use <button> so keyboards can reach it');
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
          throw new Error(`"${name}" has no option "${value}". Options: ${choices.get(name).join(', ')}`);
        }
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
    source.trim().split(/[\s,]+/).filter(Boolean).forEach(state.get);
    if (!elements.some((node) => node.tagName === 'title' && textOf(node).trim())) {
      add('warning', el, attribute, 'The copied text starts with the page title, but the page has no <title>');
    }
  });

  return problems.sort((a, b) => a.line - b.line || a.column - b.column);
}
