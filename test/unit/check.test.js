import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../../src/check.js';

const page = (body) => `<!doctype html><html lang="en"><title>T</title><script src="aglaea.min.js"></script>\n${body}`;
const USERS = '<input type="range" ag-var="users" min="100" max="10000" value="1000">';
const messages = (body) => check(page(body)).map(({ level, message, fix }) => `${level}: ${message} | ${fix ?? ''}`);
const only = (body, pattern) => {
  const found = messages(body);
  assert.equal(found.length, 1, found.join('\n'));
  assert.match(found[0], pattern);
};

test('accepts the example report', () => {
  assert.deepEqual(check(readFileSync(new URL('../../examples/cost-report.html', import.meta.url), 'utf8')), []);
});

test('reports the position and a likely fix', () => {
  const [problem] = check(page(`${USERS}\n<p>\n  <b ag-text="usres">1,000</b></p>`));
  assert.deepEqual(problem, {
    level: 'error', line: 4, column: 6, message: 'ag-text: Unknown variable "usres"', fix: 'Did you mean "users"?',
  });
});

test('finds misspelled, planned and data- attributes', () => {
  only(`${USERS}<b ag-txt="users"></b>`, /Unknown attribute ag-txt .*"ag-text"/);
  only('<div ag-tabs="plan"></div>', /ag-tabs is not available in this version/);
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
  only('<input type="radio" ag-var="r" value="a">', /No radio button for "r" is selected/);
});

test('requires the script, safe containers and valid formats', () => {
  assert.match(check(USERS)[0].message, /does not load AglaeaJS/);
  only(`${USERS}<p ag-text="users">1,000 <b>x</b></p>`, /would remove/);
  only(`${USERS}<b ag-text="users" ag-format="money">1,000</b>`, /Unknown ag-format/);
  only(`${USERS}<button ag-copy="users nope">x</button>`, /Unknown variable "nope"/);
});

test('accepts the example in the agent guide', () => {
  const guide = readFileSync(new URL('../../docs/agent-guide.md', import.meta.url), 'utf8');
  assert.deepEqual(check(/```html\n([^]*?)```/.exec(guide)[1]), []);
});
