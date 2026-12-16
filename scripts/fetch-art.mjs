// Downloads, crops and resizes the duellist art listed in public/duellists/roster.json
// (docs/02-technical-design.md §9). Run by hand, never in CI:
//
//   node scripts/fetch-art.mjs [--force] [--only <duellist-id>]
//
// Images come from Yugipedia, one request at a time with a pause in between, and the originals
// are cached in .cache/art/ so re-runs don't download again. Existing outputs are skipped unless
// --force is given. Cropping and resizing use macOS's `sips`.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'duellists');
const cacheDir = join(root, '.cache', 'art');
const API = 'https://yugipedia.com/api.php';
const USER_AGENT = 'millennium-chess-asset-fetch/1.0 (personal fan project)';
const PAUSE_MS = 1500;
const PIECE_SIZE = 320;
const AVATAR_SIZE = 96;
const PORTRAIT_SIZE = 192;

const args = process.argv.slice(2);
const force = args.includes('--force');
const onlyIndex = args.indexOf('--only');
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : null;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function get(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response;
}

/** Resolves file names to download URLs, 50 per API request. */
async function resolveUrls(files) {
  const urls = new Map();
  const names = [...new Set(files)];
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    const params = new URLSearchParams({
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url',
      format: 'json',
      titles: batch.map((n) => `File:${n}`).join('|'),
    });
    const data = await (await get(`${API}?${params}`)).json();
    const normalized = new Map((data.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const page of Object.values(data.query.pages)) {
      const requested = (normalized.get(page.title) ?? page.title).replace(/^File:/, '');
      const url = page.imageinfo?.[0]?.url;
      if (url) urls.set(requested, url);
    }
    await sleep(PAUSE_MS);
  }
  return urls;
}

function dimensions(file) {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], {
    encoding: 'utf8',
  });
  const width = Number(/pixelWidth: (\d+)/.exec(out)?.[1]);
  const height = Number(/pixelHeight: (\d+)/.exec(out)?.[1]);
  return { width, height };
}

/**
 * Crops a square (given, or centred) and writes a `size`×`size` image: JPEG, or PNG (which keeps
 * the transparency of the game-over portraits, FR-20).
 */
function render(source, target, size, crop, format = 'jpeg') {
  const { width, height } = dimensions(source);
  const side = crop?.size ?? Math.min(width, height);
  const x = crop?.x ?? Math.floor((width - side) / 2);
  const y = crop?.y ?? Math.floor((height - side) / 2);
  mkdirSync(dirname(target), { recursive: true });
  const cropped = join(cacheDir, 'crop.png');
  execFileSync(
    'sips',
    [
      '-s',
      'format',
      'png',
      '-c',
      String(side),
      String(side),
      '--cropOffset',
      String(y),
      String(x),
      source,
      '--out',
      cropped,
    ],
    { stdio: 'ignore' },
  );
  execFileSync(
    'sips',
    [
      '-s',
      'format',
      format,
      ...(format === 'jpeg' ? ['-s', 'formatOptions', '85'] : []),
      '-z',
      String(size),
      String(size),
      cropped,
      '--out',
      target,
    ],
    { stdio: 'ignore' },
  );
}

const roster = JSON.parse(readFileSync(join(outDir, 'roster.json'), 'utf8'));
const jobs = [];
for (const duellist of roster.duellists) {
  if (only && duellist.id !== only) continue;
  for (const [type, piece] of Object.entries(duellist.pieces)) {
    if (!piece.file || !piece.source?.file) continue;
    jobs.push({ duellist, type, piece, target: join(outDir, piece.file) });
  }
  // FR-20: the game-over portraits, listed under `moodSources`.
  for (const [mood, source] of Object.entries(duellist.moodSources ?? {})) {
    const file = duellist.moods?.[mood];
    if (!file) continue;
    const piece = { name: `${mood} portrait`, source };
    jobs.push({ duellist, type: mood, piece, target: join(outDir, file), portrait: true });
  }
}
const todo = jobs.filter((job) => force || !existsSync(job.target));
mkdirSync(cacheDir, { recursive: true });
const missing = todo.map((j) => j.piece.source.file).filter((f) => !existsSync(join(cacheDir, f)));
const urls = missing.length > 0 ? await resolveUrls(missing) : new Map();

let failures = 0;
for (const { duellist, type, piece, target, portrait } of todo) {
  const cached = join(cacheDir, piece.source.file);
  try {
    if (!existsSync(cached)) {
      const url = urls.get(piece.source.file);
      if (!url) throw new Error(`no such file on Yugipedia: ${piece.source.file}`);
      writeFileSync(cached, Buffer.from(await (await get(url)).arrayBuffer()));
      await sleep(PAUSE_MS);
    }
    if (portrait) render(cached, target, PORTRAIT_SIZE, piece.source.crop, 'png');
    else render(cached, target, PIECE_SIZE, piece.source.crop);
    if (type === 'k' && duellist.avatar) {
      render(target, join(outDir, duellist.avatar), AVATAR_SIZE);
    }
    console.log(`ok   ${duellist.id} ${type} ${piece.name}`);
  } catch (error) {
    failures++;
    console.error(`FAIL ${duellist.id} ${type} ${piece.name}: ${error.message}`);
  }
}
console.log(
  `\n${todo.length - failures} written, ${jobs.length - todo.length} already present, ${failures} failed.`,
);
process.exitCode = failures > 0 ? 1 : 0;
