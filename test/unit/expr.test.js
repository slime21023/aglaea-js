import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, parseAssignments, parseAttributes, parseExpression } from '../../src/expr.js';

const values = { users: 1000, plan: 'pro', on: true, step: 2 };
const get = (name) => {
  if (!Object.hasOwn(values, name)) throw new Error(`Unknown variable "${name}"`);
  return values[name];
};
const run = (source) => evaluate(parseExpression(source), get);

test('follows JavaScript precedence', () => {
  for (const source of ['1 + 2 * 3', '(1 + 2) * 3', '2 ** 3 ** 2', '10 - 4 - 3', '7 % 4 * 2', '-2 + 5', '1 < 2 == true', 'true || false && false', '.5 + 1.25']) {
    assert.equal(run(source), new Function(`return ${source}`)(), source);
  }
});

test('supports variables, conditions, functions and text', () => {
  assert.equal(run("plan == 'pro' ? users * 0.5 : users * 0.3"), 500);
  assert.equal(run("plan === 'pro' && !on"), false);
  assert.equal(run('round(10 / 3, 2)'), 3.33);
  assert.equal(run('min(users, max(1, 5), 9)'), 5);
  assert.equal(run("'Step ' + step"), 'Step 2');
});

test('rejects anything outside the language', () => {
  assert.throws(() => run('Math.round(users)'), /Use round\(\.\.\.\) instead of Math\.round/);
  assert.throws(() => run('users.length'), /Property access is not supported/);
  assert.throws(() => run('alert(1)'), /Unknown function "alert"/);
  assert.throws(() => run('constructor'), /Unknown variable/);
  assert.throws(() => run('constructor(1)'), /Unknown function/);
  assert.throws(() => run('users = 3'), /Use "==" to compare/);
  assert.throws(() => run('users['), /Unexpected "\["/);
  assert.throws(() => run('users +'), /Incomplete expression/);
  assert.throws(() => run('sqrt(1, 2)'), /Wrong number of arguments/);
});

test('does not convert types silently', () => {
  assert.throws(() => run("users == '1000'"), /compares number 1000 with string/);
  assert.throws(() => run('plan * 2'), /needs numbers/);
});

test('parses assignment and attribute lists', () => {
  assert.deepEqual(parseAssignments("a = 1; b = 'x;y=z';").map(({ name }) => name), ['a', 'b']);
  assert.equal(evaluate(parseAssignments("b = 'x;y=z'")[0].tree, get), 'x;y=z');
  assert.throws(() => parseAssignments('a: 1'), /name = expression/);
  assert.throws(() => parseAssignments('min = 1'), /reserved/);
  const list = parseAttributes("stroke-width: step; aria-label: on ? 'a:b;c' : 'no'");
  assert.deepEqual(list.map(({ name }) => name), ['stroke-width', 'aria-label']);
  assert.equal(evaluate(list[1].tree, get), 'a:b;c');
  for (const name of ['onclick', 'href', 'xlink:href', 'src', 'srcdoc', 'style', 'formaction', 'ag-text']) {
    assert.throws(() => parseAttributes(`${name}: 'x'`), /cannot change/, name);
  }
});
