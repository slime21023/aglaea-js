# 參考

[English](../en/reference.md) · 繁體中文

用 `ag-*` 屬性讓單檔 HTML 報告可以互動，不必寫 JS。先寫一份沒有腳本也能讀的 HTML，再加屬性。

## 完整範例

```html
<!doctype html>
<html lang="zh-TW">
<head>
  <meta charset="utf-8">
  <title>成本評估</title>
  <script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.3/dist/aglaea.min.js"></script>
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

網址裡的版本要寫完整。要離線使用，或放在不允許載入外部腳本的地方，見 [`inline`](tools.md#inline)。

## 屬性

| 屬性 | 用在 | 作用 |
| --- | --- | --- |
| `ag-var="users"` | `input`、`select`、`textarea` | 綁定變數，初始值取自元素。range 和 number 是數字，checkbox 是 true 或 false，其餘是文字。`select` 或文字欄位要當數字時，加 `ag-type="number"`。沒有對應控制項的狀態用 `<input type="hidden" ag-var="panel" value="a">`，再以 `ag-set` 改變。 |
| `ag-let="cost = users * 3; vat = cost * 0.05"` | 任何元素 | 宣告唯讀的計算變數或常數，全頁都能使用。 |
| `ag-text="cost"` | 只含文字的元素 | 顯示結果。格式用 `ag-format`：`number 1`、`percent 0`、`currency TWD 0`，最後的數字是小數位數。不寫時，數字會加千分位並最多保留兩位小數，所以 1000 的初始文字是 `1,000`。`percent` 會自動乘以 100 並加上 `%`。 |
| `ag-show="cost > 2000"` | 任何元素 | 成立時才顯示。頁內連結指向被隱藏的內容時，會把條件裡的變數恢復成初始值，讓內容出現。寫在 `ag-copy` 裡的變數是讀者的回答，不會被恢復。用在 `ag-table` 的列上時，搜尋列的列數會跟著更新。 |
| `ag-attr="width: cost / 10; fill: cost > 2000 ? 'red' : 'green'"` | 任何元素，含 SVG | 更新屬性。不能改事件、網址和 `style`；要依數值改變尺寸或顏色，就設定 CSS 變數，見[依數值改變尺寸](recipes.md#依數值改變尺寸)。結果改變時才會寫入，所以用 `open: all` 展開全部 `details` 後，讀者仍可自己收合。 |
| `ag-set="users = 8000; plan = 'pro'"` | `button` | 點擊時依序改變變數。 |
| `ag-copy="users plan cost"` | `button` | 複製變數，可包含 `ag-let` 的變數；留空則複製所有 `ag-var`。 |
| `ag-copy="#prompt"` | `button` | 複製該 id 元素的文字，例如指令或提示詞。 |
| `ag-tabs="plan"` | 容器 | 每個直接子元素是一頁，要有 `id`（變數的值）；其中第一個 `h1` 到 `h6` 是頁籤文字，沒有標題時用 `aria-label`。初始顯示第一頁。用 `<a href="#該頁的id">` 就能連到並打開分頁，連到分頁裡的任何 `id` 也可以。 |
| `ag-steps="step"` | `ol` 或容器 | 每個直接子元素是一步，變數從 1 起算，自動加上前後按鈕。 |
| `ag-table="sort search"` | `table` | 排序與搜尋，可只寫需要的。要有一列 `thead` 和一個 `tbody`，不能合併儲存格。空白與「—」永遠排在最後。 |
| `ag-filter="team"` | 上述表格的 `th` | 加上篩選選單。變數初始為 `''`，代表全部。 |
| `ag-value="1536"` | 上述表格的 `td` | 指定排序用的值。同一欄單位不同、使用 `× 10⁻³` 或日期不是 `YYYY-MM-DD` 時才需要。`12.4 ± 0.8 ms` 和 `12.4 (11.6–13.2) ms` 會依主要數值排序，不必加。 |

`ag-*` 都可以改寫成 `data-ag-*`。

頁籤、步驟按鈕、搜尋框、篩選選單和排序按鈕不必自己寫，函式庫會加上，也會處理鍵盤操作、ARIA 角色與列印。`<html lang>` 以 `zh` 開頭時，這些控制項顯示中文，其餘顯示英文。想用自己的標記和 class 時，見[控制項與樣式](controls-and-styling.md)。

`ag-tabs`、`ag-steps`、`ag-filter` 會自己宣告變數，不需要另寫 `ag-var`，也能用在 `ag-set`、`ag-copy` 和算式裡。

## 算式

- 可用：數字、`'文字'`、`true`、`false`、變數、`+ - * / % **`、`== != < > <= >=`、`&& || !`、`條件 ? a : b`、括號。
- 函式只有：`min max round floor ceil abs sqrt pow log exp`。`round(x)` 取整數，`round(x, 2)` 保留兩位小數。
- 不可用：`Math.round()`、`a.b`、`a[0]`、箭頭函式和其他 JS。
- 比較時不會自動轉換型別，寫 `count == 3`，不要寫 `count == '3'`。

## 容易出錯的地方

1. **初始內容要正確。** `ag-text` 裡先寫好初始結果；一開始不成立的 `ag-show` 要加 `hidden`；`ag-attr` 控制的屬性也要先寫初始值。
2. **`ag-text` 會取代元素的全部文字。** 單位放在外面：`<b ag-text="cost">300</b> 元`。
3. **radio 每一顆都要寫 `ag-var` 和 `value`，** `name` 相同。都沒有 `checked` 時，變數是 `''`，表示尚未作答。checkbox 則相反，每一個都要用不同的變數。
4. **變數名稱只能用英文字母、數字與底線，** 不能以數字開頭。
5. **分頁和步驟的內容不要加 `hidden`。** 函式庫會處理，沒有腳本時才能全部讀到。
6. **不要用 `class="hidden"`、`d-none` 或 `display: none` 隱藏 `ag-show`、分頁和步驟。** 函式庫不會移除它們，內容會永遠不出現。`ag-show` 用 `hidden` 屬性。
7. **之後才用 JS 加進頁面的元素不會生效。**

## 完成後檢查

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.3 check report.html
```

依照每則訊息的 `fix` 修正，直到顯示 `0 errors, 0 warnings`。檢查工具會找出失效的頁內連結，但不會判斷證據是否真的支持主張。交付前請逐一對照每項主張引用的數字、單位和條件，不一致就修正報告。
