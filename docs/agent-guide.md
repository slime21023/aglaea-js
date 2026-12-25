# AglaeaJS：給 agent 的使用說明

用 `ag-*` 屬性讓單檔 HTML 報告可以互動，不必寫 JS。先寫一份沒有腳本也能讀的 HTML，再加屬性。

## 完整範例

```html
<!doctype html>
<html lang="zh-TW">
<head>
  <meta charset="utf-8">
  <title>成本評估</title>
  <script src="aglaea.min.js"></script>
</head>
<body>
<main ag-let="price = plan == 'pro' ? 0.5 : 0.3; cost = users * price">
  <label>使用者數
    <input type="range" ag-var="users" min="100" max="10000" step="100" value="1000">
    <output ag-text="users">1,000</output>
  </label>
  <label>方案
    <select ag-var="plan"><option value="basic" selected>基本版</option><option value="pro">專業版</option></select>
  </label>
  <p>每月成本：<strong ag-text="cost" ag-format="currency TWD 0">$300</strong></p>
  <svg viewBox="0 0 500 20" role="img" aria-label="每月成本">
    <rect height="20" width="30" ag-attr="width: cost / 10" />
  </svg>
  <p ag-show="cost > 2000" hidden>已超過每月預算。</p>
  <button ag-set="users = 8000; plan = 'pro'">看大型客戶情境</button>
  <button ag-copy="users plan cost">複製結果給 agent</button>
</main>
</body>
</html>
```

要做成單一檔案時，把 `aglaea.min.js` 的內容直接放進 `<script>`。

## 屬性

| 屬性 | 用在 | 作用 |
| --- | --- | --- |
| `ag-var="users"` | `input`、`select`、`textarea` | 綁定變數，初始值取自元素。range 和 number 是數字，checkbox 是 true 或 false，其餘是文字。`select` 或文字欄位要當數字時，加 `ag-type="number"`。沒有對應控制項的狀態用 `<input type="hidden" ag-var="panel" value="a">`，再以 `ag-set` 改變。 |
| `ag-let="cost = users * 3; vat = cost * 0.05"` | 任何元素 | 宣告唯讀的計算變數或常數，全頁都能使用。 |
| `ag-text="cost"` | 只含文字的元素 | 顯示結果。格式用 `ag-format`：`number 1`、`percent 0`、`currency TWD 0`，最後的數字是小數位數。不寫時，數字會加千分位並最多保留兩位小數，所以 1000 的初始文字是 `1,000`。`percent` 會自動乘以 100 並加上 `%`。 |
| `ag-show="cost > 2000"` | 任何元素 | 成立時才顯示。 |
| `ag-attr="width: cost / 10; fill: cost > 2000 ? 'red' : 'green'"` | 任何元素，含 SVG | 更新屬性。不能改事件、網址和 `style`。 |
| `ag-set="users = 8000; plan = 'pro'"` | `button` | 點擊時依序改變變數。 |
| `ag-copy="users plan cost"` | `button` | 複製變數，可包含 `ag-let` 的變數；留空則複製所有 `ag-var`。 |

`ag-*` 都可以改寫成 `data-ag-*`。

## 算式

- 可用：數字、`'文字'`、`true`、`false`、變數、`+ - * / % **`、`== != < > <= >=`、`&& || !`、`條件 ? a : b`、括號。
- 函式只有：`min max round floor ceil abs sqrt pow log exp`。`round(x)` 取整數，`round(x, 2)` 保留兩位小數。
- 不可用：`Math.round()`、`a.b`、`a[0]`、箭頭函式和其他 JS。
- 不會自動轉換型別：數字不能和文字比較，寫 `count == 3`，不要寫 `count == '3'`。

## 容易出錯的地方

1. **初始內容要正確。** `ag-text` 裡先寫好初始結果；一開始不成立的 `ag-show` 要加 `hidden`；`ag-attr` 控制的屬性也要先寫初始值。
2. **`ag-text` 會取代元素的全部文字。** 單位放在外面：`<b ag-text="cost">300</b> 元`。
3. **radio 每一顆都要寫 `ag-var`，** `name` 相同，並讓其中一顆有 `checked`。
4. **變數名稱只能用英數與底線，** 不能以數字開頭。
5. **之後才用 JS 加進頁面的元素不會生效。**

## 完成後檢查

```sh
npx aglaea-js check report.html
```

依照每則訊息的 `fix` 修正，直到顯示 `0 errors, 0 warnings`。

## 連動圖表庫

只有使用圖表庫時才需要 JS，腳本放在 AglaeaJS 之後：

```js
const stop = Aglaea.watch(['users', 'cost'], ({ users, cost }) => {
  // 頁面就緒後先執行一次，之後數值改變時再執行。在這裡更新圖表。
});
Aglaea.set('users', 5000); // 從圖表反向改變變數，需在頁面就緒後呼叫
Aglaea.get('cost');
```
