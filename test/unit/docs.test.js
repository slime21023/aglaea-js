import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { check } from '../../src/check.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const pages = readdirSync(new URL('docs/en/', root));
const PAIRS = [['README.md', 'README.zh-TW.md'], ...pages.map((page) => [`docs/en/${page}`, `docs/zh-TW/${page}`])];
const FILES = [...PAIRS.flat(), 'llms.txt', 'AGENTS.md'];

const blocks = (text) => [...text.matchAll(/^```(\w+)\n([^]*?)^```/gm)].map(([, language, code]) => ({ language, code }));
const prose = (text) => text.replace(/^```[^]*?^```/gm, '');
const headings = (text) => [...prose(text).matchAll(/^(#+) (.+)$/gm)].map(([, level, title]) => ({ level: level.length, title }));
/** The id GitHub gives a heading. */
const slug = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-');
/** What must match between languages: everything in a snippet except its text. */
const shape = (html) => [...html.matchAll(/<\/?[a-z][\w-]*|\b(?:data-)?ag-[\w-]+/g)].map(([part]) => part);

test('every HTML example passes the checker', () => {
  for (const file of PAIRS.flat()) {
    for (const { language, code } of blocks(read(file))) {
      if (language !== 'html') continue;
      const page = /^<!doctype/i.test(code) ? code : `<!doctype html><html lang="en"><title>T</title><script src="aglaea.min.js"></script>\n${code}`;
      assert.deepEqual(check(page), [], `${file}\n${code}`);
    }
  }
});

test('both languages have the same pages, sections and examples', () => {
  assert.deepEqual(readdirSync(new URL('docs/zh-TW/', root)), pages);
  for (const [en, zh] of PAIRS) {
    const [a, b] = [read(en), read(zh)];
    assert.deepEqual(headings(b).map(({ level }) => level), headings(a).map(({ level }) => level), zh);
    assert.deepEqual(blocks(b).map(({ language }) => language), blocks(a).map(({ language }) => language), zh);
    const html = (text) => blocks(text).filter(({ language }) => language === 'html').map(({ code }) => shape(code));
    assert.deepEqual(html(b), html(a), zh);
    const rows = (text) => prose(text).match(/^\|/gm)?.length;
    assert.equal(rows(b), rows(a), zh);
  }
});

test('every link in the documents leads somewhere', () => {
  for (const file of FILES) {
    for (const [, target] of prose(read(file)).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(target)) continue;
      const [path, id] = target.split('#');
      const full = path ? posix.join(posix.dirname(file), path) : file;
      assert.ok(existsSync(new URL(full, root)), `${file} links to ${target}`);
      if (id) assert.ok(headings(read(full)).some(({ title }) => slug(title) === id), `${file} links to ${target}`);
    }
  }
});

test('llms.txt lists every page an agent may need, in both languages', () => {
  const index = read('llms.txt');
  // Getting started is for people.
  for (const page of pages.filter((name) => name !== 'getting-started.md')) {
    for (const language of ['en', 'zh-TW']) assert.ok(index.includes(`(docs/${language}/${page})`), `${language}/${page}`);
  }
});

test('the documents name the current version', () => {
  const { version } = JSON.parse(read('package.json'));
  const found = (file) => [...read(file).matchAll(/aglaea-js[@#]v([\w.-]+)/g)].map(([, name]) => name);
  for (const file of FILES) for (const name of found(file)) assert.equal(name, version, file);
  for (const file of ['README.md', 'README.zh-TW.md', 'llms.txt']) assert.ok(found(file).length, file);
});
