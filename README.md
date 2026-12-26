# AglaeaJS

English · [繁體中文](README.zh-TW.md)

Lets agents write interactive single-file HTML reports and notes with HTML attributes. Readers adjust inputs, compare results and copy their choices back to the agent.

```html
<main ag-let="cost = users * 0.3">
  <label>Users <input type="range" ag-var="users" min="100" max="10000" value="1000"></label>
  <p>Monthly cost: $<b ag-text="cost">300</b></p>
  <p ag-show="cost > 2000" hidden>This is over budget.</p>
  <button ag-copy="users cost">Copy the result for the agent</button>
</main>
```

- **One script, no build:** it can be put inside the page and works offline.
- **No eval:** the expression language is deliberately small, so it runs on pages with strict security rules.
- **Readable without scripts:** the page is ordinary HTML.
- **Behaviour only:** your CSS decides how the page looks. The library has no theme.
- **Checked before opening:** `aglaea-js check` shows where a mistake is and how to fix it, without a browser.

## Use it with an agent

Give your agent this address and ask for a report:

```text
https://raw.githubusercontent.com/slime21023/aglaea-js/main/llms.txt
```

It tells the agent what to read, in what order, and how to check the result. An agent working inside this repository can open [llms.txt](llms.txt) directly.

## Documents

| Page | What it covers |
| --- | --- |
| [Getting started](docs/en/getting-started.md) | Ask an agent for a report, or write your first one |
| [Reference](docs/en/reference.md) | Every attribute, the expression language and common mistakes |
| [Recipes](docs/en/recipes.md) | Notes, quizzes, reviews and research reports |
| [Controls and styling](docs/en/controls-and-styling.md) | Your own markup, Tailwind and CSS |
| [Tools](docs/en/tools.md) | Loading, `check`, `inline` and chart libraries |

Examples, with text in Chinese: [decision report](examples/decision-report.html), [research report](examples/research-report.html), [cost estimate](examples/cost-report.html) and [performance review](examples/review-report.html). To open them from a clone, run `npm ci` and `npm run build` first.

## Load it

```html
<script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.2/dist/aglaea.min.js"></script>
```

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 check report.html    # find mistakes
npx github:slime21023/aglaea-js#v0.3.0-beta.2 inline report.html   # put the library and CSS inside the file
```

The commands need Node.js 20 or later. The package is not on npm.

## Development

```sh
npm ci
npm run build         # writes dist/aglaea.min.js; fails above 10 KB gzipped
npm test              # unit tests
npm run test:browser  # run npx playwright install first; choose with BROWSER=firefox or webkit
```

## Releasing

1. Run `npm version <version> --no-git-tag-version`, and update the version in both READMEs, `llms.txt` and `docs/`. `npm test` fails if one is missed.
2. Merge to `main`. GitHub Actions sees the new version, then tests, builds, and creates the tag and the release.

The built file is only in version tags, not in `main`. A published tag never moves; to fix something, release a new version.

## License

[MIT](LICENSE)
