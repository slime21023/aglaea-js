import { build, transform } from 'esbuild';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const banner = `/*! aglaea-js ${version} | MIT */`;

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
  outfile: 'dist/aglaea.min.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  charset: 'ascii',
  plugins: [minifiedCss],
  define: { __VERSION__: JSON.stringify(version) },
  banner: { js: banner },
});
await build({ entryPoints: ['src/look.css'], outfile: 'dist/aglaea.min.css', minify: true, banner: { css: banner } });

for (const [file, tag, limit] of [['dist/aglaea.min.js', 'script', 10 * 1024], ['dist/aglaea.min.css', 'style', 4 * 1024]]) {
  const code = readFileSync(file);
  if (code.toString().toLowerCase().includes(`</${tag}`)) throw new Error(`${file} cannot be inlined because it contains </${tag}`);
  const size = gzipSync(code, { level: 9 }).length;
  console.log(`${file}: ${size} bytes gzipped (limit ${limit})`);
  if (size > limit) process.exitCode = 1;
}
