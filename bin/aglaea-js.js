#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { check } from '../src/check.js';

const [command, ...rest] = process.argv.slice(2);
const json = rest.includes('--json');
const files = rest.filter((argument) => !argument.startsWith('--'));

if (command !== 'check' || !files.length) {
  console.error('Usage: aglaea-js check [--json] <file.html> ...');
  process.exit(2);
}

const results = [];
for (const file of files) {
  let html;
  try {
    html = readFileSync(file, 'utf8');
  } catch (error) {
    console.error(`Cannot read ${file}: ${error.message}`);
    process.exit(2);
  }
  for (const problem of check(html)) results.push({ file, ...problem });
}

const errors = results.filter(({ level }) => level === 'error').length;
if (json) console.log(JSON.stringify(results, null, 2));
else {
  for (const { file, line, column, level, message, fix } of results) {
    console.log(`${file}:${line}:${column} ${level}: ${message}${fix ? `\n  fix: ${fix}` : ''}`);
  }
  console.log(`${errors} errors, ${results.length - errors} warnings`);
}
process.exitCode = errors ? 1 : 0;
