// Compiles data/openings/ into public/openings/book.json (docs/02-technical-design.md §9a).
// Runs before `dev` and `build`. With --worklist it instead writes, per family, the book moves
// that still need a note to data/openings/worklist/ (not committed).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data', 'openings');
const notesDir = join(dataDir, 'notes');
const worklistMode = process.argv.includes('--worklist');

function readJson(file) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

/** Merges notes/moves/*.json, refusing a key that appears in two files. */
function readMoveNotes() {
  const moves = {};
  const dir = join(notesDir, 'moves');
  if (!existsSync(dir)) return moves;
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    for (const [key, text] of Object.entries(readJson(join(dir, file)))) {
      if (key in moves) throw new Error(`Move note "${key}" appears twice (again in ${file}).`);
      moves[key] = text;
    }
  }
  return moves;
}

const server = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false },
});
try {
  const { compileBook, familySlug } = await server.ssrLoadModule('/src/core/opening-book.ts');
  const tsv = ['a', 'b', 'c', 'd', 'e'].map((l) =>
    readFileSync(join(dataDir, 'lichess', `${l}.tsv`), 'utf8'),
  );
  const notes = { families: readJson(join(notesDir, 'families.json')), moves: readMoveNotes() };
  const { book, report, edges, families: allFamilies } = compileBook(tsv, notes);

  if (worklistMode) {
    const outDir = join(dataDir, 'worklist');
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });
    const byFamily = new Map();
    for (const edge of edges) {
      if (edge.path in notes.moves) continue;
      byFamily.set(edge.family, [...(byFamily.get(edge.family) ?? []), edge]);
    }
    const families = new Set(allFamilies);
    for (const family of families) {
      const todo = byFamily.get(family) ?? [];
      const needsFamilyNote = !(family in notes.families);
      if (todo.length === 0 && !needsFamilyNote) continue;
      todo.sort((a, b) => a.path.split(' ').length - b.path.split(' ').length);
      writeFileSync(
        join(outDir, `${familySlug(family)}.json`),
        `${JSON.stringify({ family, needsFamilyNote, moves: todo }, null, 2)}\n`,
      );
    }
    console.log(
      `build-openings: worklist for ${families.size} families written to data/openings/worklist/`,
    );
  } else {
    const outDir = join(root, 'public', 'openings');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'book.json'), JSON.stringify(book));
  }

  console.log(
    `build-openings: ${report.lines} lines, ${report.positions} positions, ` +
      `${report.movesWithNotes}/${report.moves} moves with notes, ` +
      `${report.familiesWithNotes}/${report.families} family notes.`,
  );
  const unknown = [...report.unknownMoveKeys, ...report.unknownFamilyKeys];
  if (unknown.length > 0) {
    console.error(`build-openings: ${unknown.length} note keys match nothing:`);
    for (const key of unknown.slice(0, 20)) console.error(`  ${key}`);
    process.exitCode = 1;
  }
} finally {
  await server.close();
}
