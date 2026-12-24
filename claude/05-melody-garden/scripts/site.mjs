// Builds 01–05 into one folder laid out like the public site and serves it, so the tools can hand works to each other.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
export async function site({ build = !process.argv.includes('--nobuild'), only5 = process.argv.includes('--only5') } = {}) {
  const out = process.env.SITE ?? join(tmpdir(), 'wild-composer-claude-site'), base = join(out, 'claude');
  const tools = [['01-melody-paint', base], ...['02-chord-palette', '03-rhythm-stamp', '04-music-collage', '05-melody-garden'].map((t) => [t, join(base, t)])];
  if (build || !existsSync(join(base, '05-melody-garden/index.html'))) for (const [t, dir] of tools) if (!only5 || t.startsWith('05')) execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--emptyOutDir', '--logLevel', 'error'], { cwd: join(ROOT, '..', t), stdio: 'inherit' });
  const srv = createServer((q, r) => { let f = join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(out) || !existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}/claude/`;
  return { url, u5: `${url}05-melody-garden/`, close: () => srv.close() };
}
