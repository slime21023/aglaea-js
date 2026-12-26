# 工具

[English](../en/tools.md) · 繁體中文

## 載入函式庫

從 jsDelivr 載入，版本要寫完整：

```html
<script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.3/dist/aglaea.min.js"></script>
```

[版本頁](https://github.com/slime21023/aglaea-js/releases)有附 SRI（`integrity`）的標籤可以複製，也能下載檔案。

以下指令需要 Node.js 20 以上。套件沒有發佈到 npm，`npx` 會從 GitHub 取得。

## check

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.3 check report.html
```

不開瀏覽器就能找出錯誤。每則訊息會寫出位置和問題，能判斷修法時也會附上 `fix`：

```text
report.html:11:24 error: ag-text: Unknown variable "user"
  fix: Did you mean "users"?
1 errors, 0 warnings
```

- 可以一次檢查多個檔案。
- `--json` 會輸出清單，每項有 `file`、`level`、`line`、`column`、`message` 和 `fix`。沒有建議修法時不會有 `fix`。
- 沒有錯誤時結束代碼是 0，有錯誤是 1，指令寫錯或檔案讀不到是 2。警告不影響結束代碼。

## inline

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.3 inline report.html
```

把報告打包成一個檔案，適合離線使用，或放在 Claude artifact 等不允許載入外部腳本的地方。`check` 通過後再執行。它會直接改寫原檔，要另存就加上 `-o output.html`。

- **會嵌入：** 函式庫、報告旁邊的 CSS 檔，以及這些 CSS 用到的本機圖片與字型。
- **不會嵌入：** 其他網站的 CSS、`<img>` 圖片和 `@import`。指令會列出還在檔案外的項目。
- **使用 Tailwind 時：** 先完成下面的步驟。

### 離線使用 Tailwind

從 CDN 載入的 Tailwind 腳本會在瀏覽器裡產生樣式，必須連網。要離線使用，請改為產生 CSS 檔，以下適用 Tailwind 4：

1. 在 `report.html` 旁邊建立 `tailwind.css`，內容是 `@import "tailwindcss";`。報告裡如果有 `<style type="text/tailwindcss">`，把內容移過去，並從報告刪除。
2. 把報告裡的 Tailwind `<script>` 換成 `<link rel="stylesheet" href="report.css">`。
3. 在該資料夾執行：

```sh
npm install tailwindcss @tailwindcss/cli
npx @tailwindcss/cli -i tailwind.css -o report.css --minify
npx github:slime21023/aglaea-js#v0.3.0-beta.3 inline report.html -o output.html
```

分享的是 `output.html`。修改 `report.html` 後，要重新執行後兩行。

## 連動圖表庫

只有這時才需要寫 JS，腳本放在 AglaeaJS 之後：

```js
const stop = Aglaea.watch(['users', 'cost'], ({ users, cost }) => {
  // 頁面就緒後先執行一次，之後數值改變時再執行。在這裡更新圖表。
});
Aglaea.set('users', 5000); // 從圖表反向改變變數，需在頁面就緒後呼叫
Aglaea.get('cost');
```

呼叫 `stop()` 就停止更新。
