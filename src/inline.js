import { parse } from 'parse5';

/** Replaces the tags that load AglaeaJS and its stylesheet with their contents. */
export function inline(html, library, look) {
  const scripts = [];
  const links = [];
  const visit = (node) => {
    const attr = (name) => node.attrs?.find((a) => a.name === name)?.value ?? '';
    if (node.tagName === 'script' && /aglaea[^/]*\.js([?#].*)?$/i.test(attr('src'))) scripts.push(node);
    if (node.tagName === 'link' && /aglaea[^/]*\.css([?#].*)?$/i.test(attr('href'))) links.push(node);
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(parse(html, { sourceCodeLocationInfo: true }));
  if (scripts.length > 1) throw new Error('The page loads AglaeaJS more than once');
  if (links.length > 1) throw new Error('The page loads the AglaeaJS stylesheet more than once');
  if (!scripts.length && !links.length) throw new Error('No <script src="aglaea.min.js"> found to replace');

  const parts = [
    ...scripts.map((node) => [node.sourceCodeLocation, `<script>${library.trim()}</script>`]),
    ...links.map((node) => [node.sourceCodeLocation, `<style>${look.trim()}</style>`]),
  ];
  // From the end, so earlier positions stay valid.
  return parts
    .sort(([a], [b]) => b.startOffset - a.startOffset)
    .reduce((text, [place, code]) => text.slice(0, place.startOffset) + code + text.slice(place.endOffset), html);
}
