// Pictures of a scene without the app: node scripts/shot-scene.mjs <bistro|fest|isekai|cast> <outDir> ["{on:{…},…}" stage overrides]
// Writes desktop (1280×800, 250 covered below), tablet (820×1100, 300 below) and phone (390×360) at a few moments of music.
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
const root = fileURLToPath(new URL('..', import.meta.url));
const [scene = 'bistro', out = '.', extra = '{}'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const entry = `import { PLACES } from '${root}src/scene/index.ts'; import { drawPlayer } from '${root}src/scene/cast.ts'; import { restStage, ACTORS } from '${root}src/scene/stage.ts'; import { INKS, grain } from '${root}src/scene/ink.ts';
window.shot = (scene, w, h, top, bottom, over) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); g.scale(2, 2);
  const s = restStage(); for (const k in over) s[k] = typeof over[k] === 'object' && over[k] ? { ...s[k], ...over[k] } : over[k];
  if (scene === 'cast') { ['bistro','fest','isekai'].forEach((sc, r) => { g.fillStyle = INKS[sc].paper; g.fillRect(0, r * h / 3, w, h / 3); ACTORS.forEach((a, i) => drawPlayer(g, a, sc, { x: w * (i + 0.5) / 5, y: (r + 1) * h / 3 - 24, size: h / 3 * 0.78 }, s)); }); }
  else { g.fillStyle = INKS[scene].paper; g.fillRect(0, 0, w, h); PLACES[scene](g, { w, h, top, bottom }, s); }
  grain(g, w, h); document.body.replaceChildren(c); c.style.cssText = 'display:block;width:' + w + 'px;height:' + h + 'px'; };`;
const js = (await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', alias: { '@core': `${root}../01-melody-paint/src`, '@song': `${root}../04-music-collage/src` } })).outputFiles[0].text;
const srv = http.createServer((_, s) => { s.setHeader('content-type', 'text/html'); s.end('<!doctype html><body style="margin:0">'); }).listen(0);
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage({ deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.error('ERR', e.message));
await p.goto(`http://localhost:${srv.address().port}/`); await p.addScriptTag({ content: js });
const mus = (n, x = {}) => ({ time: 3 + n * 0.37, beat: 8 + n * 0.5, pulse: Object.fromEntries(['cat', 'bear', 'tanuki', 'heron', 'frog'].map((a, i) => [a, { hit: (n + i) % 2 ? 0.95 : 0.1, hold: (n + i) % 3 ? 1 : 0, pitch: ((n * 3 + i * 2) % 7) / 6, count: 10 + n + i }])), drums: { kick: n % 2, snare: (n + 1) % 2, hat: 0.6 }, ...x });
const base = eval(`(${extra})`);
const jobs = scene === 'cast' ? [['cast-a', 1400, 1080, 0, 0, mus(0)], ['cast-b', 1400, 1080, 0, 0, mus(1)], ['cast-rest', 1400, 1080, 0, 0, {}]]
  : [['desk-empty', 1280, 800, 64, 250, { on: { cat: 0, bear: 0, tanuki: 0, heron: 0, frog: 0 }, crowd: 0.1 }], ['desk-mid', 1280, 800, 64, 250, mus(1)], ['desk-late', 1280, 800, 64, 110, mus(2, { progress: 0.9, crowd: 1 })], ['desk-bow', 1280, 800, 64, 110, mus(3, { progress: 1, bow: 1, crowd: 1 })], ['tablet', 820, 1100, 60, 400, mus(1)], ['phone', 390, 360, 52, 14, mus(2)]];
for (const [name, w, h, top, bottom, o] of jobs) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((a) => window.shot(...a), [scene, w, h, top, bottom, { ...o, ...base }]); await p.screenshot({ path: `${out}/${scene}-${name}.png` }); }
console.log(`${jobs.length} pictures in ${out}`); await b.close(); srv.close();
