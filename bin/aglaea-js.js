#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { check } from '../src/check.js';
import { inline, isTailwindScript, outside } from '../src/inline.js';

const USAGE = `Usage:
  aglaea-js check [--json] <file.html> ...
  aglaea-js inline <file.html> [-o <output.html>]   (without -o, the file itself is updated)`;

const stop = (message) => {
  console.error(message);
  process.exit(2);
};

function read(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    return stop(`Cannot read ${file}: ${error.message}`);
  }
}

function runCheck(files, json) {
  const results = files.flatMap((file) => check(read(file)).map((problem) => ({ file, ...problem })));
  const errors = results.filter(({ level }) => level === 'error').length;
  if (json) console.log(JSON.stringify(results, null, 2));
  else {
    for (const { file, line, column, level, message, fix } of results) {
      console.log(`${file}:${line}:${column} ${level}: ${message}${fix ? `\n  fix: ${fix}` : ''}`);
    }
    console.log(`${errors} errors, ${results.length - errors} warnings`);
  }
  process.exitCode = errors ? 1 : 0;
}

function runInline(file, output = file) {
  const library = new URL('../dist/aglaea.min.js', import.meta.url);
  if (!existsSync(library)) stop('dist/aglaea.min.js is missing. Run "npm run build" first');
  let html;
  try {
    html = inline(read(file), readFileSync(library, 'utf8'), (path) => readFileSync(resolve(dirname(file), path)));
  } catch (error) {
    stop(`${file}: ${error.message}`);
  }
  writeFileSync(output, html);
  console.log(`Wrote ${output}`);
  const left = outside(html);
  if (left.length) console.log(`Still loaded from outside the file:\n${left.map((address) => `  ${address}`).join('\n')}`);
  if (left.some(isTailwindScript)) {
    console.log(`Tailwind's browser script needs a connection, so this file has no Tailwind styles offline.\n  fix: Build a CSS file from the original report first. See https://github.com/slime21023/aglaea-js/blob/main/docs/en/tools.md#use-tailwind-offline`);
  }
}

let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean' }, output: { type: 'string', short: 'o' } } });
} catch (error) {
  stop(`${error.message}\n${USAGE}`);
}
const { values, positionals: [command, ...files] } = parsed;

if (command === 'check' && files.length) runCheck(files, values.json);
else if (command === 'inline' && files.length === 1) runInline(files[0], values.output);
else stop(USAGE);
