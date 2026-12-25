// Table rules shared by the runtime and the checker.

export const squash = (text) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
export const isBlank = (text) => /^(|[-–—]|n\/a)$/i.test(text);

const NUMBER = /^([^\d.+\-−]*)([+\-−]?(?:\d[\d,]*(?:\.\d+)?|\.\d+))(\D*)$/;

/**
 * Reads a column as numbers when every cell is one number with the same unit,
 * such as "NT$1,200", "35%" or "12 ms". Returns null for text columns.
 */
export function asNumbers(texts) {
  let unit;
  const numbers = [];
  for (const text of texts) {
    if (isBlank(text)) {
      numbers.push(null);
      continue;
    }
    const [, before, digits, after] = NUMBER.exec(text) ?? [];
    if (digits === undefined) return null;
    const own = `${before.trim()}|${after.trim()}`;
    unit ??= own;
    if (own !== unit) return null;
    numbers.push(Number(digits.replace(/,/g, '').replace('−', '-')));
  }
  return unit === undefined ? null : numbers;
}

/** Reads the words of ag-table. */
export function tableOptions(source) {
  const options = source.trim().split(/\s+/).filter(Boolean);
  const wrong = options.find((option) => option !== 'sort' && option !== 'search');
  if (wrong) throw new Error(`Unknown option "${wrong}". Use "sort", "search" or both; add ag-filter to a <th> to filter`);
  return options;
}
