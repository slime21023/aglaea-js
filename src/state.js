import { evaluate } from './expr.js';

/** Holds the page's variables. Shared by the runtime and the checker. */
export function createState() {
  const values = new Map();
  const initial = new Map();
  const derived = new Map();
  const active = new Set();

  function get(name) {
    if (values.has(name)) return values.get(name);
    if (!derived.has(name)) throw new Error(`Unknown variable "${name}"`);
    if (active.has(name)) throw new Error(`Circular reference: ${[...active, name].join(' -> ')}`);
    active.add(name);
    try {
      return evaluate(derived.get(name), get);
    } finally {
      active.delete(name);
    }
  }

  return {
    values,
    initial,
    derived,
    get,
    declare(name, value, start = value) {
      if (derived.has(name)) throw new Error(`"${name}" is already declared by ag-let`);
      if (values.has(name)) {
        if (typeof value !== typeof values.get(name)) throw new Error(`"${name}" is bound to controls of different types`);
        return;
      }
      values.set(name, value);
      initial.set(name, start);
    },
    derive(name, tree) {
      if (values.has(name) || derived.has(name)) throw new Error(`"${name}" is declared twice`);
      derived.set(name, tree);
    },
    /** Returns true when the value changed. */
    set(name, value) {
      if (derived.has(name)) throw new Error(`"${name}" is read-only because ag-let computes it`);
      if (!values.has(name)) throw new Error(`Unknown variable "${name}"`);
      const old = values.get(name);
      if (typeof old !== typeof value) throw new Error(`"${name}" is a ${typeof old}, cannot set it to ${typeof value} ${JSON.stringify(value)}`);
      if (Object.is(old, value)) return false;
      values.set(name, value);
      return true;
    },
  };
}
