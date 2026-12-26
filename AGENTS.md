# Working on AglaeaJS

To write a report **with** AglaeaJS, read [llms.txt](llms.txt) instead. This file is for changing the library.

## Commands

```sh
npm ci
npm run build         # writes dist/aglaea.min.js; fails above 10 KB gzipped
npm test              # unit tests, including every example in the documents
npm run test:browser  # BROWSER=chromium (default), firefox or webkit
```

## Where things are

- `src/index.js`: browser entry. `src/expr.js`: the expression language. `src/check.js`: the checker. `src/inline.js`: `inline`.
- `src/expr.js`, `src/format.js`, `src/state.js` and `src/cells.js` are shared by the browser and the checker.
- `docs/en` and `docs/zh-TW`: the documents. `llms.txt`: the reading path for agents.

## Rules

- The library handles behaviour only. Do not add colours, fonts or layout.
- Never use `eval` or `new Function`. Keep the expression language small.
- When an attribute changes, update the runtime, the checker, its tests and both languages of the documents together.
- Pages in `docs/en` and `docs/zh-TW` have the same file names, the same sections in the same order, and the same examples with translated text.
- Reports in `examples/` are written in English.
- Do not commit `dist/`. To release, see "Releasing" in [README.md](README.md).
