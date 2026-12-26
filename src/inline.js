import { posix } from 'node:path';
import { parse } from 'parse5';

const TYPES = {
  avif: 'image/avif', gif: 'image/gif', jpeg: 'image/jpeg', jpg: 'image/jpeg', otf: 'font/otf', png: 'image/png',
  svg: 'image/svg+xml', ttf: 'font/ttf', webp: 'image/webp', woff: 'font/woff', woff2: 'font/woff2',
};
const URLS = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/gi;
const COMMENTS = /\/\*[^]*?\*\//g;

const attr = (el, name) => el.attrs.find((a) => a.name === name)?.value;
const textOf = (el) => el.childNodes.map(({ value }) => value ?? '').join('');
const relOf = (el) => (attr(el, 'rel') ?? '').toLowerCase().split(/\s+/);

function elementsIn(html) {
  const found = [];
  const visit = (node) => {
    if (node.tagName) found.push(node);
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parse(html, { sourceCodeLocationInfo: true }));
  return found;
}

/** Returns the path of a file next to the page, or undefined for data, #ids and other sites. */
function localPath(address = '') {
  if (!address || /^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(address)) return undefined;
  const path = address.replace(/[?#].*$/, '');
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Puts the images and fonts that a stylesheet uses into it. Files it cannot read stay as they are. */
function embedFiles(css, folder, readFile) {
  return css.replace(URLS, (whole, a, b, c) => {
    const path = localPath(a ?? b ?? c);
    const type = TYPES[path && posix.extname(path).slice(1).toLowerCase()];
    if (!type) return whole;
    try {
      return `url("data:${type};base64,${readFile(posix.join(folder, path)).toString('base64')}")`;
    } catch {
      return whole;
    }
  });
}

function styleFor(link, readFile) {
  const href = attr(link, 'href');
  const path = localPath(href);
  if (!path || !relOf(link).includes('stylesheet') || relOf(link).includes('alternate')) return undefined;
  if (!/\.css$/i.test(path)) throw new Error(`The stylesheet "${href}" is not a .css file`);
  let css;
  try {
    css = readFile(path).toString('utf8');
  } catch (error) {
    throw new Error(`Cannot read the stylesheet "${href}": ${error.message}`);
  }
  css = css.replace(/^\uFEFF/, '').replace(/^@charset [^;]*;/i, '');
  css = embedFiles(css, posix.dirname(path), readFile).replace(/<\/(?=style)/gi, '<\\/');
  const media = attr(link, 'media');
  return `<style${media ? ` media="${media.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : ''}>${css.trim()}</style>`;
}

/**
 * Replaces the <script src="...aglaea..."> tag with the library itself, and stylesheets next to the page with their contents.
 * `readFile` returns the contents of a path relative to the page.
 */
export function inline(html, library, readFile) {
  const changes = [];
  let scripts = 0;
  for (const el of elementsIn(html)) {
    let text;
    if (el.tagName === 'script' && /aglaea[^/]*\.js([?#].*)?$/i.test(attr(el, 'src') ?? '')) {
      scripts++;
      text = `<script>${library.trim()}</script>`;
    } else if (el.tagName === 'link' && readFile) text = styleFor(el, readFile);
    if (text !== undefined) changes.push({ ...el.sourceCodeLocation, text });
  }
  if (scripts !== 1) {
    throw new Error(scripts ? 'The page loads AglaeaJS more than once' : 'No <script src="aglaea.min.js"> found to replace');
  }
  // From the end, so that earlier positions stay right.
  return changes
    .sort((a, b) => b.startOffset - a.startOffset)
    .reduce((page, { startOffset, endOffset, text }) => page.slice(0, startOffset) + text + page.slice(endOffset), html);
}

/** Tells whether an address is the Tailwind script that makes styles in the browser. */
export const isTailwindScript = (address) => /@tailwindcss\/browser|cdn\.tailwindcss\.com/i.test(address);

/** Lists what a page still loads from elsewhere, so it is not one complete file yet. */
export function outside(html) {
  const found = [];
  for (const el of elementsIn(html)) {
    if (el.tagName === 'link' && relOf(el).some((rel) => /^(stylesheet|icon|preload|modulepreload)$/.test(rel))) found.push(attr(el, 'href'));
    if (/^(script|img|source|video|audio|iframe|embed|track)$/.test(el.tagName)) found.push(attr(el, 'src'));
    if (el.tagName === 'style') {
      const css = textOf(el).replace(COMMENTS, '');
      found.push(...[...css.matchAll(URLS)].map(([, a, b, c]) => a ?? b ?? c));
      found.push(...[...css.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi)].map(([, a, b]) => a ?? b));
    }
  }
  return [...new Set(found.filter((address) => address && !/^(data:|blob:|about:|#)/i.test(address)))];
}
