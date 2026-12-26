# Reference

English · [繁體中文](../zh-TW/reference.md)

Use `ag-*` attributes to make a single-file HTML report interactive without writing JavaScript. First write HTML that reads well with no script, then add the attributes.

## Complete example

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Cost estimate</title>
  <script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.3/dist/aglaea.min.js"></script>
</head>
<body>
<main ag-let="price = plan == 'pro' ? 0.5 : 0.3; cost = users * price">
  <label>Users
    <input type="range" ag-var="users" min="100" max="10000" step="100" value="1000">
    <output ag-text="users">1,000</output>
  </label>
  <label>Plan
    <select ag-var="plan"><option value="basic" selected>Basic</option><option value="pro">Pro</option></select>
  </label>
  <p>Monthly cost: <strong ag-text="cost" ag-format="currency USD 0">$300</strong></p>
  <svg viewBox="0 0 500 20" role="img" aria-label="Monthly cost">
    <rect height="20" width="30" ag-attr="width: cost / 10" />
  </svg>
  <p ag-show="cost > 2000" hidden>This is over the monthly budget.</p>
  <button ag-set="users = 8000; plan = 'pro'">Show a large customer</button>
  <button ag-copy="users plan cost">Copy the result for the agent</button>
</main>
</body>
</html>
```

Always write the full version in the address. For offline use, or places that block outside scripts, see [`inline`](tools.md#inline).

## Attributes

| Attribute | Used on | What it does |
| --- | --- | --- |
| `ag-var="users"` | `input`, `select`, `textarea` | Binds a variable, which starts with the element's value. `range` and `number` give a number, a checkbox gives true or false, and everything else gives text. Add `ag-type="number"` when a `select` or text field should be a number. For state with no visible control, use `<input type="hidden" ag-var="panel" value="a">` and change it with `ag-set`. |
| `ag-let="cost = users * 3; vat = cost * 0.05"` | Any element | Declares read-only calculated variables or constants, available on the whole page. |
| `ag-text="cost"` | Elements that hold only text | Shows a result. Set the format with `ag-format`: `number 1`, `percent 0` or `currency USD 0`, where the last number is the decimal places. Without it, numbers get thousands separators and up to two decimals, so the starting text for 1000 is `1,000`. `percent` multiplies by 100 and adds `%`. |
| `ag-show="cost > 2000"` | Any element | Shows the element only when the condition holds. A link to something inside hidden content resets the variables in the condition to their starting values so that the content appears. Variables listed in `ag-copy` are the reader's answers and are never reset. On rows of an `ag-table`, the row count follows. |
| `ag-attr="width: cost / 10; fill: cost > 2000 ? 'red' : 'green'"` | Any element, including SVG | Updates attributes. It cannot change event handlers, addresses or `style`; to size or colour by value, set a CSS variable as in [Size by value](recipes.md#size-by-value). It writes only when the result changes, so after `open: all` opens every `details`, readers can still close them. |
| `ag-set="users = 8000; plan = 'pro'"` | `button` | Changes variables in order when clicked. |
| `ag-copy="users plan cost"` | `button` | Copies variables, including ones from `ag-let`. Leave it empty to copy every `ag-var`. |
| `ag-copy="#prompt"` | `button` | Copies the text of the element with that id, such as a command or a prompt. |
| `ag-tabs="plan"` | Container | Each direct child is a tab and needs an `id`, which becomes the variable's value. Its first `h1` to `h6` is the tab's label; without a heading, use `aria-label`. The first tab is open at the start. `<a href="#tab-id">` opens a tab, and so does a link to any `id` inside it. |
| `ag-steps="step"` | `ol` or container | Each direct child is a step. The variable counts from 1, and previous and next buttons are added. |
| `ag-table="sort search"` | `table` | Sorting and search; write only the ones you need. The table needs one `thead` row and one `tbody`, with no merged cells. Blank cells and "—" always sort last. |
| `ag-filter="team"` | `th` in such a table | Adds a filter menu. The variable starts as `''`, which means all rows. |
| `ag-value="1536"` | `td` in such a table | Sets the value used for sorting. Only needed when a column mixes units, uses `× 10⁻³`, or has dates that are not `YYYY-MM-DD`. `12.4 ± 0.8 ms` and `12.4 (11.6–13.2) ms` already sort by the main number. |

Every `ag-*` attribute can also be written as `data-ag-*`.

You do not need to write tab buttons, step buttons, search boxes, filter menus or sort buttons. The library adds them and handles the keyboard, ARIA roles and printing. Their text is Chinese when `<html lang>` starts with `zh`, and English otherwise. To use your own markup and classes, see [Controls and styling](controls-and-styling.md).

`ag-tabs`, `ag-steps` and `ag-filter` declare their own variables, so they need no `ag-var`. You can use those variables in `ag-set`, `ag-copy` and expressions.

## Expressions

- Allowed: numbers, `'text'`, `true`, `false`, variables, `+ - * / % **`, `== != < > <= >=`, `&& || !`, `condition ? a : b` and parentheses.
- The only functions are `min max round floor ceil abs sqrt pow log exp`. `round(x)` gives a whole number and `round(x, 2)` keeps two decimals.
- Not allowed: `Math.round()`, `a.b`, `a[0]`, arrow functions or any other JavaScript.
- Types are never converted for comparison. Write `count == 3`, not `count == '3'`.

## Common mistakes

1. **Starting content must be right.** Write the starting result inside `ag-text`, add `hidden` to an `ag-show` that starts false, and give attributes controlled by `ag-attr` their starting value.
2. **`ag-text` replaces all the text in its element.** Keep units outside: `<b ag-text="cost">300</b> dollars`.
3. **Every radio button needs `ag-var` and `value`,** with the same `name`. If none is `checked`, the variable is `''`, meaning not answered yet. Checkboxes are the opposite: give each its own variable.
4. **Variable names use only English letters, digits and underscores,** and cannot start with a digit.
5. **Do not add `hidden` to the contents of tabs or steps.** The library handles it, and without scripts everything stays readable.
6. **Do not hide `ag-show`, tabs or steps with `class="hidden"`, `d-none` or `display: none`.** The library does not remove them, so the content would never appear. For `ag-show`, use the `hidden` attribute.
7. **Elements added later by JavaScript do nothing.**

## Check before you deliver

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.3 check report.html
```

Follow the `fix` in each message until it prints `0 errors, 0 warnings`. The checker finds broken links inside the page, but it cannot tell whether evidence supports a claim. Compare the numbers, units and conditions in each claim with their source yourself, and correct the report where they differ.
