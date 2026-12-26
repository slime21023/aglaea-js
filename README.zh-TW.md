# AglaeaJS

[English](README.md) · 繁體中文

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

## 搭配 agent 使用

把這個網址交給 agent，請它寫報告：

```text
https://raw.githubusercontent.com/slime21023/aglaea-js/main/llms.txt
```

裡面會告訴 agent 該讀哪些文件、依什麼順序讀，以及如何檢查成果。已經在這個 repo 裡工作的 agent 可以直接打開 [llms.txt](llms.txt)。

## 文件

| 文件 | 內容 |
| --- | --- |
| [快速上手](docs/zh-TW/getting-started.md) | 請 agent 寫報告，或自己寫第一份 |
| [參考](docs/zh-TW/reference.md) | 所有屬性、算式語法和容易出錯的地方 |
| [寫法範本](docs/zh-TW/recipes.md) | 註解、自測、逐項審核與研究報告 |
| [控制項與樣式](docs/zh-TW/controls-and-styling.md) | 自備標記、Tailwind 與 CSS |
| [工具](docs/zh-TW/tools.md) | 載入、`check`、`inline` 與圖表庫 |

範例（內文為英文）：[決策報告](examples/decision-report.html)、[研究報告](examples/research-report.html)、[成本評估](examples/cost-report.html)與[效能檢視](examples/review-report.html)。下載 repo 後要打開範例，請先執行 `npm ci` 和 `npm run build`。

## 載入

```html
<script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.2/dist/aglaea.min.js"></script>
```

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 check report.html    # 找出錯誤
npx github:slime21023/aglaea-js#v0.3.0-beta.2 inline report.html   # 把函式庫和 CSS 嵌進檔案
```

指令需要 Node.js 20 以上。套件不發佈到 npm。

## 開發

```sh
npm ci
npm run build         # 產生 dist/aglaea.min.js，壓縮後超過 10 KB 會失敗
npm test              # 單元測試
npm run test:browser  # 需先執行 npx playwright install；以 BROWSER=firefox 或 webkit 切換
```

## 發版

1. 執行 `npm version <版本> --no-git-tag-version`，並更新兩份 README、`llms.txt` 和 `docs/` 裡的版本。漏改時 `npm test` 會失敗。
2. 合併到 `main`。GitHub Actions 發現新版本後會測試、建置、建立標籤和 Release。

壓縮檔只放在版本標籤裡，不進 `main`。標籤發佈後不再移動，要修正就發新版本。

## 授權

[MIT](LICENSE)
