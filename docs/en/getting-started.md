# Getting started

English · [繁體中文](../zh-TW/getting-started.md)

AglaeaJS makes a single-file HTML report interactive. Readers can adjust inputs, compare results and copy their choices back to an agent. You write HTML attributes; there is no JavaScript to write and nothing to build.

## Ask an agent to write a report

Paste this into your agent and change the last line:

```text
Read https://raw.githubusercontent.com/slime21023/aglaea-js/main/llms.txt and follow it to write a report as one HTML file.
Check the file and fix every problem before you give it to me.
Topic: compare our two pricing plans for 100 to 10,000 users.
```

The agent needs to be able to open web pages, and Node.js 20 or later to run the checker.

## Write one yourself

Save this as `report.html` and open it in a browser:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Cost estimate</title>
  <script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.2/dist/aglaea.min.js"></script>
</head>
<body>
<main ag-let="cost = users * 0.3">
  <label>Users <input type="range" ag-var="users" min="100" max="10000" step="100" value="1000"></label>
  <p>Monthly cost: $<b ag-text="cost">300</b></p>
  <p ag-show="cost > 2000" hidden>This is over budget.</p>
  <button ag-copy="users cost">Copy the result for the agent</button>
</main>
</body>
</html>
```

- `ag-var` turns the slider into a variable called `users`.
- `ag-let` calculates `cost` from it.
- `ag-text` shows the result, and `ag-show` shows the warning only when it applies.
- `ag-copy` copies the values as text.

Move the slider to 8,000 and press the button. The clipboard now holds:

```text
# Cost estimate

- Users (users): 8000 (initial: 1000)
- cost: 2400
```

Paste that into the conversation with your agent, and it knows what you chose.

## Check and share it

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 check report.html    # find mistakes
npx github:slime21023/aglaea-js#v0.3.0-beta.2 inline report.html   # put the library and CSS inside the file
```

After `inline`, the report works offline and can be sent as one file. See [Tools](tools.md).

## Next

- [Reference](reference.md): every attribute, the expression language and common mistakes.
- [Recipes](recipes.md): notes, quizzes, reviews, research reports and more.
- [Controls and styling](controls-and-styling.md): use your own markup and CSS.
