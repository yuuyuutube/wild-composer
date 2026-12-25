// Builds 01–08 into one folder laid out like the public site and serves it on a random port. Only used by the checks.
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }, run = promisify(execFile);
export async function site({ only = process.argv.includes('--only7') } = {}) {
  const out = process.env.SITE ?? join(tmpdir(), 'wild-composer-claude-site-07'), base = join(out, 'claude'), build = (t, dir) => run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--emptyOutDir', '--logLevel', 'error'], { cwd: join(ROOT, '..', t) }), rest = ['02-chord-palette', '03-rhythm-stamp', '04-music-collage', '05-melody-garden'];
  if (!only || !existsSync(join(base, 'index.html'))) { await build('01-melody-paint', base); await Promise.all(rest.map((t) => build(t, join(base, t)))); }
  // 06 and 08 are being made at the same time: when one does not build, its hand-over is reported as not tested
  const near = []; await Promise.all(['06-sound-sculpture', '08-melodic-dialogue'].map((t) => (only && existsSync(join(base, t, 'index.html')) ? Promise.resolve() : build(t, join(base, t))).then(() => near.push(t.slice(0, 2)), () => {}))); await build('07-bass-weaver', join(base, '07-bass-weaver'));
  const srv = createServer((q, r) => { let f = join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(out) || !existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${srv.address().port}/claude/`; return { url, near, u7: `${url}07-bass-weaver/`, close: () => srv.close() };
}
