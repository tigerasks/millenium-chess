// Copies the Stockfish lite single-threaded build into public/engine/ and writes engine.json.
// Runs before `dev` and `build` (see package.json). See docs/02-technical-design.md §7.1.
import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(root, 'node_modules', 'stockfish');
const targetDir = join(root, 'public', 'engine');
const PATTERN = /lite-single.*\.(js|wasm)$/;

function findFiles(dir) {
  const found = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      found.push(...findFiles(full));
    } else if (PATTERN.test(entry)) {
      found.push(full);
    }
  }
  return found;
}

function fail(message) {
  console.error(`copy-engine: ${message}`);
  process.exit(1);
}

let matches;
try {
  matches = findFiles(sourceDir);
} catch {
  fail(`cannot read ${sourceDir}; run "npm ci" first.`);
}

const scripts = matches.filter((f) => f.endsWith('.js'));
const script = scripts.find((js) => matches.includes(js.replace(/\.js$/, '.wasm')));
if (!script) {
  fail(`no lite single-threaded .js/.wasm pair matching ${PATTERN} in ${sourceDir}.`);
}
const wasm = script.replace(/\.js$/, '.wasm');

mkdirSync(targetDir, { recursive: true });
for (const file of [script, wasm]) {
  copyFileSync(file, join(targetDir, basename(file)));
}
writeFileSync(
  join(targetDir, 'engine.json'),
  `${JSON.stringify({ script: basename(script) }, null, 2)}\n`,
);
console.log(`copy-engine: copied ${basename(script)} and ${basename(wasm)} to public/engine/`);
