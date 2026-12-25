// After `vite build`: dist/<place>/index.html, the page a shared link opens. It is the same site; only the picture and the
// words a chat shows are different, because chats read the page and never see what is behind the #.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dist = fileURLToPath(new URL('../dist/', import.meta.url)), SITE = 'https://yuuyuutube.github.io/pages/wild-composer/claude-lite/';
const PLACES = { bistro: '餐酒館的一首曲子', fest: '音樂祭的一首曲子', isekai: '異世界的一首曲子' }, SAY = '按播放就能聽，也可以改成自己的。';
const page = readFileSync(join(dist, 'index.html'), 'utf8');
for (const [id, title] of Object.entries(PLACES)) {
  let h = page;
  const swap = (from, to) => { const n = h.split(from).length - 1; if (!n) throw new Error(`index.html no longer has: ${from}`); h = h.replaceAll(from, to); };
  // assets stay one folder up; no og:url, because it would send people to an address without the piece
  swap('="./', '="../'); swap(/ *<meta property="og:url"[^>]*>\n/.exec(h)?.[0] ?? 'og:url', '');
  swap('content="CLAUDE LITE"', `content="${title}"`); swap('content="選六次，完成一首器樂曲"', `content="${SAY}"`); swap(`${SITE}og.png`, `${SITE}og-${id}.jpg`);
  mkdirSync(join(dist, id), { recursive: true }); writeFileSync(join(dist, id, 'index.html'), h);
}
console.log(`places: ${Object.keys(PLACES).join(', ')}`);
