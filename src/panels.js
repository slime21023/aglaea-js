import { isName } from './expr.js';

/** Creates an element with properties and attributes. */
export function make(tag, text, attributes = {}) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (tag === 'button') el.type = 'button';
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  return el;
}

function prepare(el, source) {
  const name = source.trim();
  if (!isName(name)) throw new Error(`"${name}" is not a valid variable name`);
  const panels = [...el.children];
  if (panels.length < 2) throw new Error('This needs at least two child elements');
  return { name, panels };
}

// Panels are hidden with an attribute that only applies on screen, so they all print.
const show = (panels, isOpen) => panels.forEach((panel, i) => panel.toggleAttribute('aglaea-off', !isOpen(panel, i)));

export function bindPanels(el, source, { state, get, set, live, labels }) {
  const { name, panels } = prepare(el, source);
  const titles = panels.map((panel) => {
    const title = panel.getAttribute('aria-label') ?? panel.querySelector('h1,h2,h3,h4,h5,h6')?.textContent.trim();
    if (!panel.id || !title) throw new Error('Each tab needs an id and a heading or aria-label');
    return title;
  });
  state.declare(name, panels[0].id);
  labels.set(name, el.getAttribute('aria-label'));

  const list = make('div', '', { role: 'tablist', 'aglaea-ui': '' });
  if (el.hasAttribute('aria-label')) list.setAttribute('aria-label', el.getAttribute('aria-label'));
  const tabs = panels.map((panel, i) => {
    const tab = make('button', titles[i], { role: 'tab', id: `${panel.id}-tab`, 'aria-controls': panel.id });
    tab.addEventListener('click', () => set(name, panel.id));
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    return tab;
  });
  list.append(...tabs);
  list.addEventListener('keydown', ({ key }) => {
    const now = panels.findIndex((panel) => panel.id === get(name));
    const last = tabs.length - 1;
    const to = { ArrowRight: now === last ? 0 : now + 1, ArrowLeft: now ? now - 1 : last, Home: 0, End: last }[key];
    if (to === undefined) return;
    set(name, panels[to].id);
    tabs[to].focus();
  });
  el.prepend(list);

  live(el, 'tabs', () => {
    const value = get(name);
    if (!panels.some((panel) => panel.id === value)) throw new Error(`"${name}" has no tab "${value}"`);
    show(panels, (panel) => panel.id === value);
    tabs.forEach((tab, i) => {
      const selected = panels[i].id === value;
      tab.setAttribute('aria-selected', selected);
      tab.tabIndex = selected ? 0 : -1;
    });
  });
  panels.forEach((panel) => openers.set(panel, () => [name, panel.id]));
}

export function bindSteps(el, source, { state, get, set, live, labels, words }) {
  const { name, panels } = prepare(el, source);
  state.declare(name, 1);
  labels.set(name, el.getAttribute('aria-label'));

  const bar = make('div', '', { 'aglaea-ui': '' });
  const count = make('span', '', { role: 'status' });
  const move = (text, by) => {
    const button = make('button', text);
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') !== 'true') set(name, get(name) + by);
    });
    return button;
  };
  const back = move(words.previous, -1);
  const next = move(words.next, 1);
  bar.append(back, count, next);
  el.after(bar);

  // Hidden items do not count, so number the list items explicitly.
  if (el.tagName === 'OL') panels.forEach((panel, i) => (panel.value = i + 1));

  live(el, 'steps', () => {
    const value = get(name);
    if (!panels[value - 1]) throw new Error(`"${name}" goes from 1 to ${panels.length}, got ${value}`);
    show(panels, (_, i) => i + 1 === value);
    count.textContent = `${value} / ${panels.length}`;
    // aria-disabled keeps keyboard focus on the button at either end.
    back.setAttribute('aria-disabled', value === 1);
    next.setAttribute('aria-disabled', value === panels.length);
  });
  panels.forEach((panel, i) => openers.set(panel, () => [name, i + 1]));
}

const openers = new Map();

/** Opens every panel around the element named in the address, so links into closed panels work. */
export function openTarget(set) {
  let id = location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Keep the raw text when it is not valid encoding.
  }
  const target = id && document.getElementById(id);
  if (!target) return;
  let found = false;
  for (let el = target; el; el = el.parentElement) {
    const open = openers.get(el);
    if (open) {
      set(...open());
      found = true;
    }
  }
  if (found) queueMicrotask(() => target.scrollIntoView());
}
