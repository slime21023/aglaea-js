import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../../src/check.js';
import { asNumbers } from '../../src/cells.js';
import { claims } from '../../src/claims.js';

const page = (body) => `<!doctype html><html lang="en"><title>T</title><script src="aglaea.min.js"></script>\n${body}`;
const USERS = '<input type="range" ag-var="users" min="100" max="10000" value="1000">';
const messages = (body) => check(page(body)).map(({ level, message, fix }) => `${level}: ${message} | ${fix ?? ''}`);
const only = (body, pattern) => {
  const found = messages(body);
  assert.equal(found.length, 1, found.join('\n'));
  assert.match(found[0], pattern);
};

test('accepts the example reports', () => {
  for (const name of ['cost-report', 'review-report', 'decision-report', 'research-report']) {
    assert.deepEqual(check(readFileSync(new URL(`../../examples/${name}.html`, import.meta.url), 'utf8')), [], name);
  }
});

test('reports the position and a likely fix', () => {
  const [problem] = check(page(`${USERS}\n<p>\n  <b ag-text="usres">1,000</b></p>`));
  assert.deepEqual(problem, {
    level: 'error', line: 4, column: 6, message: 'ag-text: Unknown variable "usres"', fix: 'Did you mean "users"?',
  });
});

test('finds misspelled, missing and data- attributes', () => {
  only(`${USERS}<b ag-txt="users"></b>`, /Unknown attribute ag-txt .*"ag-text"/);
  only('<b ag-note="x">y</b>', /There is no ag-note .*popovertarget/);
  only(`${USERS}<b data-ag-text="user">1</b>`, /data-ag-text: Unknown variable "user"/);
});

test('checks branches that do not run at the start', () => {
  only(`${USERS}<b ag-text="users > 5000 ? users * 'x' : 1">1</b>`, /needs numbers, got a string/);
  only(`${USERS}<b ag-text="users > 5000 ? later : 1">1</b>`, /Unknown variable "later"/);
});

test('finds circular, repeated and read-only variables', () => {
  assert.ok(messages('<p ag-let="a = b; b = a"></p>').every((m) => /Circular reference/.test(m)));
  only('<p ag-let="a = 1; a = 2"></p>', /declared twice/);
  only(`${USERS}<p ag-let="c = users"></p><button ag-set="c = 1">x</button>`, /read-only/);
});

test('compares starting content with starting values', () => {
  only(`${USERS}<b ag-text="users">999</b>`, /"999".*"1,000"/);
  only(`${USERS}<b ag-text="users / 10000" ag-format="percent 0">1%</b>`, /"10%"/);
  only(`${USERS}<p ag-show="users > 5000">x</p>`, /Add the hidden attribute/);
  only(`${USERS}<svg><rect ag-attr="width: users / 10" width="5"/></svg>`, /Write width="100"/);
});

test('checks what ag-set would do', () => {
  const select = '<select ag-var="plan"><option value="a">A<option value="b">B</select>';
  only(`${select}<button ag-set="plan = 'c'">x</button>`, /no option "c"\. Options: a, b/);
  only(`${USERS}<button ag-set="users = 'many'">x</button>`, /is a number, cannot set it to a string/);
  only(`${USERS}<button ag-set="users = 20000">x</button>`, /goes from 100 to 10000/);
  only(`${USERS}<a ag-set="users = 200">x</a>`, /only works on a <button>/);
  assert.deepEqual(messages(`${USERS}<button ag-set="users = 200">x</button><b ag-text="users">1,000</b>`), []);
});

test('reads starting values the way browsers do', () => {
  assert.deepEqual(messages('<input type="range" ag-var="x"><b ag-text="x">50</b>'), []);
  assert.deepEqual(messages('<input type="range" ag-var="x" min="0" max="10" step="4" value="9"><b ag-text="x">8</b>'), []);
  assert.deepEqual(messages('<select ag-var="s" ag-type="number"><option>1<option selected>2</select><b ag-text="s * 2">4</b>'), []);
  const radios = '<input type="radio" ag-var="r" value="a"><input type="radio" ag-var="r" value="b">';
  assert.deepEqual(messages(`${radios}<p ag-show="r == ''">?</p><button ag-set="r = 'b'">b</button><button ag-set="r = ''">x</button>`), []);
  only(`${radios}<button ag-set="r = 'c'">c</button>`, /no option "c"\. Options: a, b/);
});

test('requires the script, safe containers and valid formats', () => {
  assert.match(check(USERS)[0].message, /does not load AglaeaJS/);
  only(`${USERS}<p ag-text="users">1,000 <b>x</b></p>`, /would remove/);
  only(`${USERS}<b ag-text="users" ag-format="money">1,000</b>`, /Unknown ag-format/);
  only(`${USERS}<button ag-copy="users nope">x</button>`, /Unknown variable "nope"/);
});

const TABS = '<div ag-tabs="plan"><section id="a"><h3>A</h3></section><section id="b"><h3>B</h3></section></div>';
const STEPS = '<ol ag-steps="step"><li>1</li><li>2</li></ol>';
const table = (rows, options = 'sort', head = '<th>Name</th><th ag-filter="team">Team</th><th>Cost</th>') =>
  `<table ag-table="${options}"><thead><tr>${head}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const ROWS = [['a', 'X', '$1,200'], ['b', 'Y', '$30'], ['c', 'X', '—']];

test('checks tabs and steps', () => {
  assert.deepEqual(messages(`${TABS}${STEPS}<button ag-set="plan = 'b'; step = step + 1">x</button><button ag-copy="plan step">c</button>`), []);
  only(`${TABS}<button ag-set="plan = 'c'">x</button>`, /no option "c"\. Options: a, b/);
  only(`${STEPS}<button ag-set="step = 3">x</button>`, /goes from 1 to 2, cannot set it to 3/);
  only(TABS.replace(' id="b"', ''), /has no id/);
  only(TABS.replace('<h3>B</h3>', 'B'), /has no title/);
  only(TABS.replace('id="b"', 'id="a"'), /"a" is used more than once/);
  only(`${STEPS}${TABS.replace('plan', 'step')}`, /declared twice/);
  only('<div ag-steps="s"><p>1</p></div>', /at least two/);
  only(`${TABS}<a href="#b" ag-set="plan = 'b'">b</a>`, /Remove ag-set; a link to the id of a tab/);
  only(`<input type="hidden" ag-var="plan" value="a">${TABS}`, /already declares it/);
});

test('checks tables', () => {
  assert.deepEqual(messages(`${table(ROWS, 'sort search')}<button ag-set="team = 'X'">x</button><button ag-copy="team">c</button>`), []);
  only(`${table(ROWS)}<button ag-set="team = 'Z'">x</button>`, /no option "Z"/);
  only(table([...ROWS, ['d', 'X']]), /2 cells, but the table has 3 columns/);
  only(table(ROWS, 'filter', '<th>N</th><th>T</th><th>C</th>'), /Unknown option "filter".*ag-filter/);
  only(table([['a', 'X', '10 KB'], ['b', 'X', '2 MB']]), /different units/);
  only(table([['a', 'X', '1/2/2026'], ['b', 'X', '12/1/2025']]), /dates in "Cost".*YYYY-MM-DD/);
  only('<table ag-table="sort"><tr><td>1</td></tr></table>', /one <thead> row/);
  only('<table><tr><th ag-filter="x">a</th></tr></table>', /only works on a <th> inside a table with ag-table/);
});

test('sorts values with an error margin or a range', () => {
  const numbers = (...texts) => asNumbers(texts);
  assert.deepEqual(numbers('1,240 ± 30 ms', '980 ± 20 ms', '—'), [1240, 980, null]);
  assert.deepEqual(numbers('-3.1 ± 0.2', '−10 ± 1', '2'), [-3.1, -10, 2]);
  assert.deepEqual(numbers('12.4 ms ± 0.8 ms', '12.35 ms'), [12.4, 12.35]);
  assert.deepEqual(numbers('12.4 (11.6–13.2) ms', '9.1 ms (n = 5)'), [12.4, 9.1]);
  assert.deepEqual(numbers('5% +/- 1%', '12%'), [5, 12]);
  assert.deepEqual(numbers('1.2e-3', '4E2'), [0.0012, 400]);
  assert.equal(numbers('1 ± 0.1 s', '980 ± 20 ms'), null);
  assert.equal(numbers('2026-01-02', '2026-01-03'), null);
  only(table([['a', 'X', '1 ± 0.1 s'], ['b', 'X', '980 ± 20 ms']]), /cannot be read as numbers in one unit/);
  only(table([['a', 'X', '1.2 × 10⁻³'], ['b', 'X', '4']]), /cannot be read as numbers in one unit/);
});

test('checks links inside the page', () => {
  assert.deepEqual(messages(`${TABS}<a href="#b">b</a><a href="#top">top</a><a href="#">x</a><a href="https://a.test/#z">z</a>`), []);
  assert.deepEqual(messages(`<p id="圖1">x</p><a href="#%E5%9C%961">1</a>`), []);
  only('<p id="fig-1">x</p><a href="#fig-2">2</a>', /goes to "#fig-2".*Did you mean "#fig-1"/);
});

test('checks ag-copy with an id', () => {
  assert.deepEqual(messages('<pre id="cmd">ls</pre><button ag-copy="#cmd">c</button>'), []);
  only('<button ag-copy="#cmd">c</button>', /No element has the id "cmd"/);
  only('<pre id="cmd">ls</pre><button ag-copy="#cmd x">c</button>', /either one #id or a list/);
});

test('accepts every example in the agent guide', () => {
  const guide = readFileSync(new URL('../../docs/agent-guide.md', import.meta.url), 'utf8');
  const [full, ...recipes] = [...guide.matchAll(/```html\n([^]*?)```/g)].map(([, html]) => html);
  assert.deepEqual(check(full), []);
  assert.ok(recipes.length >= 4);
  for (const recipe of recipes) assert.deepEqual(messages(recipe), [], recipe);
});

const FIGURE = '<figure id="f"><table><tr><td>840 ± 35 ms</td></tr></table><figcaption>Down to 840 ms, n = 5, ± is the standard deviation.</figcaption></figure>';
const claim = (status, body, id = 'c') => `<section ag-claim="${status}" id="${id}"><h2>Faster</h2>${body}</section>`;

test('checks that claims lead to evidence', () => {
  const link = '<a href="#f">Table 1</a>';
  assert.deepEqual(messages(claim('supported', link) + FIGURE), []);
  assert.deepEqual(messages(claim('refuted', FIGURE)), []);
  assert.deepEqual(messages(claim('supported', '<a href="https://example.com/study">Study</a>')), []);
  assert.deepEqual(messages(claim('open', 'No data yet')), []);
  only(claim('supported', 'Trust me'), /does not lead to any evidence .*use "open"/);
  only(claim('refuted', '<a href="#c">Itself</a>'), /does not lead to any evidence/);
  only(claim('supported', '<a href="#other">Other claim</a>') + claim('open', '', 'other'), /does not lead to any evidence/);
  only(claim('suported', link) + FIGURE, /cannot be "suported" .*"supported"/);
  only(claim('likely', link) + FIGURE, /Use one of: supported, refuted, open/);
  only(`<p ag-claim="open">Unknown</p>`, /has no id/);
  // The mark alone needs no script.
  assert.deepEqual(check(`<!doctype html><html lang="en"><title>T</title>${claim('open', '')}`), []);
});

test('checks the captions of evidence, once each', () => {
  const link = '<a href="#f">Table 1</a>';
  const two = claim('supported', link) + claim('refuted', link, 'd');
  only(two + FIGURE.replace(/<figcaption>.*<\/figcaption>/, ''), /evidence has no caption/);
  only(two + FIGURE.replace(', ± is the standard deviation', ''), /does not say what ± means/);
  only(claim('supported', link) + '<table id="f"><tr><td>1</td></tr></table>', /evidence has no caption/);
  assert.deepEqual(messages(claim('supported', link) + '<table id="f"><caption>One, n = 3</caption><tr><td>1</td></tr></table>'), []);
  assert.deepEqual(messages(claim('supported', link) + FIGURE.replace(' id="f"', '').replace('<table', '<table id="f"')), []);
  // Figures that no claim uses are left alone.
  assert.deepEqual(messages('<figure><table><tr><td>1</td></tr></table></figure>'), []);
});

test('lists claims next to their evidence', () => {
  const html = page(claim('supported', '<p>840 ms. <a href="#f">Table 1</a>, <a href="https://example.com/s">study</a>, <a href="#f">again</a></p>') + '\n' + FIGURE + claim('open', '', 'd'));
  assert.deepEqual(claims(html), [
    {
      line: 2, status: 'supported', text: 'Faster 840 ms. Table 1, study, again',
      evidence: [{ line: 3, id: 'f', text: 'Down to 840 ms, n = 5, ± is the standard deviation.', rows: ['840 ± 35 ms'] }, { url: 'https://example.com/s' }],
    },
    { line: 3, status: 'open', text: 'Faster', evidence: [] },
  ]);
});
