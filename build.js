import { build, transform } from 'esbuild';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 10 * 1024;
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const outfile = 'dist/aglaea.min.js';

const minifiedCss = {
  name: 'minified-css',
  setup(context) {
    context.onLoad({ filter: /\.css$/ }, async ({ path }) => {
      const { code } = await transform(readFileSync(path, 'utf8'), { loader: 'css', minify: true });
      return { contents: code.trim(), loader: 'text' };
    });
  },
};

await build({
  entryPoints: ['src/index.js'],
  outfile,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  charset: 'ascii',
  plugins: [minifiedCss],
  define: { __VERSION__: JSON.stringify(version) },
  banner: { js: `/*! aglaea-js ${version} | MIT */` },
});

const code = readFileSync(outfile, 'utf8');
if (/<\/script/i.test(code)) throw new Error('The bundle cannot be inlined because it contains </script');

const size = gzipSync(readFileSync(outfile), { level: 9 }).length;
console.log(`${outfile}: ${size} bytes gzipped (limit ${LIMIT})`);
if (size > LIMIT) process.exitCode = 1;
