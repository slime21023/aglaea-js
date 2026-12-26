# AglaeaJS：給 agent 的使用說明

用 `ag-*` 屬性讓單檔 HTML 報告可以互動，不必寫 JS。先寫一份沒有腳本也能讀的 HTML，再加屬性。

## 完整範例

```html
<!doctype html>
<html lang="zh-TW">
<head>
  <meta charset="utf-8">
  <title>成本評估</title>
  <script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@v0.3.0-beta.2/dist/aglaea.min.js"></script>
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

## 載入函式庫

- **一般網頁：** 用上面的 jsDelivr 網址，版本要寫完整。[版本頁](https://github.com/slime21023/aglaea-js/releases)有附上 SRI（`integrity`）的標籤可以複製。
- **離線使用，或放在 Claude artifact 等不允許載入外部腳本的地方：** 寫好並檢查後，用 `inline` 打包成一個檔案。它會嵌入函式庫、報告旁邊的 CSS 檔，以及 CSS 用到的本機圖片與字型。其他網站的 CSS、`<img>` 圖片和 `@import` 不會嵌入，指令會列出還在檔案外的項目。用 Tailwind 時，先產生 CSS 再打包。

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 inline report.html
```

## 屬性

| 屬性 | 用在 | 作用 |
| --- | --- | --- |
| `ag-var="users"` | `input`、`select`、`textarea` | 綁定變數，初始值取自元素。range 和 number 是數字，checkbox 是 true 或 false，其餘是文字。`select` 或文字欄位要當數字時，加 `ag-type="number"`。沒有對應控制項的狀態用 `<input type="hidden" ag-var="panel" value="a">`，再以 `ag-set` 改變。 |
| `ag-let="cost = users * 3; vat = cost * 0.05"` | 任何元素 | 宣告唯讀的計算變數或常數，全頁都能使用。 |
| `ag-text="cost"` | 只含文字的元素 | 顯示結果。格式用 `ag-format`：`number 1`、`percent 0`、`currency TWD 0`，最後的數字是小數位數。不寫時，數字會加千分位並最多保留兩位小數，所以 1000 的初始文字是 `1,000`。`percent` 會自動乘以 100 並加上 `%`。 |
| `ag-show="cost > 2000"` | 任何元素 | 成立時才顯示。頁內連結指向被隱藏的內容時，會把條件裡的變數恢復成初始值，讓內容出現。寫在 `ag-copy` 裡的變數是讀者的回答，不會被恢復。用在 `ag-table` 的列上時，搜尋列的列數會跟著更新。 |
| `ag-attr="width: cost / 10; fill: cost > 2000 ? 'red' : 'green'"` | 任何元素，含 SVG | 更新屬性。不能改事件、網址和 `style`；要依數值改變尺寸或顏色，就設定 CSS 變數，見「依數值改變尺寸」。結果改變時才會寫入，所以用 `open: all` 展開全部 `details` 後，讀者仍可自己收合。 |
| `ag-set="users = 8000; plan = 'pro'"` | `button` | 點擊時依序改變變數。 |
| `ag-copy="users plan cost"` | `button` | 複製變數，可包含 `ag-let` 的變數；留空則複製所有 `ag-var`。 |
| `ag-copy="#prompt"` | `button` | 複製該 id 元素的文字，例如指令或提示詞。 |
| `ag-tabs="plan"` | 容器 | 每個直接子元素是一頁，要有 `id`（變數的值）；其中第一個 `h1` 到 `h6` 是頁籤文字，沒有標題時用 `aria-label`。初始顯示第一頁。用 `<a href="#該頁的id">` 就能連到並打開分頁，連到分頁裡的任何 `id` 也可以。 |
| `ag-steps="step"` | `ol` 或容器 | 每個直接子元素是一步，變數從 1 起算，自動加上前後按鈕。 |
| `ag-table="sort search"` | `table` | 排序與搜尋，可只寫需要的。要有一列 `thead` 和一個 `tbody`，不能合併儲存格。空白與「—」永遠排在最後。 |
| `ag-filter="team"` | 上述表格的 `th` | 加上篩選選單。變數初始為 `''`，代表全部。 |
| `ag-value="1536"` | 上述表格的 `td` | 指定排序用的值。同一欄單位不同、使用 `× 10⁻³` 或日期不是 `YYYY-MM-DD` 時才需要。`12.4 ± 0.8 ms` 和 `12.4 (11.6–13.2) ms` 會依主要數值排序，不必加。 |

`ag-*` 都可以改寫成 `data-ag-*`。頁籤、步驟按鈕、搜尋框、篩選選單和排序按鈕不必自己寫，函式庫會加上，也會處理鍵盤操作、ARIA 角色與列印。想用自己的標記和 class 時，見「自備控制項」。`ag-tabs`、`ag-steps`、`ag-filter` 會自己宣告變數，不需要另寫 `ag-var`，也能用在 `ag-set`、`ag-copy` 和算式裡。

## 自備控制項

頁面有寫就用你的，沒寫的才由函式庫產生。適合 Tailwind 這類直接在元素上寫 class 的做法。

| 控制項 | 寫法 |
| --- | --- |
| 頁籤 | 在 `ag-tabs` 裡直接放一個 `role="tablist"` 的元素，每頁一顆 `<button aria-controls="該頁的id">`，順序和分頁相同。這時分頁可以沒有標題。 |
| 步驟按鈕 | `ag-set="step = step - 1"` 和 `ag-set="step = step + 1"` 兩顆都要寫，可放在任何位置。到頭尾時會自動加上 `aria-disabled="true"`。 |
| 搜尋框 | `<input type="search" aria-controls="表格的id">`，表格仍要寫 `ag-table="search"`。 |
| 篩選 | 用 `select`、radio 或 hidden input 寫 `ag-var="team"`，名稱和 `ag-filter="team"` 相同。值要和儲存格文字一致，`''` 代表全部。 |
| 列數 | `<output for="表格的id"></output>` |

```html
<div ag-tabs="plan">
  <div role="tablist" aria-label="方案" class="flex gap-2">
    <button aria-controls="basic" class="px-3 py-1 aria-selected:font-bold">基本版</button>
    <button aria-controls="pro" class="px-3 py-1 aria-selected:font-bold">專業版</button>
  </div>
  <section id="basic">每月 300 元。</section>
  <section id="pro">每月 500 元。</section>
</div>

<ol ag-steps="step"><li>接收</li><li>處理</li><li>回應</li></ol>
<button ag-set="step = step - 1" class="aria-disabled:opacity-50">上一步</button>
<output ag-text="step">1</output> / 3
<button ag-set="step = step + 1" class="aria-disabled:opacity-50">下一步</button>

<label>搜尋 <input type="search" aria-controls="orders" class="rounded border"></label>
<label>團隊 <select ag-var="team"><option value="">全部</option><option>訂單</option><option>搜尋</option></select></label>
<output for="orders"></output>
<table id="orders" ag-table="sort search">
  <thead><tr><th>端點</th><th ag-filter="team">團隊</th></tr></thead>
  <tbody><tr><td>/orders</td><td>訂單</td></tr><tr><td>/search</td><td>搜尋</td></tr></tbody>
</table>
```

不要自己加 `role="tab"`、`aria-selected` 或按鍵處理，函式庫會補上。列印時會隱藏自備的頁籤、步驟按鈕和搜尋框。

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
6. **不要用 `class="hidden"`、`d-none` 或 `display: none` 隱藏 `ag-show`、分頁和步驟。** 函式庫不會移除它們，內容會永遠不出現。`ag-show` 用 `hidden` 屬性。
7. **之後才用 JS 加進頁面的元素不會生效。**

## 寫法範本

**註解：** 用瀏覽器原生的 popover。

```html
<p>先查<button popovertarget="cache-note">快取</button>。</p>
<div popover id="cache-note">暫時保存結果，下次不必重新計算。</div>
```

**依數值改變尺寸：** 用 `ag-attr` 設定 CSS 變數，初始值寫在 `style`。

```html
<label>完成度 <input type="range" ag-var="done" value="40"></label>
<div style="--pct: 40; width: calc(var(--pct) * 1%); height: 8px; background: currentColor" ag-attr="--pct: done"></div>
```

Tailwind 可以寫成 `class="w-[calc(var(--pct)*1%)]"`。變數的值是數字或文字，不能是網址。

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

**研究報告：** 讀者要能判斷結論有多可信，並在報告裡做決定。順序是：標題直接寫結論，不要只寫主題；一兩句摘要，含把握程度；需要決定的事；所有主張；最後才是限制、方法與來源。前三項放在分頁外。

```html
<h1>加索引就能讓匯出達標</h1>
<p>把握程度高：五次重測都低於目標。尖峰流量還沒測。</p>
<fieldset>
  <legend>匯出要加索引嗎？</legend>
  <label><input type="radio" name="choice" ag-var="choice" value="本週上線"> 本週上線</label>
  <label><input type="radio" name="choice" ag-var="choice" value="先補測"> 先補測尖峰流量</label>
</fieldset>
<button ag-copy="choice">複製決定給 agent</button>

<div ag-tabs="topic" aria-label="主題">
  <section id="database"><h2>資料庫</h2>
    <article id="claim-1">
      <h3>加索引能讓匯出達標</h3>
      <p><b>支持，把握程度高。</b>五次重測都低於目標。</p>
      <p>依據：<a href="#fig-1">表 1</a>。成立條件：訂單在 200 萬筆以內。</p>
    </article>
    <figure id="fig-1"><table><tr><th>加索引後</th><td>840 ± 35 ms</td></tr></table>
      <figcaption><b>表 1：加索引後，匯出降到 840 ms。</b>實測，n = 5，± 為標準差。<a href="#claim-1">回到主張</a></figcaption></figure>
  </section>
  <section id="method"><h2>限制與方法</h2><p>沒有測試尖峰流量。每個條件重複執行五次。</p></section>
</div>
```

- 每項主張寫四件事：狀態、為什麼這樣判斷、依據、成立條件。狀態要寫成文字，不能只靠顏色。
- 把握程度要說明理由，不要自己算分數。還沒有證據就寫「尚無定論」，並寫出需要什麼證據。
- 圖說寫四件事：發現、實測或估算、樣本數、± 的定義。
- 主題分頁建議 3 到 6 頁，每項主張只放在一頁。主題少或必須依序讀完時，不要用分頁。

完整範例見 `examples/research-report.html`。

**並排比較：** 用 CSS grid，不需要 `ag-*`。

## 外觀由頁面決定

函式庫只管行為，不提供配色、字型、版面或控制項外觀。沒寫 CSS 時，產生的控制項就是瀏覽器預設的樣子。它只會隱藏沒打開的內容、在列印時展開，以及標出寫錯的地方。

用 CSS 選取這些元素和狀態：

| 選取器 | 對象 |
| --- | --- |
| `[aglaea-ui="tabs"]`、`[role="tab"]` | 頁籤列與頁籤，選中時有 `aria-selected="true"` |
| `[aglaea-ui="steps"]` | 步驟按鈕列，到頭尾時按鈕有 `aria-disabled="true"` |
| `[aglaea-ui="table"]` | 搜尋與篩選列 |
| `[aglaea-sort]` | 排序標題裡的按鈕，排序中的 `th` 有 `aria-sort="ascending"` 或 `"descending"` |
| `[aglaea-title]` | 和頁籤文字相同的分頁標題，可在螢幕上隱藏，列印時保留 |

可以直接複製這份基本樣式再修改：

```css
/* 函式庫產生的控制項 */
[aglaea-ui] { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; margin-block: 1rem; }
[role="tablist"] { gap: 0; border-bottom: 1px solid; }
[role="tab"] { font: inherit; color: inherit; background: none; border: 0; border-bottom: 3px solid transparent; padding: 0.5rem 1rem; }
[role="tab"][aria-selected="true"] { border-bottom-color: currentColor; font-weight: 700; }
[aria-disabled="true"] { opacity: 0.5; }
[aglaea-sort] { all: unset; cursor: pointer; }
[aglaea-sort]:focus-visible { outline: 2px solid; }
[aglaea-sort]::after { content: " ↕"; opacity: 0.5; }
[aria-sort="ascending"] > [aglaea-sort]::after { content: " ↑"; opacity: 1; }
[aria-sort="descending"] > [aglaea-sort]::after { content: " ↓"; opacity: 1; }
@media screen { [aglaea-title] { display: none; } }
```

完整的報告版面見 `examples/decision-report.html`，包含深淺色、旁註、手機版表格與列印，可以複製整段 `<style>`。

## 完成後檢查

```sh
npx github:slime21023/aglaea-js#v0.3.0-beta.2 check report.html
```

依照每則訊息的 `fix` 修正，直到顯示 `0 errors, 0 warnings`。檢查工具會找出失效的頁內連結，但不會判斷證據是否真的支持主張。交付前請逐一對照每項主張引用的數字、單位和條件，不一致就修正報告。

## 連動圖表庫

只有使用圖表庫時才需要 JS，腳本放在 AglaeaJS 之後：

```js
const stop = Aglaea.watch(['users', 'cost'], ({ users, cost }) => {
  // 頁面就緒後先執行一次，之後數值改變時再執行。在這裡更新圖表。
});
Aglaea.set('users', 5000); // 從圖表反向改變變數，需在頁面就緒後呼叫
Aglaea.get('cost');
```
