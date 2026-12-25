// After `vite build`: writes dist/build-info.json, saying exactly which source this build came from. node scripts/build-info.mjs [folder]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), dist = process.argv[2] ? resolve(process.argv[2]) : join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) { console.error(`${join(dist, 'index.html')} is missing: run vite build first`); process.exit(1); }
const FOLDERS = { 'lite/src': join(root, 'src'), '01-melody-paint/src': join(root, '../01-melody-paint/src'), '04-music-collage/src': join(root, '../04-music-collage/src') };

/** One hash per folder: every file's path and content, in a fixed order. */
function hashOf(dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name !== '.DS_Store').map((e) => join(e.parentPath, e.name)).map((f) => [relative(dir, f).split(sep).join('/'), f]).sort(([a], [b]) => (a < b ? -1 : 1));
  const h = createHash('sha256');
  for (const [name, f] of files) h.update(`${name}\0${createHash('sha256').update(readFileSync(f)).digest('hex')}\n`);
  return { sha256: h.digest('hex'), files: files.length };
}
const git = (...a) => { try { return execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const state = git('status', '--porcelain', '--', ...Object.values(FOLDERS), ...['package.json', 'package-lock.json', 'vite.config.ts', 'index.html', 'lab.html', 'public', 'scripts/places.mjs'].map((f) => join(root, f)));
const info = {
  app: 'WILD COMPOSER CLAUDE LITE',
  engine: /export const ENGINE = '([^']+)'/.exec(readFileSync(join(root, 'src/state/piece.ts'), 'utf8'))?.[1] ?? null,
  commit: git('rev-parse', 'HEAD'), dirty: state === null ? null : state !== '', builtAt: new Date().toISOString(),
  sources: Object.fromEntries(Object.entries(FOLDERS).map(([k, d]) => [k, hashOf(d)])),
};
writeFileSync(join(dist, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
console.log(`build-info: ${info.engine}, ${info.commit?.slice(0, 7) ?? 'no git'}${info.dirty ? ' + changes' : ''}`);
