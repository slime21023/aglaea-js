import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inline, isTailwindScript, outside } from '../../src/inline.js';

const SCRIPT = '<script src="aglaea.min.js"></script>';
const reader = (files) => (path) => {
  if (!(path in files)) throw new Error('no such file');
  return Buffer.from(files[path]);
};

test('puts the library and local stylesheets into the page, in place', () => {
  const html = `<!doctype html><title>T</title><link rel="stylesheet" href="css/out%20put.css?v=1" media="screen"><style>b { color: red }</style>${SCRIPT}`;
  const css = '\uFEFF@charset "utf-8";a::after { content: "</style>$&" } i { background: url(../img/dot.png) } u { background: url("gone.png") }';
  assert.equal(
    inline(html, 'LIB', reader({ 'css/out put.css': css, 'img/dot.png': 'png' })),
    '<!doctype html><title>T</title><style media="screen">a::after { content: "<\\/style>$&" } i { background: url("data:image/png;base64,cG5n") } u { background: url("gone.png") }</style><style>b { color: red }</style><script>LIB</script>',
  );
});

test('leaves other sites and alternate styles alone, and stops when a stylesheet is missing', () => {
  const links = '<link rel="stylesheet" href="https://cdn.test/a.css"><link rel="alternate stylesheet" href="dark.css"><link rel="icon" href="data:,">';
  assert.equal(inline(links + SCRIPT, 'LIB', reader({})), `${links}<script>LIB</script>`);
  assert.throws(() => inline(`<link rel="stylesheet" href="out.css">${SCRIPT}`, 'LIB', reader({})), /Cannot read the stylesheet "out.css"/);
  assert.throws(() => inline(`<link rel="stylesheet" href="../.env">${SCRIPT}`, 'LIB', reader({ '../.env': 'KEY' })), /not a .css file/);
});

test('lists what is still outside the file', () => {
  assert.deepEqual(
    outside(`<link rel="stylesheet" href="https://cdn.test/a.css"><img src="a.png"><img src="data:image/png,x"><a href="https://b.test">b</a>
      <style>@import "more.css"; /* url(no.png) */ i { background: url(b.png) } u { fill: url(#id) }</style>`),
    ['https://cdn.test/a.css', 'a.png', 'b.png', 'more.css'],
  );
});

test('the command finds stylesheets next to the report, not next to the caller', () => {
  const folder = mkdtempSync(join(tmpdir(), 'aglaea-'));
  try {
    mkdirSync(join(folder, 'css'));
    writeFileSync(join(folder, 'css/out.css'), 'p { color: red }');
    writeFileSync(join(folder, 'in.html'), `<link rel="stylesheet" href="css/out.css"><img src="a.png">${SCRIPT}`);
    const command = new URL('../../bin/aglaea-js.js', import.meta.url).pathname;
    const log = execFileSync(process.execPath, [command, 'inline', join(folder, 'in.html'), '-o', join(folder, 'out.html')], { encoding: 'utf8' });
    assert.match(log, /Still loaded from outside the file:\n {2}a\.png/);
    assert.match(readFileSync(join(folder, 'out.html'), 'utf8'), /^<style>p \{ color: red \}<\/style>/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('recognises the Tailwind script that needs a connection', () => {
  for (const address of ['https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4', 'https://cdn.tailwindcss.com']) assert.ok(isTailwindScript(address));
  assert.ok(!isTailwindScript('https://cdn.test/tailwind.css'));
});
