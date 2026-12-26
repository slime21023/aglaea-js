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
- **只管行為：** 外觀由頁面的 CSS 決定，函式庫不帶任何主題。
- **可事先檢查：** `aglaea-js check` 不開瀏覽器就能指出錯誤位置與修法。

用法見 [給 agent 的使用說明](docs/agent-guide.md)，範例見 [決策報告](examples/decision-report.html)、[研究報告](examples/research-report.html)、[成本評估](examples/cost-report.html) 與 [效能檢視](examples/review-report.html)（先執行 `npm run build`）。

## 功能

| 類別 | 屬性 |
| --- | --- |
| 變數與顯示 | `ag-var`、`ag-let`、`ag-text`、`ag-show`、`ag-attr`、`ag-set` |
| 文件 | `ag-tabs`、`ag-steps`、`ag-table`、`ag-copy` |
| 主張 | `ag-claim`，只供檢查與樣式選取，沒有互動 |

列印時會展開所有分頁、步驟、註解與 `<details>`，並隱藏複製按鈕。註解、自測與逐項審核不需要專用屬性，寫法範本在使用說明裡。

```sh
aglaea-js check report.html    # 檢查
aglaea-js claims report.html   # 把每項主張和證據並列，供人或 agent 對照
aglaea-js inline report.html   # 把函式庫嵌進報告
```

目前尚未發佈到 npm。

## 開發

```sh
npm install
npm run build         # 產生 dist/aglaea.min.js，壓縮後超過 10 KB 會失敗
npm test              # 單元測試
npm run test:browser  # 需先執行 npx playwright install；以 BROWSER=firefox 或 webkit 切換
```

## 授權

[MIT](LICENSE)
