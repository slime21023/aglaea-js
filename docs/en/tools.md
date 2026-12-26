# Tools

English · [繁體中文](../zh-TW/tools.md)

## Load the library

Use jsDelivr with the full version:

```html
<script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.2/dist/aglaea.min.js"></script>
```

The [releases page](https://github.com/slime21023/aglaea-js/releases) has a tag with SRI (`integrity`) to copy, and the file to download.

The commands below need Node.js 20 or later. The package is not on npm; `npx` gets it from GitHub.

## check

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 check report.html
```

Finds mistakes without opening a browser. Each message gives the line, the problem and, where it can, a `fix`:

```text
report.html:11:24 error: ag-text: Unknown variable "user"
  fix: Did you mean "users"?
1 errors, 0 warnings
```

- You can name several files.
- `--json` prints a list of `file`, `level`, `line`, `column`, `message` and `fix`. `fix` is left out when there is none.
- The exit code is 0 with no errors, 1 with errors, and 2 when the command itself is wrong or a file cannot be read. Warnings do not change it.

## inline

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 inline report.html
```

Puts everything into one file, for offline use or for places that block outside scripts, such as Claude artifacts. Run it after `check` passes. It changes the file itself; add `-o output.html` to write another file.

- **Included:** the library, CSS files next to the report, and local images and fonts used by those CSS files.
- **Not included:** CSS from other sites, `<img>` images and `@import`. The command lists what is still outside the file.
- **With Tailwind:** build the CSS first, then run `inline`.

## Connect a chart library

You need JavaScript only for this. Put your script after AglaeaJS:

```js
const stop = Aglaea.watch(['users', 'cost'], ({ users, cost }) => {
  // Runs once when the page is ready, then whenever a value changes. Update the chart here.
});
Aglaea.set('users', 5000); // Changes a variable from the chart. Call it after the page is ready.
Aglaea.get('cost');
```

`stop()` ends the updates.
