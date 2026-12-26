import { parse } from 'parse5';
import { squash } from './cells.js';
import { attr, children, elementsIn, own, textOf, walk } from './dom.js';

export const CLAIMS = ['supported', 'refuted', 'open'];

const find = (el, ...tags) => [...walk(el)].find((node) => tags.includes(node.tagName));

/** The id a link inside the page goes to, or undefined for any other element or link. */
export function hrefId(el) {
  const href = el.tagName === 'a' ? attr(el, 'href')?.trim() : undefined;
  if (!/^#./.test(href ?? '') || href.startsWith('#:~:')) return undefined;
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1); // Keep the raw text when it is not valid encoding.
  }
}

/** What a claim rests on: figures and tables inside it, elements it links to, and outside sources. */
export function evidenceOf(claim, ids) {
  const inside = [...walk(claim)];
  const figures = inside.filter((el) => el.tagName === 'figure');
  const loose = inside.filter((el) => el.tagName === 'table' && !figures.some((figure) => [...walk(figure)].includes(el)));
  const found = [...figures, ...loose].map((target) => ({ target }));
  for (const el of inside) {
    const target = ids.get(hrefId(el));
    if (target && target !== claim && !inside.includes(target) && !own(target, 'claim')) found.push({ target });
    else if (el.tagName === 'a' && /^https?:/i.test(attr(el, 'href')?.trim() ?? '')) found.push({ url: attr(el, 'href').trim() });
  }
  return found.filter((item, i) => found.findIndex((other) => other.target === item.target && other.url === item.url) === i);
}

/** The caption of a figure or table, '' when it is missing, or undefined for elements that take none. */
export function captionOf(el) {
  if (el.tagName !== 'figure' && el.tagName !== 'table') return undefined;
  let caption = find(el, 'figcaption', 'caption');
  for (let node = el.parentNode; !caption && node?.tagName; node = node.parentNode) {
    if (node.tagName === 'figure') caption = find(node, 'figcaption');
  }
  return caption ? squash(textOf(caption)) : '';
}

/** The rows of a table, or of the tables in a figure, so their numbers can be compared with the claim. */
const rowsOf = (el) =>
  captionOf(el) === undefined ? [] : [...walk(el)].filter((row) => row.tagName === 'tr').map((row) => elementsIn(row).map((cell) => squash(textOf(cell))).join(' | '));

/** Lists each claim next to its evidence, so that a person or an agent can compare them. */
export function claims(html) {
  const elements = [...walk(parse(html, { sourceCodeLocationInfo: true }))];
  const ids = new Map(elements.filter((el) => attr(el, 'id') !== undefined).map((el) => [attr(el, 'id'), el]));
  return elements.filter((el) => own(el, 'claim')).map((el) => ({
    line: el.sourceCodeLocation?.startLine ?? 1,
    status: own(el, 'claim').value.trim(),
    text: squash(children(el).map(textOf).join(' ')),
    evidence: evidenceOf(el, ids).map(({ target, url }) => {
      if (url) return { url };
      const id = attr(target, 'id');
      const rows = rowsOf(target);
      return {
        line: target.sourceCodeLocation?.startLine ?? 1,
        ...(id && { id }),
        text: captionOf(target) ?? squash(textOf(target)).slice(0, 200),
        ...(rows.length && { rows }),
      };
    }),
  }));
}
