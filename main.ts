// Velvet Vault's hand-in (Node 22, standard library only): the stealth game
// lives in game/ as plain static files a desktop browser loads offline, and its
// screenshots in screenshots/. This program copies both into /output, verifies
// and prints them, then writes /output/dossier.json — the summary the judge
// reads — with the vendored make.fun library.
//
// Play it locally with `node serve.ts` (http://localhost:8080). Outside the
// grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, statSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  readGameTree,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json); buildDossier refuses what the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// ---- verify the hand-in, print it, and refuse to go on if it is broken ----
const problems = verify(out, caps);
for (const problem of problems) console.error(`hand-in: ${problem}`);
if (problems.length > 0) process.exit(1);
printHandin(out, caps);

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written (${statSync(join(out, 'dossier.json')).size} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, 'game', caps, err));
  process.exit(1);
}
console.log('hand-in OK');

// ---- hand-in helpers: verify, printHandin, and the dossier refusals block ----

/** Every refusal buildDossier would make of the hand-in's game/, one line each (empty means it hands in cleanly). */
function verify(dir: string, caps: DossierCaps): string[] {
  const problems = dossierRefusals(dir, 'game', caps);
  problems.push(...screenshotDimensionRefusals(dir));
  return problems;
}

/**
 * The four submitted screenshots must be 1280x720 — the exact size the judge
 * compares — so a wrong-size capture is refused before the dossier is written.
 * Reads each image's own header (PNG IHDR or JPEG SOF) rather than trusting a
 * filename, and never writes to the hand-in.
 */
function screenshotDimensionRefusals(dir: string): string[] {
  const found: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) return found;
  for (const name of readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort()) {
    const path = join(shotsDir, name);
    const dims = imageDimensions(path);
    if (dims === null) continue; // not a PNG/JPEG we can read; dossierRefusals already flags it
    if (dims.w !== 1280 || dims.h !== 720) {
      found.push(`dossier: screenshots/${name} is ${dims.w}x${dims.h} (the submitted cover and shots must be 1280x720)`);
    }
  }
  return found;
}

/** Width and height read from a PNG or JPEG header, or null when neither parses. */
function imageDimensions(path: string): { w: number; h: number } | null {
  let bytes: Buffer;
  try {
    bytes = readSome(path, 1 << 16);
  } catch {
    return null;
  }
  // PNG: 8-byte signature, then IHDR's width and height at offsets 16 and 20.
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(png)) {
    return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
  }
  // JPEG: SOI (FF D8), then marker segments; the first SOF marker carries the
  // frame height and width as two big-endian 16-bit values after the precision byte.
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 4 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; }
      if (marker === 0xd9 || marker === 0xda) break; // EOI or start of scan: no SOF ahead
      const segLen = bytes.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof && i + 9 < bytes.length) {
        return { h: bytes.readUInt16BE(i + 5), w: bytes.readUInt16BE(i + 7) };
      }
      i += 2 + segLen;
    }
  }
  return null;
}

/** Read the first `len` bytes of a file without pulling the whole thing into memory. */
function readSome(path: string, len: number): Buffer {
  const fd = openSync(path, 'r');
  const buf = Buffer.alloc(len);
  let total = 0;
  try {
    while (total < len) {
      const got = readSync(fd, buf, total, len - total, total);
      if (got === 0) break;
      total += got;
    }
  } finally {
    closeSync(fd);
  }
  return buf.subarray(0, total);
}

/** A short summary of what game/ and screenshots/ hold, printed to stdout before the dossier is written. */
function printHandin(dir: string, caps: DossierCaps): void {
  const tree = readGameTree(join(dir, 'game'), caps);
  const counts = { source: 0, vendored: 0, asset: 0 };
  for (const f of tree.files) counts[f.cls]++;
  const shotsDir = join(dir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && !e.name.startsWith('.'))
        .map((e) => e.name)
        .sort()
    : [];
  const shotBytes = shots.reduce((sum, name) => sum + statSync(join(shotsDir, name)).size, 0);
  console.log('hand-in:');
  console.log(`  game/       ${tree.files.length} files, ${tree.totalBytes} bytes (${counts.source} source, ${counts.vendored} vendored, ${counts.asset} asset)`);
  console.log(`  screenshots ${shots.length} image${shots.length === 1 ? '' : 's'}: ${shots.join(', ')} (${shotBytes} bytes)`);
}

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
