import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as playwright from 'playwright';
import { inline } from '../../src/inline.js';
import { check } from '../../src/check.js';

const review = readFileSync(new URL('../../examples/review-report.html', import.meta.url), 'utf8');
const library = readFileSync(new URL('../../dist/aglaea.min.js', import.meta.url), 'utf8');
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
