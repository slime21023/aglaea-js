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

/**
 * Lets the browser's page search find a closed panel, where hidden="until-found" works.
 * Older browsers, and pages that restyle [hidden], keep display: none instead.
 */
function searchable(panel, open) {
  if (!('onbeforematch' in panel) || panel.matches('[hidden],[ag-show],[data-ag-show]')) return false;
  panel.setAttribute('hidden', 'until-found');
  const works = getComputedStyle(panel).display !== 'none';
  panel.removeAttribute('hidden');
  if (works) panel.addEventListener('beforematch', open);
  return works;
}

/** Puts the open tab in the address, so reloading or sharing the page keeps it. */
function remember(id) {
  const url = new URL(location.href);
  url.hash = id;
  try {
    history.replaceState(history.state, '', url);
  } catch {
    // Embedded pages may not be allowed to change their address.
  }
}

export function bindPanels(el, source, { state, get, set, live, labels }) {
  const { name, panels } = prepare(el, source);
  const titles = panels.map((panel) => {
    const heading = panel.querySelector('h1,h2,h3,h4,h5,h6');
    const title = panel.getAttribute('aria-label') ?? heading?.textContent.trim();
    if (!panel.id || !title) throw new Error('Each tab needs an id and a heading or aria-label');
    // The tab already shows this heading, so mark it for pages that want to hide it on screen.
    if (heading === panel.firstElementChild && heading?.textContent.trim() === title) heading.setAttribute('aglaea-title', '');
    return title;
  });
  state.declare(name, panels[0].id);
  labels.set(name, el.getAttribute('aria-label'));

  const choose = (i) => {
    set(name, panels[i].id);
    remember(panels[i].id);
  };
  const list = make('div', '', { role: 'tablist', 'aglaea-ui': 'tabs' });
  if (el.hasAttribute('aria-label')) list.setAttribute('aria-label', el.getAttribute('aria-label'));
  const tabs = panels.map((panel, i) => {
    const tab = make('button', titles[i], { role: 'tab', id: `${panel.id}-tab`, 'aria-controls': panel.id });
    tab.addEventListener('click', () => choose(i));
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    return tab;
  });
  list.append(...tabs.flatMap((tab) => [tab, ' ']));
  list.addEventListener('keydown', ({ key }) => {
    const now = panels.findIndex((panel) => panel.id === get(name));
    const last = tabs.length - 1;
    const to = { ArrowRight: now === last ? 0 : now + 1, ArrowLeft: now ? now - 1 : last, Home: 0, End: last }[key];
    if (to === undefined) return;
    choose(to);
    tabs[to].focus();
  });
  el.prepend(list);
  const findable = new Set(panels.filter((panel) => searchable(panel, () => set(name, panel.id))));
  let shown;

  live(el, 'tabs', () => {
    const value = get(name);
    if (!panels.some((panel) => panel.id === value)) throw new Error(`"${name}" has no tab "${value}"`);
    show(panels, (panel) => panel.id === value);
    tabs.forEach((tab, i) => {
      const selected = panels[i].id === value;
      tab.setAttribute('aria-selected', selected);
      tab.tabIndex = selected ? 0 : -1;
      if (!findable.has(panels[i])) return;
      if (selected) panels[i].removeAttribute('hidden');
      else panels[i].setAttribute('hidden', 'until-found');
    });
    if (value === shown) return;
    shown = value;
    // When the tabs scroll sideways, bring the open one into view without moving the page.
    const tab = tabs.find((_, i) => panels[i].id === value).getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right) list.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
  });
  panels.forEach((panel) => {
    onOpen(panel, () => {
      set(name, panel.id);
      return list;
    });
  });
}

export function bindSteps(el, source, { state, get, set, live, labels, words }) {
  const { name, panels } = prepare(el, source);
  state.declare(name, 1);
  labels.set(name, el.getAttribute('aria-label'));

  const bar = make('div', '', { 'aglaea-ui': 'steps' });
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
  bar.append(back, ' ', count, ' ', next);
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
  panels.forEach((panel, i) => onOpen(panel, () => set(name, i + 1)));
}

const openers = new Map();

/** Adds what to do when a link leads to an element or into it. May return what to scroll to instead. */
export function onOpen(el, open) {
  openers.set(el, [...(openers.get(el) ?? []), open]);
}

/** Opens everything around the element named in the address, so links into closed panels work. */
export function openTarget() {
  let id = location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Keep the raw text when it is not valid encoding.
  }
  const target = id && document.getElementById(id);
  if (!target) return;
  let place;
  for (let el = target; el; el = el.parentElement) {
    if (!openers.has(el)) continue;
    const instead = openers.get(el).map((open) => open()).find(Boolean);
    // A link to a whole tab shows its tab buttons too.
    place ??= (el === target && instead) || target;
  }
  if (place) queueMicrotask(() => place.scrollIntoView());
}
