// Draws og.png and apple-touch-icon.png with the app's own vine. Needs the dev server: node scripts/brand.mjs
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(process.argv[2] ?? 'http://localhost:5230/');
await p.evaluate(async () => {
  const { drawVine } = await import('/src/ui/plant.ts'), { SEEDS, seedPhrase } = await import('/src/music/seeds.ts');
  const ph = seedPhrase(SEEDS.find((s) => s.id === 'vine-growing')), x = (t) => 120 + (t / ph.len) * 1010, y = (q) => 408 - (q - 60) * 15, v = drawVine(ph, { x, y, row: 21 }, 520, 56);
  const posts = [120, 372, 625, 877, 1130].map((q, i) => `<path class="vg-post" d="M${q - 5} ${60 + (i % 3) * 6}l11 -2 2 470 -14 0z"/>`).join(''), wires = [110, 158, 206, 254, 302, 350, 398, 446].map((q, i) => `<path class="vg-wire ${i % 3 ? '' : 'is-core'}" style="stroke-width:${i % 3 ? 2 : 3}" d="M118 ${q}Q246 ${q + 7} 372 ${q}T625 ${q}T877 ${q}T1130 ${q}"/>`).join('');
  document.body.innerHTML = `<svg width="1200" height="630" viewBox="0 0 1200 630" style="display:block;background:#E8E1D4">${wires}${posts}<path class="vg-soil" d="M0 520Q100 506 210 517T430 512T660 520T900 510T1200 518V630H0Z"/><path class="v-stem" stroke-width="8" d="${v.stem}"/>${v.tendrils.map((d) => `<path class="v-tendril" stroke-width="4" d="${d}"/>`).join('')}${v.leaves.map((l, i) => `<g class="v-leaf${i === 4 ? ' is-lit' : ''}" style="transform:none"><path class="v-under" d="${l.body}" transform="translate(6 7)"/><path class="v-body" d="${l.body}"/><path class="v-shade" d="${l.shade}"/><path class="v-rib" style="stroke-width:2.6" d="${l.rib}"/>${l.veins ? `<path class="v-rib v-vein" style="stroke-width:2" d="${l.veins}"/>` : ''}</g>`).join('')}<text x="97" y="590" font-family="Helvetica Neue, Helvetica, Arial" font-weight="800" font-size="36" letter-spacing="5" fill="#1e1c1a">MELODY GARDEN</text></svg>`;
});
await p.screenshot({ path: 'public/og.png' });
const q = await b.newPage({ viewport: { width: 180, height: 180 } });
await q.setContent(`<body style="margin:0">${readFileSync('public/favicon.svg', 'utf8').replace('<svg ', '<svg width="180" height="180" style="display:block" ').replace('rx="16"', '')}</body>`);
await q.screenshot({ path: 'public/apple-touch-icon.png' });
await b.close();
