# Recipes

English · [繁體中文](../zh-TW/recipes.md)

Each snippet goes inside the `<body>` of a page that loads the library, as in the [complete example](reference.md#complete-example).

## Notes

Use the browser's own popover.

```html
<p>Look in the <button popovertarget="cache-note">cache</button> first.</p>
<div popover id="cache-note">Keeps a result for a while, so it need not be calculated again.</div>
```

## Size by value

Set a CSS variable with `ag-attr`, and write its starting value in `style`.

```html
<label>Done <input type="range" ag-var="done" value="40"></label>
<div style="--pct: 40; width: calc(var(--pct) * 1%); height: 8px; background: currentColor" ag-attr="--pct: done"></div>
```

In Tailwind this can be `class="w-[calc(var(--pct)*1%)]"`. The variable can hold a number or text, but not an address.

## Steps with a moving picture

Calculate the picture's attributes from the step variable.

```html
<svg viewBox="0 0 300 40" role="img" aria-label="Three stages">
  <circle cy="20" r="12" cx="50" ag-attr="cx: step * 100 - 50" />
</svg>
<ol ag-steps="step"><li>Receive</li><li>Process</li><li>Respond</li></ol>
```

## Quiz with a score

```html
<main ag-let="score = (q1 == 'b' ? 1 : 0) + (q2 == 'a' ? 1 : 0)">
  <fieldset>
    <legend>What is a cache mainly for?</legend>
    <label><input type="radio" name="q1" ag-var="q1" value="a"> Saving space</label>
    <label><input type="radio" name="q1" ag-var="q1" value="b"> Faster reads</label>
  </fieldset>
  <p ag-show="q1 == 'b'" hidden>Correct.</p>
  <p ag-show="q1 != '' && q1 != 'b'" hidden>Think again.</p>
  <fieldset>
    <legend>What should happen to the cache when the data changes?</legend>
    <label><input type="radio" name="q2" ag-var="q2" value="a"> Expire or update</label>
    <label><input type="radio" name="q2" ag-var="q2" value="b"> Stay the same</label>
  </fieldset>
  <details><summary>Explanation</summary>A cache trades space for time, so it must follow its source.</details>
  <p>Score: <b ag-text="score">0</b> / 2</p>
</main>
```

## Review item by item

One group of radio buttons per item, then a button to copy the answers.

```html
<fieldset>
  <legend>Export in the background</legend>
  <label><input type="radio" name="d1" ag-var="d1" value="accept"> Accept</label>
  <label><input type="radio" name="d1" ag-var="d1" value="change"> Change</label>
  <label><input type="radio" name="d1" ag-var="d1" value="skip"> Skip</label>
</fieldset>
<label>Comments <textarea ag-var="note1"></textarea></label>
<p ag-show="d1 == ''">Some items have not been reviewed.</p>
<button ag-copy="d1 note1">Copy the review for the agent</button>
```

## Research report

Readers need to judge how far to trust each conclusion, and to decide inside the report. Use this order:

1. A title that states the conclusion, not just the topic.
2. A summary of one or two sentences, including how confident you are.
3. The decisions you need.
4. All the claims.
5. Limits, method and sources.

Keep the first three outside the tabs.

```html
<h1>An index is enough to meet the export target</h1>
<p>High confidence: five repeat tests were all under the target. Peak traffic is untested.</p>
<fieldset>
  <legend>Add the index to exports?</legend>
  <label><input type="radio" name="choice" ag-var="choice" value="ship this week"> Ship this week</label>
  <label><input type="radio" name="choice" ag-var="choice" value="test first"> Test peak traffic first</label>
</fieldset>
<button ag-copy="choice">Copy the decision for the agent</button>

<div ag-tabs="topic" aria-label="Topics">
  <section id="database"><h2>Database</h2>
    <article id="claim-1">
      <h3>An index lets exports meet the target</h3>
      <p><b>Supported, high confidence.</b> Five repeat tests were all under the target.</p>
      <p>Evidence: <a href="#fig-1">Table 1</a>. Holds when: there are at most 2 million orders.</p>
    </article>
    <figure id="fig-1"><table><tr><th>With the index</th><td>840 ± 35 ms</td></tr></table>
      <figcaption><b>Table 1: With the index, exports drop to 840 ms.</b> Measured, n = 5, ± is the standard deviation. <a href="#claim-1">Back to the claim</a></figcaption></figure>
  </section>
  <section id="method"><h2>Limits and method</h2><p>Peak traffic was not tested. Each condition was run five times.</p></section>
</div>
```

- For each claim, write its status, the reason for that status, the evidence and the conditions under which it holds. Write the status in words, not only as a colour.
- Give the reason for a confidence level, and do not invent a score. With no evidence yet, write "inconclusive" and say what evidence is needed.
- In each caption, write the finding, whether it was measured or estimated, the sample size and what ± means.
- Use 3 to 6 topic tabs, with each claim in only one of them. Do not use tabs when there are few topics or when the report must be read in order.

[`examples/research-report.html`](../../examples/research-report.html) is a full report. Its text is in Chinese.

## Compare side by side

Use CSS grid. No `ag-*` attribute is needed.
