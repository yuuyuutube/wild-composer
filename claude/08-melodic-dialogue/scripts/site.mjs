// Builds the tools into one folder laid out like the public site and serves it, so they can hand works to each other.
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
/** `--only` rebuilds just this tool, `--nobuild` nothing. */
export async function site({ build = !process.argv.includes('--nobuild'), only = process.argv.includes('--only') } = {}) {
  const out = process.env.SITE ?? join(tmpdir(), 'wild-composer-claude-08-site'), base = join(out, 'claude'), one = (t, dir, empty) => new Promise((ok, no) => execFile(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, ...(empty ? ['--emptyOutDir'] : ['--emptyOutDir=false']), '--logLevel', 'error'], { cwd: join(ROOT, '..', t) }, (e, a, b) => (e ? no(new Error(`${t}: ${b || a}`)) : ok())));
  mkdirSync(base, { recursive: true }); const rest = ['02-chord-palette', '03-rhythm-stamp', '04-music-collage', '05-melody-garden'].filter((t) => existsSync(join(ROOT, '..', t))), late = ['06-sound-sculpture', '07-bass-weaver'];
  if (build) { await one('08-melodic-dialogue', join(base, '08-melodic-dialogue'), true); if (!only || !existsSync(join(base, 'index.html'))) { await one('01-melody-paint', base, false); await Promise.all(rest.map((t) => one(t, join(base, t), true))); for (const t of late) await one(t, join(base, t), true).catch(() => console.log(`(${t} does not build right now; left out)`)); } }
  const srv = createServer((q, r) => { let f = join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(out) || !existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}/claude/`;
  return { url, u8: `${url}08-melodic-dialogue/`, close: () => srv.close() };
}
