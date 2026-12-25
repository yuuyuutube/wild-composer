// Builds tools into one folder laid out like the public site and serves it, so they can hand works to each other.
//   import { site } from '../../kit/scripts/site.mjs'; const s = await site({ tools: ['01', '06', '07'] }); … s.close()
// SITE=/some/dir keeps the folder between runs; build: false reuses what is there.
import { execFile } from 'node:child_process'; import { existsSync, readFileSync, statSync } from 'node:fs'; import { createServer } from 'node:http'; import { tmpdir } from 'node:os'; import { extname, join } from 'node:path'; import { promisify } from 'node:util';
import { root } from './_build.mjs';
const DIR = { '01': '01-melody-paint', '02': '02-chord-palette', '03': '03-rhythm-stamp', '04': '04-music-collage', '05': '05-melody-garden', '06': '06-sound-sculpture', '07': '07-bass-weaver', '08': '08-melodic-dialogue' };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
export async function site({ tools = Object.keys(DIR), build = true } = {}) {
  const out = process.env.SITE ?? join(tmpdir(), 'wild-composer-site-8'), base = join(out, 'claude'), at = (t) => (t === '01' ? base : join(base, DIR[t]));
  // 01 owns the parent folder, so it is never emptied: build into place and keep the others
  await Promise.all(tools.filter((t) => build || !existsSync(join(at(t), 'index.html'))).map((t) => promisify(execFile)(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', at(t), ...(t === '01' ? [] : ['--emptyOutDir']), '--logLevel', 'error'], { cwd: join(root, DIR[t]) })));
  const srv = createServer((q, r) => { let f = join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!f.startsWith(out) || !existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f)); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${srv.address().port}/claude/`;
  return { url, of: (t) => (t === '01' ? url : `${url}${DIR[t]}/`), close: () => srv.close() };
}
