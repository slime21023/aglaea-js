# 快速上手

[English](../en/getting-started.md) · 繁體中文

AglaeaJS 讓單檔 HTML 報告可以互動。讀者可以調整參數、比較結果，再把選擇複製回去給 agent。只要寫 HTML 屬性，不必寫 JavaScript，也不必建置。

## 請 agent 寫報告

把這段貼給你的 agent，並改掉最後一行：

```text
閱讀 https://raw.githubusercontent.com/slime21023/aglaea-js/main/llms.txt ，依照說明寫一份單一 HTML 檔的報告，使用繁體中文。
交付前先檢查檔案，並修正所有問題。
主題：比較兩種收費方案在 100 到 10,000 位使用者時的成本。
```

agent 要能開啟網頁，並有 Node.js 20 以上才能執行檢查工具。

## 自己寫一份

把這段存成 `report.html`，用瀏覽器打開：

```html
<!doctype html>
<html lang="zh-TW">
<head>
  <meta charset="utf-8">
  <title>成本評估</title>
  <script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.2/dist/aglaea.min.js"></script>
</head>
<body>
<main ag-let="cost = users * 0.3">
  <label>使用者數 <input type="range" ag-var="users" min="100" max="10000" step="100" value="1000"></label>
  <p>每月成本：<b ag-text="cost">300</b> 元</p>
  <p ag-show="cost > 2000" hidden>已超過預算。</p>
  <button ag-copy="users cost">複製結果給 agent</button>
</main>
</body>
</html>
```

- `ag-var` 把滑桿變成名為 `users` 的變數。
- `ag-let` 用它算出 `cost`。
- `ag-text` 顯示結果，`ag-show` 只在超過預算時顯示提醒。
- `ag-copy` 把數值複製成文字。

把滑桿拉到 8,000，再按下按鈕，剪貼簿裡會是：

```text
# 成本評估

- 使用者數 (users): 8000 (initial: 1000)
- cost: 2400
```

貼回和 agent 的對話，它就知道你選了什麼。

## 檢查與分享

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 check report.html    # 找出錯誤
npx github:slime21023/aglaea-js#v0.3.0-beta.2 inline report.html   # 把函式庫和 CSS 嵌進檔案
```

執行 `inline` 後，報告可以離線使用，也能當成一個檔案傳給別人。詳見[工具](tools.md)。

## 接著閱讀

- [參考](reference.md)：所有屬性、算式語法和容易出錯的地方。
- [寫法範本](recipes.md)：註解、自測、逐項審核、研究報告等。
- [控制項與樣式](controls-and-styling.md)：使用自己的標記和 CSS。
