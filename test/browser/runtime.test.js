import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as playwright from 'playwright';
import { inline } from '../../src/inline.js';
import { check } from '../../src/check.js';

const review = readFileSync(new URL('../../examples/review-report.html', import.meta.url), 'utf8');
const library = readFileSync(new URL('../../dist/aglaea.min.js', import.meta.url), 'utf8');
const look = readFileSync(new URL('../../dist/aglaea.min.css', import.meta.url), 'utf8');
const decision = readFileSync(new URL('../../examples/decision-report.html', import.meta.url), 'utf8');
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

  await page.getByText('看大型客戶情境').click();
  assert.equal(await cost.textContent(), '$4,000');
  assert.equal(await page.getByRole('slider').inputValue(), '8000');
  assert.equal(await page.getByLabel('專業版').isChecked(), true);
  assert.equal(await over.isVisible(), true);

  await page.getByLabel('備註').fill('第一行\n第二行');
  await page.getByText('複製結果給 agent').click();
  await page.locator('[aglaea-done]').waitFor();
  assert.equal(
    await page.evaluate(() => window.copied),
    '# 成本評估\n\n- 使用者數 (users): 8000 (initial: 1000)\n- 方案 (plan): pro (initial: basic)\n- cost: 4000\n- 備註 (memo):\n  > 第一行\n  > 第二行\n',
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
  const index = page.getByRole('tab', { name: '加索引' });
  assert.equal(await page.locator('#index').isVisible(), false);
  await index.click();
  assert.equal(await page.locator('#index').isVisible(), true);
  assert.equal(await page.locator('#cache').isVisible(), false);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByRole('tab', { selected: true }).textContent(), '加快取');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '加快取');
  await page.evaluate(() => { location.hash = 'index'; });
  await page.locator('#index').waitFor();
  assert.deepEqual(logs, []);
});

test('steps drive other elements and stop at both ends', async () => {
  const { page, logs } = await open(embed(review));
  const next = page.getByRole('button', { name: '下一步' });
  await next.click();
  await next.click();
  await next.click({ force: true });
  assert.equal(await page.locator('ol > li:visible').innerText(), '查詢資料庫並寫回快取。');
  assert.equal(await page.locator('circle').getAttribute('cx'), '250');
  assert.equal(await next.getAttribute('aria-disabled'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '下一步');
  assert.deepEqual(logs, []);
});

test('tables sort, search and filter', async () => {
  const { page, logs } = await open(embed(review));
  const names = () => page.locator('tbody tr:visible td:first-child').allTextContents();
  const latency = page.getByRole('button', { name: 'P95 延遲' });
  await latency.click();
  assert.deepEqual(await names(), ['/login', '/search', '/orders', '/orders/export']);
  await latency.click();
  assert.deepEqual(await names(), ['/orders/export', '/orders', '/search', '/login']);
  await latency.click();
  assert.deepEqual(await names(), ['/orders', '/search', '/orders/export', '/login']);

  await page.getByText('只看訂單團隊').click();
  assert.deepEqual(await names(), ['/orders', '/orders/export']);
  assert.equal(await page.getByLabel('團隊').inputValue(), '訂單');
  await page.getByRole('searchbox').fill('EXPORT');
  assert.deepEqual(await names(), ['/orders/export']);
  assert.equal(await page.getByText('1 / 4 列').isVisible(), true);
  await page.getByLabel('團隊').selectOption('');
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
  const pending = page.getByText('還有項目尚未審核');
  assert.equal(await pending.isVisible(), true);
  await page.getByRole('group', { name: '匯出改為背景工作' }).getByLabel('採納').check();
  await page.getByText('複製審核結果').click();
  await page.locator('[aglaea-done]').waitFor();
  assert.equal(
    await page.evaluate(() => window.copied),
    '# API 效能檢視\n\n- 改善方案 (plan): cache\n- 匯出改為背景工作 (d1): 採納 (initial: (empty))\n- 搜尋端點加入限流 (d2): (empty)\n',
  );
  await page.getByRole('group', { name: '搜尋端點加入限流' }).getByLabel('略過').check();
  assert.equal(await pending.isVisible(), false);
  await page.getByText('複製指令').click();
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
  <table ag-table="sort search stack"><thead><tr><th>Name</th><th ag-filter="team">Team</th><th>Latency</th></tr></thead>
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

test('page button styles leave the sort headers alone, and error margins sort', async () => {
  const { page } = await open(topics);
  const button = page.getByRole('button', { name: 'Latency' });
  const style = await button.evaluate((el) => {
    const { paddingTop, borderTopWidth, minHeight } = getComputedStyle(el);
    return [paddingTop, borderTopWidth, parseFloat(minHeight) || 0];
  });
  assert.deepEqual(style, ['0px', '0px', 0]);
  await button.click();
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

test('stacked rows show every column on a phone', async () => {
  const { page } = await open(topics, { viewport: { width: 320, height: 700 } });
  const cell = page.locator('#row-b td').nth(2);
  const [box, label] = [await cell.boundingBox(), await cell.evaluate((el) => getComputedStyle(el, '::before').content)];
  assert.ok(box.x >= 0 && box.x + box.width <= 320);
  assert.equal(label, '"Latency"');
  assert.equal(await page.getByRole('row').count(), 3);
  assert.equal(await page.getByRole('button', { name: 'Latency' }).isVisible(), true);
});

test('tab headings do not repeat on screen but print, and copy buttons do not print', async () => {
  const { page } = await open(topics);
  const height = () => page.locator('#first-topic h2').evaluate((el) => el.getBoundingClientRect().height);
  assert.equal(await height(), 1);
  await page.emulateMedia({ media: 'print' });
  assert.ok(await height() > 10);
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

const styled = (body, style = '') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><style>${look}</style><style>${style}</style><script>${library}</script></head><body>${body}</body></html>`;

test('every mix of looks fits wide, medium and phone screens', async () => {
  const words = ['serif', 'compact', 'cover', 'inline'];
  const mixes = Array.from({ length: 16 }, (_, i) => words.filter((_, bit) => (i >> bit) & 1).join(' '));
  const tabs = `<div ag-tabs="topic" aria-label="Topics">${['One', 'Two', 'Three', 'Four', 'Five', 'Six']
    .map((name) => `<section id="${name}"><h2>${name} longer title</h2><p>Text</p></section>`).join('')}</div>`;
  const html = inline(decision, library, look).replace('</main>', `${tabs}</main>`);
  const { page, logs } = await open(html);
  const wide = [];
  for (const width of [1280, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const mix of mixes) {
      const extra = await page.evaluate((value) => {
        const report = document.querySelector('[ag-look]');
        report.setAttribute('ag-look', value);
        // Code blocks and tab lists scroll on their own.
        const past = [...report.querySelectorAll('*')].filter(
          (el) => el.checkVisibility() && !el.closest('pre, [role=tablist]') && el.getBoundingClientRect().right > innerWidth + 1,
        );
        return document.documentElement.scrollWidth > innerWidth ? ['page'] : past.map((el) => el.outerHTML.slice(0, 80));
      }, mix);
      if (extra.length) wide.push([width, mix, extra[0]]);
    }
  }
  assert.deepEqual(wide, []);
  assert.deepEqual(logs, []);
});

test('each look changes one thing, and the page can override it', async () => {
  const body = (value) => `<main ag-look="${value}"><header><h1>Title</h1></header>
    <section><h2>Part</h2><p>Text</p><aside>Note</aside></section></main>`;
  const measure = async (value, style) => {
    const { page } = await open(styled(body(value), style), { viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
    return page.evaluate(() => {
      const css = (selector) => getComputedStyle(document.querySelector(selector));
      const left = (selector) => document.querySelector(selector).getBoundingClientRect().left;
      return {
        serif: /serif TC/i.test(css('main').fontFamily),
        size: css('main').fontSize,
        cover: css('header').backgroundColor,
        beside: left('aside') > left('p') + 100,
      };
    });
  };
  const plain = { serif: false, size: '17px', cover: 'rgba(0, 0, 0, 0)', beside: true };
  assert.deepEqual(await measure(''), plain);
  assert.deepEqual(await measure('serif'), { ...plain, serif: true });
  assert.deepEqual(await measure('compact'), { ...plain, size: '15px' });
  assert.deepEqual(await measure('cover'), { ...plain, cover: 'rgb(23, 70, 209)' });
  assert.deepEqual(await measure('inline'), { ...plain, beside: false });
  const own = ':root { --ag-accent: rgb(1, 2, 3); --ag-size: 20px } aside { grid-column: 1 }';
  assert.deepEqual(await measure('compact cover', own), { ...plain, size: '20px', cover: 'rgb(1, 2, 3)', beside: false });
});

test('the stylesheet leaves pages without ag-look alone', async () => {
  const { page } = await open(styled('<main><h1>Title</h1><p>Text</p><button>Go</button></main>'));
  const read = () => page.evaluate(() => ['body', 'h1', 'p', 'button'].map((name) => {
    const { margin, font, color, backgroundColor, padding } = getComputedStyle(document.querySelector(name));
    return { margin, font, color, backgroundColor, padding };
  }));
  const withSheet = await read();
  await page.evaluate(() => document.querySelectorAll('style').forEach((el) => el.remove()));
  assert.deepEqual(withSheet, await read());
});
