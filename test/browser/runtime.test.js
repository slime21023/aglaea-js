import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as playwright from 'playwright';
import { inline } from '../../src/inline.js';
import { check } from '../../src/check.js';

const review = readFileSync(new URL('../../examples/review-report.html', import.meta.url), 'utf8');
const library = readFileSync(new URL('../../dist/aglaea.min.js', import.meta.url), 'utf8');
const decision = readFileSync(new URL('../../examples/decision-report.html', import.meta.url), 'utf8');
const research = readFileSync(new URL('../../examples/research-report.html', import.meta.url), 'utf8');
const example = readFileSync(new URL('../../examples/cost-report.html', import.meta.url), 'utf8');
// No eval, no network and no inline styles added by script.
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'">`;

let browser;
before(async () => { browser = await playwright[process.env.BROWSER ?? 'chromium'].launch(); });
after(() => browser.close());

async function open(html, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const logs = [];
  // The test policy also blocks the examples' own <style> and the favicon; only script and eval reports matter.
  const expected = (text) => /Content.Security.Policy/.test(text) && !/eval|script-src/.test(text);
  page.on('console', (m) => m.type() === 'error' && !expected(m.text()) && logs.push(m.text()));
  page.on('pageerror', (e) => logs.push(e.message));
  // Each browser grants clipboard access differently, so record what the page writes.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } });
  });
  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('https://report.test/');
  return { page, logs };
}

const wrap = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">${csp}<title>T</title><script>${library}</script></head><body>${body}</body></html>`;
const embed = (html) => inline(html, library).replace('<title>', `${csp}<title>`);
const inlined = embed(example);

test('runs the example under a CSP without eval', async () => {
  const { page, logs } = await open(inlined);
  const cost = page.locator('[ag-text=cost]');
  const over = page.locator('[ag-show]');
  assert.equal(await cost.textContent(), '$300');
  assert.equal(await over.isVisible(), false);

  await page.getByRole('slider').fill('5000');
  assert.equal(await cost.textContent(), '$1,500');
  assert.equal(await page.locator('rect').getAttribute('width'), '150');

  await page.getByText('Show a large customer').click();
  assert.equal(await cost.textContent(), '$4,000');
  assert.equal(await page.getByRole('slider').inputValue(), '8000');
  assert.equal(await page.getByLabel('Pro, $0.50 per user').isChecked(), true);
  assert.equal(await over.isVisible(), true);

  await page.getByLabel('Notes').fill('First line\nSecond line');
  await page.getByText('Copy the result for the agent').click();
  await page.locator('[aglaea-done]').waitFor();
  assert.equal(
    await page.evaluate(() => window.copied),
    '# Cost estimate\n\n- Users (users): 8000 (initial: 1000)\n- Plan (plan): pro (initial: basic)\n- cost: 4000\n- Notes (memo):\n  > First line\n  > Second line\n',
  );
  assert.deepEqual(logs, []);
});

test('shows the text when the clipboard is blocked', async () => {
  const { page } = await open(wrap('<input ag-var="name" aria-label="Name" value="Ada"><button ag-copy="">Copy</button>'));
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
  await page.getByRole('button').click();
  assert.equal(await page.locator('textarea').inputValue(), '# T\n\n- Name (name): Ada\n');
});

test('stays readable without scripts', async () => {
  const { page } = await open(inlined, { javaScriptEnabled: false });
  assert.equal(await page.locator('[ag-text=cost]').innerText(), '$300');
  assert.equal(await page.locator('[ag-show]').isVisible(), false);
});

test('keeps working when one element is wrong', async () => {
  const { page, logs } = await open(wrap(`<input type="number" ag-var="n" value="1">
    <b id="bad" ag-text="nope" ag-show="n > 0">?</b><i id="evil" ag-attr="onclick: 'x'">x</i><b id="good" ag-text="n * 2">2</b>`));
  await page.getByRole('spinbutton').fill('4');
  assert.equal(await page.locator('#good').textContent(), '8');
  assert.match(await page.locator('#bad').getAttribute('aglaea-error'), /Unknown variable "nope"/);
  assert.equal(await page.locator('#evil').getAttribute('onclick'), null);
  assert.equal(logs.length, 2, logs.join('\n'));
});

test('recovers from an empty number and keeps controls in sync', async () => {
  const { page, logs } = await open(wrap(`<input type="number" ag-var="n" value="1" step="any"><input type="range" ag-var="n" min="0" max="10" step="0.5" value="1">
    <b ag-text="n * 2">2</b><input type="checkbox" ag-var="on"><button ag-set="on = !on; n = n + 1" ag-attr="disabled: n >= 3">+</button>`));
  const box = page.getByRole('spinbutton');
  const text = page.locator('b');
  await box.fill('');
  assert.equal(await text.textContent(), '—');
  await box.fill('2.5');
  assert.equal(await text.textContent(), '5');
  assert.equal(await page.getByRole('slider').inputValue(), '2.5');
  await page.getByRole('button').click();
  assert.equal(await page.getByRole('checkbox').isChecked(), true);
  assert.equal(await box.inputValue(), '3.5');
  assert.equal(await page.getByRole('button').isDisabled(), true);
  assert.deepEqual(logs, []);
});

test('uses a hidden input as state without a visible control', async () => {
  const { page } = await open(wrap(`<input type="hidden" ag-var="panel" value="a"><button ag-set="panel = 'b'">B</button>
    <p ag-show="panel == 'a'">A</p><p ag-show="panel == 'b'" hidden>B</p>`));
  await page.getByRole('button').click();
  assert.deepEqual(await page.locator('p').evaluateAll((all) => all.map((p) => p.hidden)), [true, false]);
});

test('Aglaea.watch groups changes and can stop', async () => {
  const { page } = await open(wrap('<p ag-let="double = n * 2"></p><input type="number" ag-var="n" value="1">'));
  const seen = await page.evaluate(async () => {
    const calls = [];
    const stop = Aglaea.watch(['n', 'double'], (values) => calls.push(values));
    Aglaea.set('n', 2);
    Aglaea.set('n', 3);
    await Promise.resolve();
    stop();
    Aglaea.set('n', 4);
    await Promise.resolve();
    return calls;
  });
  assert.deepEqual(seen, [{ n: 1, double: 2 }, { n: 3, double: 6 }]);
});

test('the checker and the browser agree on starting values', async () => {
  const body = `<input type="range" ag-var="a"><input type="range" ag-var="b" min="0" max="10" step="4" value="9">
    <input type="range" ag-var="c" min="1" max="2" step="0.1" value="1.26"><input type="range" ag-var="d" min="5" max="1">
    <select ag-var="e" ag-type="number"><option>1<option selected>2</select><textarea ag-var="f">
hi</textarea><input type="checkbox" ag-var="g" checked>
    ${[...'abcdefg'].map((n) => `<output ag-text="${n}">?</output>`).join('')}
    <output ag-text="1234.5" ag-format="currency USD">?</output><output ag-text="0.256" ag-format="percent 1">?</output>`;
  const { page } = await open(wrap(body));
  const shown = await page.locator('output').allTextContents();
  const expected = check(wrap(body)).filter((p) => p.fix?.startsWith('Write')).map((p) => p.fix.match(/^Write "(.*)" inside/)[1]);
  assert.deepEqual(shown, expected);
});

test('tabs work with the mouse, the keyboard and links', async () => {
  const { page, logs } = await open(embed(review));
  const index = page.getByRole('tab', { name: 'Add an index' });
  assert.equal(await page.locator('#index').isVisible(), false);
  await index.click();
  assert.equal(await page.locator('#index').isVisible(), true);
  assert.equal(await page.locator('#cache').isVisible(), false);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('tab', { selected: true }).textContent(), 'Add a cache');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Add a cache');
  await page.evaluate(() => { location.hash = 'index'; });
  await page.locator('#index').waitFor();
  assert.deepEqual(logs, []);
});

test('steps drive other elements and stop at both ends', async () => {
  const { page, logs } = await open(embed(review));
  const next = page.getByRole('button', { name: 'Next' });
  await next.click();
  await next.click();
  await next.click({ force: true });
  assert.equal(await page.locator('ol > li:visible').innerText(), 'Query the database and store the result in the cache.');
  assert.equal(await page.locator('circle').getAttribute('cx'), '250');
  assert.equal(await next.getAttribute('aria-disabled'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Next');
  assert.deepEqual(logs, []);
});

test('controls the library adds are in Chinese on a Chinese page', async () => {
  const { page, logs } = await open(embed(review).replace('lang="en"', 'lang="zh-TW"'));
  assert.equal(await page.getByRole('button', { name: '下一步' }).isVisible(), true);
  assert.equal(await page.getByLabel('搜尋').isVisible(), true);
  assert.equal(await page.getByText('4 / 4 列').isVisible(), true);
  assert.deepEqual(logs, []);
});

test('tables sort, search and filter', async () => {
  const { page, logs } = await open(embed(review));
  const names = () => page.locator('tbody tr:visible td:first-child').allTextContents();
  const latency = page.getByRole('button', { name: 'P95 latency' });
  await latency.click();
  assert.deepEqual(await names(), ['/login', '/search', '/orders', '/orders/export']);
  await latency.click();
  assert.deepEqual(await names(), ['/orders/export', '/orders', '/search', '/login']);
  await latency.click();
  assert.deepEqual(await names(), ['/orders', '/search', '/orders/export', '/login']);

  await page.getByText('Show only the Orders team').click();
  assert.deepEqual(await names(), ['/orders', '/orders/export']);
  assert.equal(await page.getByLabel('Team').inputValue(), 'Orders');
  await page.getByRole('searchbox').fill('EXPORT');
  assert.deepEqual(await names(), ['/orders/export']);
  assert.equal(await page.getByText('1 of 4 rows').isVisible(), true);
  await page.getByLabel('Team').selectOption('');
  await page.getByRole('searchbox').fill('');
  assert.equal((await names()).length, 4);
  assert.deepEqual(logs, []);
});

test('blank cells sort last in both directions', async () => {
  const cells = ['3', '—', '-10', '', '2.5'].map((v) => `<tr><td>${v}</td></tr>`).join('');
  const { page } = await open(wrap(`<table ag-table="sort"><thead><tr><th>N</th></tr></thead><tbody>${cells}</tbody></table>`));
  await page.getByRole('button').click();
  assert.deepEqual(await page.locator('td').allTextContents(), ['-10', '2.5', '3', '—', '']);
  await page.getByRole('button').click();
  assert.deepEqual(await page.locator('td').allTextContents(), ['3', '2.5', '-10', '—', '']);
});

test('review items start unanswered and copy with labels', async () => {
  const { page, logs } = await open(embed(review));
  const pending = page.getByText('Some items have not been reviewed');
  assert.equal(await pending.isVisible(), true);
  await page.getByRole('group', { name: 'Export in the background' }).getByLabel('Accept').check();
  await page.getByText('Copy the review').click();
  await page.locator('[aglaea-done]').waitFor();
  assert.equal(
    await page.evaluate(() => window.copied),
    '# API performance review\n\n- Improvements (plan): cache\n- Export in the background (d1): Accept (initial: (empty))\n- Limit the request rate of search (d2): (empty)\n',
  );
  await page.getByRole('group', { name: 'Limit the request rate of search' }).getByLabel('Skip').check();
  assert.equal(await pending.isVisible(), false);
  await page.getByText('Copy the command').click();
  await page.waitForFunction(() => window.copied.startsWith('curl'));
  assert.equal(await page.evaluate(() => window.copied), 'curl -s https://api.example.com/orders/export');
  assert.deepEqual(logs, []);
});

for (const javaScriptEnabled of [true, false]) {
  test(`printing shows every panel and note, scripts ${javaScriptEnabled ? 'on' : 'off'}`, async () => {
    const { page } = await open(embed(review), { javaScriptEnabled });
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('ol > li:visible').count(), 3);
    assert.equal(await page.locator('#index').isVisible(), true);
    assert.equal(await page.getByRole('tab').count(), 0);
    // Notes print only when the library's styles are there.
    assert.equal(await page.locator('#cache-note').isVisible(), javaScriptEnabled);
  });
}

const TOPICS = `<style>button { padding: 20px; border: 5px solid; min-height: 80px } main { max-width: 300px } .one [role=tablist] { flex-wrap: nowrap; overflow-x: auto } [role=tab] { flex: none }</style>
  <main><a id="to-row" href="#row-b">Row B</a> <a id="to-claim" href="#claim">Claim</a>
  <table ag-table="sort search"><thead><tr><th>Name</th><th ag-filter="team">Team</th><th>Latency</th></tr></thead>
  <tbody><tr><td>a</td><td>X</td><td>1,240 ± 30 ms</td></tr><tr id="row-b"><td>b</td><td>Y</td><td>980 ± 20 ms</td></tr></tbody></table>
  <div class="one" ag-tabs="topic" aria-label="Topics"><section id="first-topic"><h2>First topic</h2><p>One</p></section>
  <section id="second-topic"><h2>Second topic</h2><p>Two</p></section><section id="last-topic"><h2>Last topic</h2><p id="claim">Zebra</p></section></div>
  <ol ag-steps="step"><li>1</li><li>2</li></ol><button ag-copy="topic">Copy</button></main>`;
const topics = wrap(TOPICS).replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline'; style-src 'unsafe-inline'");

test('an open tab stays in the address and survives a reload', async () => {
  const { page, logs } = await open(topics);
  const selected = () => page.getByRole('tab', { selected: true }).textContent();
  await page.getByRole('tab', { name: 'Second topic' }).click();
  assert.equal(new URL(page.url()).hash, '#second-topic');
  await page.keyboard.press('End');
  assert.equal(new URL(page.url()).hash, '#last-topic');
  await page.reload();
  assert.equal(await selected(), 'Last topic');
  assert.deepEqual(logs, []);
});

// Playwright ignores content-visibility in WebKit, so ask the browser itself.
const shows = (page, selector, visible) =>
  page.waitForFunction(([s, v]) => document.querySelector(s).checkVisibility() === v, [selector, visible]);

test('links reopen what was closed or filtered out since', async () => {
  const { page } = await open(topics);
  // The browser may open the tab itself before hashchange, so let the whole navigation finish first.
  await page.evaluate(() => {
    window.navigated = new Promise((done) => addEventListener('hashchange', () => done(true), { once: true }));
  });
  await page.locator('#to-claim').click();
  await page.evaluate(() => window.navigated);
  await shows(page, '#claim', true);
  await page.evaluate(() => Aglaea.set('topic', 'first-topic'));
  await shows(page, '#claim', false);
  await page.locator('#to-claim').click();
  await shows(page, '#claim', true);

  const row = page.locator('#row-b');
  for (let i = 0; i < 2; i++) {
    await page.getByLabel('Team').selectOption('X');
    await page.getByRole('searchbox').fill('a');
    await row.waitFor({ state: 'hidden' });
    await page.locator('#to-row').click();
    await row.waitFor();
    assert.equal(await page.getByLabel('Team').inputValue(), '');
    assert.equal(await page.getByRole('searchbox').inputValue(), '');
  }
});

test('the library adds no look of its own', async () => {
  const { page } = await open(wrap(`${TOPICS.replace(/<style>.*?<\/style>/, '')}
    <div id="plain"><button>Plain</button><input type="search"><select></select></div>`));
  const different = await page.evaluate(() => {
    // Sizes depend on the text, and an unavailable tab or step may differ only in its attributes.
    const look = (el) => Object.fromEntries([...getComputedStyle(el)]
      .filter((name) => /color|border|background|padding|margin|font|shadow|outline|opacity|cursor|^display$/.test(name))
      .map((name) => [name, getComputedStyle(el).getPropertyValue(name)]));
    const sample = (el) => document.querySelector(`#plain ${el.localName}`) ?? document.querySelector('#plain');
    return [...document.querySelectorAll('[aglaea-ui], [aglaea-ui] :is(button, input, select)')].flatMap((el) => {
      const [own, plain] = [look(el), look(sample(el))];
      return Object.keys(own).filter((name) => own[name] !== plain[name]).map((name) => `${el.outerHTML.slice(0, 60)} ${name}`);
    });
  });
  assert.deepEqual(different, []);
});

test('values with an error margin sort by the main number', async () => {
  const { page } = await open(topics);
  await page.getByRole('button', { name: 'Latency' }).click();
  assert.equal(await page.getByRole('columnheader', { name: 'Latency' }).getAttribute('aria-sort'), 'ascending');
  assert.deepEqual(await page.locator('tbody td:first-child').allTextContents(), ['b', 'a']);
});

test('each group of controls has a stable name for styles', async () => {
  const { page } = await open(topics);
  assert.deepEqual(await page.locator('[aglaea-ui]').evaluateAll((all) => all.map((el) => el.getAttribute('aglaea-ui'))), ['table', 'tabs', 'steps']);
});

test('the open tab scrolls into view in a single row', async () => {
  const { page } = await open(topics, { viewport: { width: 320, height: 700 } });
  await page.evaluate(() => Aglaea.set('topic', 'last-topic'));
  const inside = await page.getByRole('tab', { selected: true }).evaluate((tab) => {
    const [a, b] = [tab, tab.parentElement].map((el) => el.getBoundingClientRect());
    return a.left >= b.left - 1 && a.right <= b.right + 1;
  });
  assert.equal(inside, true);
});

for (const [name, html] of Object.entries({ decision, research })) {
  test(`the ${name} report fits wide, medium and phone screens`, async () => {
    const { page, logs } = await open(inline(html, library));
    for (const width of [1280, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const past = await page.evaluate(() => [...document.querySelectorAll('main *')]
        // Code blocks and tab lists scroll on their own.
        .filter((el) => el.checkVisibility() && !el.closest('pre, [role=tablist]') && el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => el.outerHTML.slice(0, 80)));
      assert.deepEqual(past, [], `${width}px`);
    }
    assert.deepEqual(logs, []);
  });
}

test('the research report leads from each claim to its evidence and back', async () => {
  const { page, logs } = await open(inline(research, library));
  await page.getByRole('link', { name: 'A cache speeds up order lookups' }).click();
  await shows(page, '#claim-order-cache', true);
  await page.locator('#claim-order-cache a').click();
  await shows(page, '#fig-cache', true);
  await page.locator('#fig-cache a').click();
  assert.equal(new URL(page.url()).hash, '#claim-export-cache');
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.claim:visible').count(), 4);
  assert.deepEqual(logs, []);
});

test('repeated tab headings are marked, and printing shows every tab without the controls', async () => {
  const { page } = await open(topics);
  assert.deepEqual(await page.locator('[aglaea-title]').evaluateAll((all) => all.map((el) => el.textContent)), ['First topic', 'Second topic', 'Last topic']);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('#claim').isVisible(), true);
  assert.equal(await page.getByRole('button', { name: 'Copy' }).count(), 0);
});

test('page search can open a closed tab where the browser supports it', async () => {
  const { page } = await open(topics);
  const last = page.locator('#last-topic');
  assert.equal(await last.evaluate((el) => el.getBoundingClientRect().height), 0);
  if ((await last.getAttribute('hidden')) === null) return; // Falls back to display: none.
  await last.evaluate((el) => el.dispatchEvent(new Event('beforematch', { bubbles: true })));
  await shows(page, '#claim', true);
  assert.equal(await page.getByRole('tab', { selected: true }).textContent(), 'Last topic');
});

test('a page that restyles [hidden] still prints every tab', async () => {
  const { page } = await open(topics.replace('<style>', '<style>[hidden] { display: none !important } '));
  assert.equal(await page.locator('#claim').isVisible(), false);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('#claim').isVisible(), true);
});

test('a reader can close one section after opening all of them', async () => {
  const { page } = await open(wrap(`
    <label><input type="checkbox" ag-var="all"> All</label><label><input type="checkbox" ag-var="other"> Other</label>
    <details ag-attr="open: all"><summary>One</summary>1</details><details ag-attr="open: all"><summary>Two</summary>2</details>`));
  const opened = page.locator('details[open]');
  await page.getByLabel('All').check();
  assert.equal(await opened.count(), 2);
  await page.getByText('One').click();
  await page.getByLabel('Other').check();
  assert.equal(await opened.count(), 1);
  await page.getByLabel('All').uncheck();
  assert.equal(await opened.count(), 0);
  await page.getByLabel('All').check();
  assert.equal(await opened.count(), 2);
});

test('links show what ag-show filtered out, and keep answers', async () => {
  const { page, logs } = await open(wrap(`
    <select ag-var="theme" aria-label="Theme"><option value="" selected>All</option><option>price</option><option>setup</option></select>
    <select ag-var="role" aria-label="Role"><option value="" selected>All</option><option>cook</option><option>owner</option></select>
    <a href="#setup-1">Setup quote</a> <a href="#answered">Answered</a> <a href="#never">Never</a>
    <div ag-let="mine = role == '' || role == 'cook'" ag-tabs="view">
      <section id="first"><h2>First</h2></section>
      <section id="quotes"><h2>Quotes</h2><p id="setup-1" ag-show="(theme == '' || theme == 'setup') && mine">Setup</p></section>
    </div>
    <label><input type="radio" name="a" ag-var="a" value="yes"> Yes</label>
    <p id="answered" ag-show="a == ''">Not answered</p><p id="never" ag-show="theme == 'none'" hidden>Never</p>
    <button ag-copy="a">Copy</button>`));
  const theme = page.getByLabel('Theme');
  const role = page.getByLabel('Role');
  const link = page.getByText('Setup quote');
  await theme.selectOption('price');
  await role.selectOption('cook');
  await link.click();
  await shows(page, '#setup-1', true);
  assert.deepEqual([await theme.inputValue(), await role.inputValue()], ['', 'cook']);

  // The same link again, now blocked by the variable behind ag-let only.
  await theme.selectOption('setup');
  await role.selectOption('owner');
  await link.click();
  await shows(page, '#setup-1', true);
  assert.deepEqual([await theme.inputValue(), await role.inputValue()], ['setup', '']);

  await page.getByLabel('Yes').check();
  await page.getByText('Answered', { exact: true }).click();
  assert.equal(await page.getByLabel('Yes').isChecked(), true);
  await page.getByText('Never').first().click();
  assert.equal(await theme.inputValue(), 'setup');
  assert.deepEqual(logs, []);
});

test('the row count leaves out rows hidden by ag-show', async () => {
  const { page } = await open(wrap(`
    <label>Least <input type="number" ag-var="least" value="0"></label><a href="#small">Small</a>
    <table ag-table="search"><thead><tr><th>Name</th><th>Size</th></tr></thead><tbody>
      <tr id="small" ag-show="10 >= least"><td>Ant</td><td>10</td></tr><tr ag-show="50 >= least"><td>Bear</td><td>50</td></tr><tr ag-show="90 >= least"><td>Cat</td><td>90</td></tr>
    </tbody></table>`));
  const count = page.locator('[aglaea-ui=table] [role=status]');
  const text = async () => (await count.textContent()).match(/\d+/g).join('/');
  assert.equal(await text(), '3/3');
  await page.getByLabel('Least').fill('40');
  assert.equal(await text(), '2/3');
  await page.getByRole('searchbox').fill('cat');
  assert.equal(await text(), '1/3');
  // The link clears both the search and the condition.
  await page.getByText('Small').click();
  await shows(page, '#small', true);
  assert.equal(await text(), '3/3');
});

const OWN = `<div ag-tabs="view"><div role="tablist" aria-label="Views" class="mine"><button class="t" aria-controls="one"><b>1</b> One</button><button class="t" aria-controls="two" id="my-tab">Two</button></div>
    <section id="one"><h2>First</h2></section><section id="two"><p id="deep">Deep</p></section></div>
  <a href="#two">To two</a>
  <ol ag-steps="step"><li>a</li><li>b</li><li>c</li></ol>
  <button ag-set="step = step - 1">Back</button> <output id="at" ag-text="step">1</output> <button ag-set="step = step + 1">Forward</button>
  <label id="find">Find <input type="search" aria-controls="people"></label>
  <select ag-var="team" aria-label="Team"><option value="">Everyone</option><option>X</option><option>Y</option></select>
  <output for="people"></output> <a href="#row-c">Row c</a>
  <table id="people" ag-table="sort search"><thead><tr><th>Name</th><th ag-filter="team">Team</th></tr></thead>
    <tbody><tr><td>a</td><td>X</td></tr><tr><td>b</td><td>Y</td></tr><tr id="row-c"><td>c</td><td>Y</td></tr></tbody></table>`;

test('uses the tabs, step buttons, search and filter that the page wrote', async () => {
  assert.deepEqual(check(wrap(OWN)), []);
  const { page, logs } = await open(wrap(OWN));
  assert.equal(await page.locator('[aglaea-ui]').count(), 0);

  const selected = page.getByRole('tab', { selected: true });
  assert.equal(await selected.textContent(), '1 One');
  assert.equal(await page.getByRole('tablist', { name: 'Views' }).getAttribute('class'), 'mine');
  await selected.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await selected.getAttribute('id'), 'my-tab');
  assert.equal(await page.locator('#two').getAttribute('aria-labelledby'), 'my-tab');
  assert.equal(new URL(page.url()).hash, '#two');
  await shows(page, '#one h2', false);
  await page.getByRole('tab', { name: 'One' }).click();
  await page.getByRole('link', { name: 'To two' }).click();
  await shows(page, '#deep', true);

  const [back, forward] = [page.getByRole('button', { name: 'Back' }), page.getByRole('button', { name: 'Forward' })];
  assert.equal(await back.getAttribute('aria-disabled'), 'true');
  await back.click({ force: true });
  await forward.click();
  await forward.click();
  await forward.click({ force: true });
  assert.equal(await page.locator('#at').textContent(), '3');
  assert.equal(await forward.getAttribute('aria-disabled'), 'true');
  assert.equal(await page.locator('li:visible').textContent(), 'c');

  const count = page.locator('output[for]');
  const names = () => page.locator('tbody tr:visible td:first-child').allTextContents();
  assert.equal(await count.textContent(), '3 of 3 rows');
  await page.getByLabel('Team').selectOption('Y');
  assert.deepEqual(await names(), ['b', 'c']);
  await page.getByRole('searchbox').fill('b');
  assert.deepEqual(await names(), ['b']);
  assert.equal(await count.textContent(), '1 of 3 rows');
  await page.getByRole('link', { name: 'Row c' }).click();
  await page.locator('#row-c').waitFor();
  assert.equal(await page.getByRole('searchbox').inputValue(), '');

  await page.emulateMedia({ media: 'print' });
  for (const hidden of [page.locator('.mine'), page.locator('#find'), forward]) assert.equal(await hidden.isVisible(), false);
  assert.equal(await page.locator('li:visible').count(), 3);
  assert.deepEqual(logs, []);
});

test('adds only the controls the page left out', async () => {
  const { page, logs } = await open(wrap(`<ol ag-steps="step"><li>a</li><li>b</li></ol><button ag-set="step = step + 1">Only forward</button>
    <input type="search" aria-label="Find" aria-controls="t"><table id="t" ag-table="search"><thead><tr><th ag-filter="team">Team</th></tr></thead><tbody><tr><td>X</td></tr><tr><td>Y</td></tr></tbody></table>`));
  assert.deepEqual(await page.locator('[aglaea-ui]').evaluateAll((all) => all.map((el) => el.getAttribute('aglaea-ui'))), ['steps', 'table']);
  assert.equal(await page.getByRole('searchbox').count(), 1);
  await page.getByRole('button', { name: 'Only forward' }).click();
  assert.equal(await page.getByRole('button', { name: 'Only forward' }).getAttribute('aria-disabled'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Next' }).getAttribute('aria-disabled'), 'true');
  await page.getByLabel('Team').selectOption('Y');
  assert.equal(await page.locator('tbody tr:visible').count(), 1);
  assert.deepEqual(logs, []);
});

test('keeps every tab readable when the page wrote the wrong tab buttons', async () => {
  const { page } = await open(wrap(OWN.replace('aria-controls="two"', 'aria-controls="too"')));
  assert.equal(await page.locator('#one').isVisible(), true);
  assert.equal(await page.locator('#two').isVisible(), true);
  assert.match(await page.locator('[ag-tabs]').getAttribute('aglaea-error'), /one <button aria-controls/);
});

test('closed tabs leave no space behind, whatever the layout', async () => {
  const styled = (style) => wrap(`<style>#box { ${style} } section { padding: 9px; border: 1px solid; margin: 3px }</style><div id="box" ag-tabs="t">
    <section id="a"><h2>A</h2></section>${['b', 'c', 'd'].map((id) => `<section id="${id}"><h2>${id}</h2><p id="in-${id}">text</p></section>`).join('')}</div>`)
    .replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline'; style-src 'unsafe-inline'");
  for (const style of ['display: flex; flex-direction: column; gap: 24px', 'display: grid; gap: 24px', 'display: block']) {
    const { page, logs } = await open(styled(style));
    const height = () => page.locator('#box').evaluate((el) => el.getBoundingClientRect().height);
    const closed = await height();
    await page.evaluate(() => document.querySelectorAll('#b, #c, #d').forEach((el) => el.remove()));
    assert.equal(await height(), closed, style);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(logs, []);
  }
});

test('ag-attr sizes a bar through a CSS variable and cannot load a URL', async () => {
  const { page } = await open(wrap(`<style>#bar { width: calc(var(--pct) * 1px) }</style><input type="number" ag-var="n" value="10"><input type="text" ag-var="note" value="red">
    <div id="bar" ag-attr="--pct: n * 2" style="--pct: 20">x</div><p id="note" ag-attr="--c: note" style="--c: red">x</p>`)
    .replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline'; style-src 'unsafe-inline'"));
  await page.getByRole('spinbutton').fill('60');
  assert.equal(await page.locator('#bar').evaluate((el) => el.getBoundingClientRect().width), 120);
  await page.getByRole('textbox').fill('url(https://a.test/x)');
  assert.match(await page.locator('#note').getAttribute('aglaea-error'), /cannot hold a URL/);
  assert.equal(await page.locator('#note').evaluate((el) => el.style.getPropertyValue('--c').trim()), 'red');
});
