import { parse } from 'parse5';

/** Replaces the <script src="...aglaea..."> tag with the library itself. */
export function inline(html, library) {
  const found = [];
  const visit = (node) => {
    const src = node.tagName === 'script' && node.attrs.find(({ name }) => name === 'src')?.value;
    if (src && /aglaea[^/]*\.js([?#].*)?$/i.test(src)) found.push(node.sourceCodeLocation);
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parse(html, { sourceCodeLocationInfo: true }));
  if (found.length !== 1) {
    throw new Error(found.length ? 'The page loads AglaeaJS more than once' : 'No <script src="aglaea.min.js"> found to replace');
  }
  const [{ startOffset, endOffset }] = found;
  return `${html.slice(0, startOffset)}<script>${library.trim()}</script>${html.slice(endOffset)}`;
}
