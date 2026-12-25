# AglaeaJS

讓 agent 用 HTML 屬性寫出可操作的單檔報告與筆記。讀者可以調整參數、比較結果，再把選擇複製回去給 agent。

```html
<main ag-let="cost = users * 0.3">
  <label>使用者數 <input type="range" ag-var="users" min="100" max="10000" value="1000"></label>
  <p>每月成本：<b ag-text="cost">300</b> 元</p>
  <p ag-show="cost > 2000" hidden>已超過預算。</p>
  <button ag-copy="users cost">複製結果給 agent</button>
</main>
```

- **單一腳本、免建置：** 可以內嵌，離線也能用。
- **不用 eval：** 算式語法刻意受限，能在限制較嚴的頁面執行。
- **沒有腳本也能讀：** 頁面本身就是普通 HTML。
- **可事先檢查：** `aglaea-js check` 不開瀏覽器就能指出錯誤位置與修法。

用法見 [給 agent 的使用說明](docs/agent-guide.md)，範例見 [`examples/cost-report.html`](examples/cost-report.html)（先執行 `npm run build`）。

## 目前進度

0.1.0 包含變數、計算、顯示、設定值、複製回傳與檢查工具，尚未發佈到 npm。分頁、步驟、表格、註解、自測與列印樣式還沒有實作。

## 開發

```sh
npm install
npm run build         # 產生 dist/aglaea.min.js，壓縮後超過 10 KB 會失敗
npm test              # 單元測試
npm run test:browser  # Chromium 測試，需先執行 npx playwright install chromium
```

## 授權

[MIT](LICENSE)
