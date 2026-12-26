// The restricted expression language shared by the browser runtime and the checker.
// It parses to a small tree and is evaluated directly, so it never needs eval.

const round = (x, digits = 0) => {
  const scale = 10 ** digits;
  return Math.round(x * scale) / scale;
};

// name -> [implementation, minimum arguments, maximum arguments]
const FUNCTIONS = {
  min: [Math.min, 1, Infinity],
  max: [Math.max, 1, Infinity],
  round: [round, 1, 2],
  floor: [Math.floor, 1, 1],
  ceil: [Math.ceil, 1, 1],
  abs: [Math.abs, 1, 1],
  sqrt: [Math.sqrt, 1, 1],
  pow: [Math.pow, 2, 2],
  log: [Math.log, 1, 1],
  exp: [Math.exp, 1, 1],
};

/** Lists the variables an expression uses, in the order they appear. */
export const namesIn = (tree) => (tree.type === 'name' ? [tree.name] : (tree.args ?? []).flatMap(namesIn));

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const fail = (message) => {
  throw new Error(message);
};

const TOKEN =
  /\s*(?:(\d+(?:\.\d+)?|\.\d+)|('[^']*'|"[^"]*")|([A-Za-z_]\w*)|(===|!==|\*\*|[<>=!]=|&&|\|\||[-+*/%<>!?:(),;=.]))/y;

function tokenize(source) {
  const tokens = [];
  const end = source.trimEnd().length;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < end) {
    const at = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match) fail(`Unexpected "${source.slice(at).trim()[0]}" in "${source.trim()}"`);
    const [, number, string, name, op] = match;
    if (number) tokens.push({ type: 'number', value: +number });
    else if (string) tokens.push({ type: 'string', value: string.slice(1, -1) });
    else if (name) tokens.push({ type: 'name', value: name });
    else tokens.push({ type: 'op', value: op === '===' ? '==' : op === '!==' ? '!=' : op });
  }
  return tokens;
}

const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];

function parser(source) {
  const tokens = tokenize(source);
  let index = 0;

  const where = `in "${source.trim()}"`;
  const isOp = (op) => tokens[index]?.type === 'op' && tokens[index].value === op;
  const take = (op) => isOp(op) && !!++index;
  const expect = (op) => take(op) || fail(`Expected "${op}" ${where}`);
  const done = () => index >= tokens.length;

  function ternary() {
    const test = binary(0);
    if (!take('?')) return test;
    const yes = ternary();
    expect(':');
    return { type: 'if', args: [test, yes, ternary()] };
  }

  function binary(level) {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    while (tokens[index]?.type === 'op' && LEVELS[level].includes(tokens[index].value)) {
      const op = tokens[index++].value;
      left = { type: 'binary', op, args: [left, binary(level + 1)] };
    }
    return left;
  }

  function unary() {
    if (take('-')) return { type: 'negate', args: [unary()] };
    if (take('!')) return { type: 'not', args: [unary()] };
    const base = primary();
    return take('**') ? { type: 'binary', op: '**', args: [base, unary()] } : base;
  }

  function primary() {
    const token = tokens[index++];
    if (!token) fail(`Incomplete expression ${where}`);
    if (token.type === 'number' || token.type === 'string') return { type: 'value', value: token.value };
    if (token.type === 'name') {
      const { value: name } = token;
      if (name === 'true' || name === 'false') return { type: 'value', value: name === 'true' };
      if (isOp('.')) {
        const next = tokens[index + 1]?.value;
        fail(
          name === 'Math' && has(FUNCTIONS, next)
            ? `Use ${next}(...) instead of Math.${next}(...) ${where}`
            : `Property access is not supported: "${name}.${next ?? ''}" ${where}`,
        );
      }
      if (!take('(')) return { type: 'name', name };
      if (!has(FUNCTIONS, name)) {
        fail(`Unknown function "${name}" ${where}. Available: ${Object.keys(FUNCTIONS).join(', ')}`);
      }
      const args = [];
      if (!isOp(')')) do args.push(ternary()); while (take(','));
      expect(')');
      const [, least, most] = FUNCTIONS[name];
      if (args.length < least || args.length > most) fail(`Wrong number of arguments for ${name}() ${where}`);
      return { type: 'call', name, args };
    }
    if (token.value === '(') {
      const inner = ternary();
      expect(')');
      return inner;
    }
    return fail(`Unexpected "${token.value}" ${where}`);
  }

  return { ternary, take, expect, done, isOp, next: () => tokens[index++], where };
}

/** Parses a single expression, such as `cost > 2000`. */
export function parseExpression(source) {
  const p = parser(source);
  const tree = p.ternary();
  if (p.isOp('=')) fail(`Use "==" to compare ${p.where}`);
  if (!p.done()) fail(`Unexpected "${p.next().value}" ${p.where}`);
  return tree;
}

/** Parses `name = expression; ...`, as used by ag-let and ag-set. */
export function parseAssignments(source) {
  const p = parser(source);
  const list = [];
  while (!p.done()) {
    if (p.take(';')) continue;
    const name = p.next();
    if (name.type !== 'name' || !p.take('=')) fail(`Expected "name = expression" ${p.where}`);
    if (['true', 'false'].includes(name.value) || has(FUNCTIONS, name.value)) {
      fail(`"${name.value}" is reserved and cannot be a variable name`);
    }
    list.push({ name: name.value, tree: p.ternary() });
    if (!p.done()) p.expect(';');
  }
  return list.length ? list : fail('Expected "name = expression", got nothing');
}

/** How far an ag-set moves a step variable, such as 1 for `step = step + 1`. Returns 0 for anything else. */
export function moveOf(source, name) {
  for (const { name: target, tree } of parseAssignments(source)) {
    const [from, by] = tree.args ?? [];
    if (target !== name || from?.name !== name || by?.type !== 'value' || !/^[+-]$/.test(tree.op)) continue;
    return tree.op === '+' ? by.value : -by.value;
  }
  return 0;
}

const BLOCKED = /^(on|(data-)?ag-|(xlink:)?href$|src|style$|(form)?action$|data$|poster$|ping$|background$|content$|http-equiv$)/i;

/** Parses `attribute: expression; ...`, as used by ag-attr. */
export function parseAttributes(source) {
  const list = (source.match(/(?:'[^']*'|"[^"]*"|[^;'"]|['"])+/g) ?? [])
    .filter((part) => part.trim())
    .map((part) => {
      const [, name, expression] =
        /^\s*(--[\w-]+|(?:xlink:|xml:)?[A-Za-z_][\w.-]*)\s*:([^]*)$/.exec(part) ?? fail(`Expected "attribute: expression" in "${part.trim()}"`);
      if (BLOCKED.test(name)) fail(`ag-attr cannot change "${name}"`);
      return { name, tree: parseExpression(expression) };
    });
  return list.length ? list : fail('Expected "attribute: expression", got nothing');
}

export const isName = (name) => /^[A-Za-z_]\w*$/.test(name) && !/^(true|false)$/.test(name) && !has(FUNCTIONS, name);

const numbers = (op, values) => {
  for (const value of values) {
    if (typeof value !== 'number') fail(`"${op}" needs numbers, got ${typeof value} ${JSON.stringify(value)}`);
  }
  return values;
};

const sameType = (op, a, b) => {
  if (typeof a !== typeof b) {
    fail(`"${op}" compares ${typeof a} ${JSON.stringify(a)} with ${typeof b} ${JSON.stringify(b)}`);
  }
};

/** Evaluates a tree. `get` returns the value of a variable or throws. */
export function evaluate(tree, get) {
  const { type, args } = tree;
  if (type === 'value') return tree.value;
  if (type === 'name') return get(tree.name);
  const run = (i) => evaluate(args[i], get);
  if (type === 'if') return run(0) ? run(1) : run(2);
  if (type === 'not') return !run(0);
  if (type === 'negate') return -numbers('-', [run(0)])[0];
  if (type === 'call') return FUNCTIONS[tree.name][0](...numbers(`${tree.name}()`, args.map((_, i) => run(i))));

  const { op } = tree;
  if (op === '&&') return run(0) && run(1);
  if (op === '||') return run(0) || run(1);
  const a = run(0);
  const b = run(1);
  if (op === '+' && (typeof a === 'string' || typeof b === 'string')) return `${a}${b}`;
  if ('== != < > <= >='.split(' ').includes(op)) sameType(op, a, b);
  else numbers(op, [a, b]);
  switch (op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return a / b;
    case '%': return a % b;
    default: return a ** b;
  }
}
