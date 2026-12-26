// Helpers for reading parse5 trees.

export const children = (node) => node.childNodes ?? [];
export const elementsIn = (node) => children(node).filter((child) => child.tagName);
export const textOf = (node) => (node.nodeName === '#text' ? node.value : children(node).map(textOf).join(''));

export function* walk(node) {
  for (const child of children(node)) {
    if (child.tagName) yield child;
    yield* walk(child);
  }
}

export const attr = (el, name) => el.attrs.find((a) => a.name === name)?.value;
export const closest = (el, test) => {
  for (let node = el; node?.tagName; node = node.parentNode) if (test(node)) return node;
};

/** Finds an ag-* attribute in its short or data- form. */
export const own = (el, name) => el.attrs.find((a) => a.name === `ag-${name}` || a.name === `data-ag-${name}`);
