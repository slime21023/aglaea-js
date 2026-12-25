#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { check } from '../src/check.js';
import { claims } from '../src/claims.js';
import { inline } from '../src/inline.js';

const USAGE = `Usage:
  aglaea-js check [--json] <file.html> ...
  aglaea-js claims [--json] <file.html>             (lists each claim next to its evidence)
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

function runClaims(file, json) {
  const found = claims(read(file));
  if (json) return console.log(JSON.stringify(found, null, 2));
  for (const { line, status, text, evidence } of found) {
    console.log(`${file}:${line} [${status}] ${text}`);
    for (const { line: at, id, url, text: caption, rows = [] } of evidence) {
      console.log(url ? `  source: ${url}` : `  evidence: line ${at}${id ? ` #${id}` : ''}: ${caption || '(no caption)'}`);
      for (const row of rows) console.log(`    ${row}`);
    }
    if (!evidence.length) console.log('  evidence: none');
  }
  return console.log(`${found.length} claims. Check that the evidence supports each one: same numbers, units and conditions.`);
}

function runInline(file, output = file) {
  const library = new URL('../dist/aglaea.min.js', import.meta.url);
  if (!existsSync(library)) stop('dist/aglaea.min.js is missing. Run "npm run build" first');
  let html;
  try {
    html = inline(read(file), readFileSync(library, 'utf8'));
  } catch (error) {
    stop(`${file}: ${error.message}`);
  }
  writeFileSync(output, html);
  console.log(`Wrote ${output}`);
}

let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean' }, output: { type: 'string', short: 'o' } } });
} catch (error) {
  stop(`${error.message}\n${USAGE}`);
}
const { values, positionals: [command, ...files] } = parsed;

if (command === 'check' && files.length) runCheck(files, values.json);
else if (command === 'claims' && files.length === 1) runClaims(files[0], values.json);
else if (command === 'inline' && files.length === 1) runInline(files[0], values.output);
else stop(USAGE);
