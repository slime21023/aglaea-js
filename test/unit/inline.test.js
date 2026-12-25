import test from 'node:test';
import assert from 'node:assert/strict';
import { inline } from '../../src/inline.js';

const script = '<script src="../dist/aglaea.min.js"></script>';
const link = '<link rel="stylesheet" href="../dist/aglaea.min.css">';
const LIBRARY = 'let a = "$&";';
const LOOK = 'p { color: red }';

test('embeds the script and the stylesheet in either order', () => {
  const code = `<script>${LIBRARY}</script>`;
  const style = `<style>${LOOK}</style>`;
  assert.equal(inline(`<p>1</p>${script}${link}<p>2</p>`, LIBRARY, LOOK), `<p>1</p>${code}${style}<p>2</p>`);
  assert.equal(inline(`${link}\n${script}`, LIBRARY, LOOK), `${style}\n${code}`);
  assert.equal(inline(link, LIBRARY, LOOK), style);
  assert.equal(inline(script, LIBRARY, LOOK), code);
});

test('refuses pages with nothing to embed or with duplicates', () => {
  assert.throws(() => inline('<link rel="stylesheet" href="site.css">', LIBRARY, LOOK), /No <script/);
  assert.throws(() => inline(script + script, LIBRARY, LOOK), /more than once/);
  assert.throws(() => inline(link + link, LIBRARY, LOOK), /stylesheet more than once/);
});
