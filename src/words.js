const EN = { previous: 'Previous', next: 'Next', search: 'Search', all: 'All', rows: (n, total) => `${n} of ${total} rows` };
const ZH = { previous: '上一步', next: '下一步', search: '搜尋', all: '全部', rows: (n, total) => `${n} / ${total} 列` };

/** Text for the controls the library adds, chosen by the page's language. */
export const words = (lang) => (/^zh\b/i.test(lang) ? ZH : EN);
