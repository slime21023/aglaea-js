import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 10 * 1024;
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const outfile = 'dist/aglaea.min.js';

await build({
  entryPoints: ['src/index.js'],
  outfile,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  charset: 'ascii',
  define: { __VERSION__: JSON.stringify(version) },
  banner: { js: `/*! aglaea-js ${version} | MIT */` },
});

const size = gzipSync(readFileSync(outfile), { level: 9 }).length;
console.log(`${outfile}: ${size} bytes gzipped (limit ${LIMIT})`);
if (size > LIMIT) process.exitCode = 1;
