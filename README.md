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

列印時會展開所有分頁、步驟、註解與 `<details>`，並隱藏複製按鈕。註解、自測與逐項審核不需要專用屬性，寫法範本在使用說明裡。

頁籤、步驟按鈕、搜尋框與篩選選單，頁面有寫就用頁面的，沒寫才由函式庫產生。

## 使用

從 jsDelivr 載入，版本要寫完整：

```html
<script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.1/dist/aglaea.min.js"></script>
```

[版本頁](https://github.com/slime21023/aglaea-js/releases)有附 SRI 的標籤，也能下載檔案。檢查與嵌入需要 Node.js 20 以上：

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.1 check report.html    # 檢查
npx github:slime21023/aglaea-js#v0.3.0-beta.1 inline report.html   # 把函式庫和 CSS 嵌進報告，離線或 Claude artifact 適用
```

不發佈到 npm。

## 開發

```sh
npm install
npm run build         # 產生 dist/aglaea.min.js，壓縮後超過 10 KB 會失敗
npm test              # 單元測試
npm run test:browser  # 需先執行 npx playwright install；以 BROWSER=firefox 或 webkit 切換
```

## 發版

1. 執行 `npm version <版本> --no-git-tag-version`，並更新 README 與使用說明裡的版本。
2. 合併到 `main`。GitHub Actions 發現新版本後會測試、建置、建立標籤和 Release。

壓縮檔只放在版本標籤裡，不進 `main`。標籤發佈後不再移動，要修正就發新版本。

## 授權

[MIT](LICENSE)
