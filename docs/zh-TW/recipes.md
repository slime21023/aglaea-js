# 寫法範本

[English](../en/recipes.md) · 繁體中文

每段都放在已載入函式庫的頁面 `<body>` 裡，頁面寫法見[完整範例](reference.md#完整範例)。

## 註解

用瀏覽器原生的 popover。

```html
<p>先查<button popovertarget="cache-note">快取</button>。</p>
<div popover id="cache-note">暫時保存結果，下次不必重新計算。</div>
```

## 依數值改變尺寸

用 `ag-attr` 設定 CSS 變數，初始值寫在 `style`。

```html
<label>完成度 <input type="range" ag-var="done" value="40"></label>
<div style="--pct: 40; width: calc(var(--pct) * 1%); height: 8px; background: currentColor" ag-attr="--pct: done"></div>
```

Tailwind 可以寫成 `class="w-[calc(var(--pct)*1%)]"`。變數的值是數字或文字，不能是網址。

## 步驟帶動圖

圖的屬性依步驟變數計算。

```html
<svg viewBox="0 0 300 40" role="img" aria-label="三個階段">
  <circle cy="20" r="12" cx="50" ag-attr="cx: step * 100 - 50" />
</svg>
<ol ag-steps="step"><li>接收</li><li>處理</li><li>回應</li></ol>
```

## 自測與計分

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

## 逐項審核

每項一組 radio，最後複製回傳。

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

## 研究報告

讀者要能判斷結論有多可信，並在報告裡做決定。順序是：

1. 標題直接寫結論，不要只寫主題。
2. 一兩句摘要，含把握程度。
3. 需要決定的事。
4. 所有主張。
5. 限制、方法與來源。

前三項放在分頁外。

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

完整範例見 [`examples/research-report.html`](../../examples/research-report.html)，內文為英文。

## 並排比較

用 CSS grid，不需要 `ag-*`。
