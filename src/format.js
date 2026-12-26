const fail = (message) => {
  throw new Error(message);
};

/** Parses an ag-format value: `number 1`, `percent 0` or `currency TWD 0`. */
export function parseFormat(source) {
  const match = /^(?:(number|percent)|currency\s+([A-Z]{3}))(?:\s+(\d))?$/.exec((source ?? 'number').trim());
  if (!match) fail(`Unknown ag-format "${source}". Use "number 1", "percent 0" or "currency TWD 0"`);
  const [, style, currency, digits] = match;
  const options = currency ? { style: 'currency', currency } : { style: style === 'percent' ? 'percent' : 'decimal' };
  if (digits !== undefined) options.minimumFractionDigits = options.maximumFractionDigits = +digits;
  else if (style === 'number') options.maximumFractionDigits = 2;
  return options;
}

/** Turns a value into the text shown by ag-text. */
export function formatValue(value, options, locale) {
  if (typeof value !== 'number') return String(value);
  return Number.isFinite(value) ? new Intl.NumberFormat(locale || undefined, options).format(value) : '—';
}

/** Checks a value for a CSS variable set by ag-attr. Text must not make the page load anything. */
export function cssValue(name, value) {
  if (typeof value === 'boolean') fail(`"${name}" needs a number or text, got a boolean`);
  if (/\\|(url|src|image|image-set)\(/i.test(value)) fail(`"${name}" cannot hold a URL`);
  return plain(value);
}

/** Removes floating point noise, so 0.1 + 0.2 becomes 0.3. */
export const plain = (value) => (typeof value === 'number' ? String(+value.toPrecision(12)) : String(value));
