# 控制項與樣式

[English](../en/controls-and-styling.md) · 繁體中文

函式庫只管行為，不提供配色、字型、版面或控制項外觀。沒寫 CSS 時，產生的控制項就是瀏覽器預設的樣子。它只會隱藏沒打開的內容、在列印時展開，以及標出寫錯的地方。

## 自備控制項

頁面有寫就用你的，沒寫的才由函式庫產生。適合 Tailwind 這類直接在元素上寫 class 的做法。要離線使用 Tailwind，見[離線使用 Tailwind](tools.md#離線使用-tailwind)。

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

## 設定控制項樣式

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

完整的報告版面見 [`examples/decision-report.html`](../../examples/decision-report.html)，包含深淺色、旁註、手機版表格與列印，可以複製整段 `<style>`。範例內文為英文。
