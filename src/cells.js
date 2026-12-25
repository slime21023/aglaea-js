// Table rules shared by the runtime and the checker.

export const squash = (text) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
export const isBlank = (text) => /^(|[-–—]|n\/a)$/i.test(text);

const NUMBER = /^([^\d.+\-−]*)([+\-−]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:e[+\-−]?\d+)?)(\D*)$/i;
const DETAIL = /\s*[(（[][^)）\]]*\d[^)）\]]*[)）\]]/g;
const ERROR = /(\d)\s*(\D*?)\s*(?:±|\+\/-)\s*[\d.,]+\s*(\D*)$/;

/** Drops an error margin or a range in brackets: "12.4 ± 0.8 ms" and "12.4 (11.6–13.2) ms" both become "12.4 ms". */
const mainValue = (text) => text.replace(DETAIL, '').replace(ERROR, (_, digit, before, after) => `${digit} ${before || after}`).trim();

/**
 * Reads a column as numbers when every cell is one number with the same unit,
 * such as "NT$1,200", "35%", "12 ms" or "12.4 ± 0.8 ms". Returns null for text columns.
 */
export function asNumbers(texts) {
  let unit;
  const numbers = [];
  for (const text of texts) {
    if (isBlank(text)) {
      numbers.push(null);
      continue;
    }
    const [, before, digits, after] = NUMBER.exec(mainValue(text)) ?? [];
    if (digits === undefined) return null;
    const own = `${before.trim()}|${after.trim()}`;
    unit ??= own;
    if (own !== unit) return null;
    numbers.push(Number(digits.replace(/,/g, '').replace(/−/g, '-')));
  }
  return unit === undefined ? null : numbers;
}

/** Reads the words of ag-table. */
export function tableOptions(source) {
  const options = source.trim().split(/\s+/).filter(Boolean);
  const wrong = options.find((option) => !['sort', 'search', 'stack'].includes(option));
  if (wrong) throw new Error(`Unknown option "${wrong}". Use "sort", "search" and "stack"; add ag-filter to a <th> to filter`);
  return options;
}
