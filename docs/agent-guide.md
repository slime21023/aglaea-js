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

寫好並檢查後，用 `npx aglaea-js inline report.html` 把函式庫和樣式檔嵌進同一個檔案。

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
| `ag-copy="#prompt"` | `button` | 複製該 id 元素的文字，例如指令或提示詞。 |
| `ag-tabs="plan"` | 容器 | 每個直接子元素是一頁，要有 `id`（變數的值）；其中第一個 `h1` 到 `h6` 是頁籤文字，沒有標題時用 `aria-label`。初始顯示第一頁。用 `<a href="#該頁的id">` 就能連到並打開分頁，連到分頁裡的任何 `id` 也可以。放在最前面的標題只在列印時顯示，因為頁籤已有相同文字。 |
| `ag-steps="step"` | `ol` 或容器 | 每個直接子元素是一步，變數從 1 起算，自動加上前後按鈕。 |
| `ag-table="sort search stack"` | `table` | 排序、搜尋、手機上每列改成卡片，可只寫需要的。五欄以上建議加 `stack`。要有一列 `thead` 和一個 `tbody`，不能合併儲存格。空白與「—」永遠排在最後。 |
| `ag-filter="team"` | 上述表格的 `th` | 加上篩選選單。變數初始為 `''`，代表全部。 |
| `ag-value="1536"` | 上述表格的 `td` | 指定排序用的值。同一欄單位不同、使用 `× 10⁻³` 或日期不是 `YYYY-MM-DD` 時才需要。`12.4 ± 0.8 ms` 和 `12.4 (11.6–13.2) ms` 會依主要數值排序，不必加。 |

`ag-*` 都可以改寫成 `data-ag-*`。不要自己寫頁籤按鈕、上一步按鈕、搜尋框或排序箭頭，函式庫會加上，也會處理鍵盤操作、ARIA 角色與列印。`ag-tabs`、`ag-steps`、`ag-filter` 會自己宣告變數，不需要另寫 `ag-var`，也能用在 `ag-set`、`ag-copy` 和算式裡。

## 算式

- 可用：數字、`'文字'`、`true`、`false`、變數、`+ - * / % **`、`== != < > <= >=`、`&& || !`、`條件 ? a : b`、括號。
- 函式只有：`min max round floor ceil abs sqrt pow log exp`。`round(x)` 取整數，`round(x, 2)` 保留兩位小數。
- 不可用：`Math.round()`、`a.b`、`a[0]`、箭頭函式和其他 JS。
- 不會自動轉換型別：數字不能和文字比較，寫 `count == 3`，不要寫 `count == '3'`。

## 容易出錯的地方

1. **初始內容要正確。** `ag-text` 裡先寫好初始結果；一開始不成立的 `ag-show` 要加 `hidden`；`ag-attr` 控制的屬性也要先寫初始值。
2. **`ag-text` 會取代元素的全部文字。** 單位放在外面：`<b ag-text="cost">300</b> 元`。
3. **radio 每一顆都要寫 `ag-var` 和 `value`，** `name` 相同。都沒有 `checked` 時，變數是 `''`，表示尚未作答。
4. **變數名稱只能用英數與底線，** 不能以數字開頭。
5. **分頁和步驟的內容不要加 `hidden`。** 函式庫會處理，沒有腳本時才能全部讀到。
6. **之後才用 JS 加進頁面的元素不會生效。**

## 寫法範本

**註解：** 用瀏覽器原生的 popover。

```html
<p>先查<button popovertarget="cache-note">快取</button>。</p>
<div popover id="cache-note">暫時保存結果，下次不必重新計算。</div>
```

**步驟帶動圖：** 圖的屬性依步驟變數計算。

```html
<svg viewBox="0 0 300 40" role="img" aria-label="三個階段">
  <circle cy="20" r="12" cx="50" ag-attr="cx: step * 100 - 50" />
</svg>
<ol ag-steps="step"><li>接收</li><li>處理</li><li>回應</li></ol>
```

**自測與計分：**

```html
<main ag-let="score = (q1 == 'b' ? 1 : 0) + (q2 == 'a' ? 1 : 0)">
  <fieldset>
    <legend>快取的主要目的？</legend>
    <label><input type="radio" name="q1" ag-var="q1" value="a"> 節省空間</label>
    <label><input type="radio" name="q1" ag-var="q1" value="b"> 加快讀取</label>
  </fieldset>
  <p ag-show="q1 == 'b'" hidden>答對了。</p>
  <p ag-show="q1 != '' && q1 != 'b'" hidden>再想想。</p>
  <fieldset>
    <legend>資料更新後，快取應該？</legend>
    <label><input type="radio" name="q2" ag-var="q2" value="a"> 失效或更新</label>
    <label><input type="radio" name="q2" ag-var="q2" value="b"> 保持不變</label>
  </fieldset>
  <details><summary>看解說</summary>快取用空間換取時間，來源改變後要跟著更新。</details>
  <p>得分：<b ag-text="score">0</b> / 2</p>
</main>
```

**逐項審核：** 每項一組 radio，最後複製回傳。

```html
<fieldset>
  <legend>匯出改為背景工作</legend>
  <label><input type="radio" name="d1" ag-var="d1" value="採納"> 採納</label>
  <label><input type="radio" name="d1" ag-var="d1" value="修改"> 修改</label>
  <label><input type="radio" name="d1" ag-var="d1" value="略過"> 略過</label>
</fieldset>
<label>補充說明 <textarea ag-var="note1"></textarea></label>
<p ag-show="d1 == ''">還有項目尚未審核。</p>
<button ag-copy="d1 note1">複製審核結果給 agent</button>
```

**主題分頁：** 結論放在分頁外面，每頁一個主題，建議 3 到 6 頁。用一般連結從結論連到證據，再連回來。

```html
<p id="claim-1">加索引能讓匯出達標，依據是<a href="#fig-1">表 1</a>。</p>
<div ag-tabs="topic" aria-label="主題">
  <section id="database"><h2>資料庫</h2>
    <figure id="fig-1"><table><tr><th>加索引後</th><td>840 ± 35 ms</td></tr></table>
      <figcaption>表 1：實測，n = 5，± 為標準差。<a href="#claim-1">回到結論</a></figcaption></figure>
  </section>
  <section id="method"><h2>方法與來源</h2><p>每個條件重複執行五次。</p></section>
</div>
```

**並排比較：** 用 CSS grid，不需要 `ag-*`。

## 外觀

想要現成的報告版面時，載入樣式檔，並在 `main` 加上 `ag-look`。樣式檔放在自己的 `<style>` 前面，自己的樣式才會優先。

```html
<link rel="stylesheet" href="aglaea.min.css">
<script src="aglaea.min.js"></script>
...
<main ag-look>
  <header><h1>結論寫成標題</h1><p class="lead">一句摘要。</p><p class="meta">資料來源與日期</p></header>
  <section><h2>一節一個重點</h2><p>內文</p><aside><b>旁註標題</b>補充說明</aside></section>
</main>
```

`main` 的直接子元素用 `header`、`section`，或主題分頁的 `ag-tabs` 容器。預設就是簡潔版面，選項可以任意搭配，例如 `ag-look="serif compact"`：

| 選項 | 作用 | 適合 |
| --- | --- | --- |
| `serif` | 改用宋體 | 正式文件 |
| `compact` | 字和間距都縮小 | 內容多、要列印 |
| `cover` | 開場改成滿版色塊 | 對外分享 |
| `inline` | 旁註放在內文中，不放旁邊 | 沒有旁註，或旁註必讀 |

- **可用的 class：** `lead` 摘要、`meta` 次要資訊、`num` 數字欄靠右（`th` 和 `td` 都要加）、`good` 與 `bad` 狀態顏色、`primary` 最主要的按鈕。顏色只是輔助，狀態要寫成文字。
- **參照資訊：** 旁註用 `aside`，名詞用 popover，附錄用 `details`。
- **換顏色與尺寸：** 在自己的 `<style>` 用 `:root { --ag-accent: #0b6b57; }` 改變數。可改 `--ag-accent`、`--ag-on-accent`（強調色上的文字）、`--ag-bg`、`--ag-ink`、`--ag-muted`、`--ag-line`、`--ag-panel`、`--ag-good`、`--ag-bad`、`--ag-font`、`--ag-size`、`--ag-gap`、`--ag-width`、`--ag-side`、`--ag-radius`。深淺色要不同時，用 `light-dark(淺色, 深色)`。
- **SVG 圖表** 也能用這些變數，例如 `fill="var(--ag-accent)"`，深色模式會跟著變。

函式庫產生的控制項可以用 CSS 選取：`[aglaea-ui="tabs"]`、`[aglaea-ui="steps"]`、`[aglaea-ui="table"]`，以及排序標題 `[aglaea-sort]`。沒有用 `ag-look` 時，`--ag-accent` 和 `--ag-radius` 也能改這些控制項。

## 完成後檢查

```sh
npx aglaea-js check report.html
```

依照每則訊息的 `fix` 修正，直到顯示 `0 errors, 0 warnings`。檢查工具會找出連到不存在 `id` 的頁內連結，但不會判斷證據是否真的支持結論。交付前請逐一對照每個結論引用的數字、單位和條件。

## 連動圖表庫

只有使用圖表庫時才需要 JS，腳本放在 AglaeaJS 之後：

```js
const stop = Aglaea.watch(['users', 'cost'], ({ users, cost }) => {
  // 頁面就緒後先執行一次，之後數值改變時再執行。在這裡更新圖表。
});
Aglaea.set('users', 5000); // 從圖表反向改變變數，需在頁面就緒後呼叫
Aglaea.get('cost');
```
