# Controls and styling

English · [繁體中文](../zh-TW/controls-and-styling.md)

The library handles behaviour only. It has no colours, fonts, layout or control styles, so controls it adds look like the browser's defaults until your CSS changes them. It only hides content that is not open, opens everything for printing, and marks mistakes.

## Write your own controls

If the page has a control, the library uses it; otherwise it adds one. This suits Tailwind and other approaches that put classes directly on elements. To use Tailwind without a connection, see [Use Tailwind offline](tools.md#use-tailwind-offline).

| Control | How to write it |
| --- | --- |
| Tabs | Put an element with `role="tablist"` directly inside `ag-tabs`, with one `<button aria-controls="tab-id">` per tab in the same order. The tabs then need no headings. |
| Step buttons | Write both `ag-set="step = step - 1"` and `ag-set="step = step + 1"`, anywhere on the page. At either end the button gets `aria-disabled="true"`. |
| Search box | `<input type="search" aria-controls="table-id">`. The table still needs `ag-table="search"`. |
| Filter | A `select`, radio buttons or a hidden input with `ag-var="team"`, using the same name as `ag-filter="team"`. Values must match the cell text, and `''` means all rows. |
| Row count | `<output for="table-id"></output>` |

```html
<div ag-tabs="plan">
  <div role="tablist" aria-label="Plan" class="flex gap-2">
    <button aria-controls="basic" class="px-3 py-1 aria-selected:font-bold">Basic</button>
    <button aria-controls="pro" class="px-3 py-1 aria-selected:font-bold">Pro</button>
  </div>
  <section id="basic">$300 a month.</section>
  <section id="pro">$500 a month.</section>
</div>

<ol ag-steps="step"><li>Receive</li><li>Process</li><li>Respond</li></ol>
<button ag-set="step = step - 1" class="aria-disabled:opacity-50">Previous</button>
<output ag-text="step">1</output> / 3
<button ag-set="step = step + 1" class="aria-disabled:opacity-50">Next</button>

<label>Search <input type="search" aria-controls="orders" class="rounded border"></label>
<label>Team <select ag-var="team"><option value="">All</option><option>Orders</option><option>Search</option></select></label>
<output for="orders"></output>
<table id="orders" ag-table="sort search">
  <thead><tr><th>Endpoint</th><th ag-filter="team">Team</th></tr></thead>
  <tbody><tr><td>/orders</td><td>Orders</td></tr><tr><td>/search</td><td>Search</td></tr></tbody>
</table>
```

Do not add `role="tab"`, `aria-selected` or key handling; the library does that. Your own tabs, step buttons and search box are hidden when printing.

## Style the controls

Select these elements and states in CSS:

| Selector | What it is |
| --- | --- |
| `[aglaea-ui="tabs"]`, `[role="tab"]` | The row of tabs and each tab. The open one has `aria-selected="true"`. |
| `[aglaea-ui="steps"]` | The row of step buttons. At either end a button has `aria-disabled="true"`. |
| `[aglaea-ui="table"]` | The row with search and filters. |
| `[aglaea-sort]` | The button in a sortable heading. The sorted `th` has `aria-sort="ascending"` or `"descending"`. |
| `[aglaea-title]` | A tab's heading when it repeats the tab's label. You can hide it on screen and keep it in print. |

Copy these basic styles and change them as you like:

```css
/* Controls added by the library */
[aglaea-ui] { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; margin-block: 1rem; }
[role="tablist"] { gap: 0; border-bottom: 1px solid; }
[role="tab"] { font: inherit; color: inherit; background: none; border: 0; border-bottom: 3px solid transparent; padding: 0.5rem 1rem; }
[role="tab"][aria-selected="true"] { border-bottom-color: currentColor; font-weight: 700; }
[aria-disabled="true"] { opacity: 0.5; }
[aglaea-sort] { all: unset; cursor: pointer; }
[aglaea-sort]:focus-visible { outline: 2px solid; }
[aglaea-sort]::after { content: " ↕"; opacity: 0.5; }
[aria-sort="ascending"] > [aglaea-sort]::after { content: " ↑"; opacity: 1; }
[aria-sort="descending"] > [aglaea-sort]::after { content: " ↓"; opacity: 1; }
@media screen { [aglaea-title] { display: none; } }
```

For a full report layout, copy the whole `<style>` from [`examples/decision-report.html`](../../examples/decision-report.html). It covers light and dark colours, side notes, tables on phones and printing.
