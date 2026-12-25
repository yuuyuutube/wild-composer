// og-<place>.jpg: the picture a chat shows for a shared piece, drawn by the site's own scenes. node scripts/brand-places.mjs
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const js = (await esbuild.build({ stdin: { resolveDir: root, loader: 'ts', contents: `import { PLACES } from './src/scene'; import { restStage } from './src/scene/stage'; import { INKS, grain } from './src/scene/ink';
window.og = (id) => { const c = document.querySelector('canvas'); c.width = 2400; c.height = 1260; const g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = INKS[id].paper; g.fillRect(0, 0, 1200, 630);
 const s = restStage({ time: 2.2, beat: 5.3, progress: 0.6, crowd: 1 }); for (const k in s.pulse) Object.assign(s.pulse[k], { hit: 0.75, hold: 1, pitch: 0.7, count: 3 }); PLACES[id](g, { w: 1200, h: 630, top: 24, bottom: 24 }, s); grain(g, 1200, 630); };` }, bundle: true, write: false, format: 'iife', alias: { '@core': `${root}../01-melody-paint/src`, '@song': `${root}../04-music-collage/src` } })).outputFiles[0].text;
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.setContent('<body style="margin:0"><canvas style="width:1200px;height:630px;display:block"></canvas>'); await p.addScriptTag({ content: js });
for (const id of ['bistro', 'fest', 'isekai']) { await p.evaluate((x) => window.og(x), id); await p.screenshot({ path: `${root}public/og-${id}.jpg`, type: 'jpeg', quality: 86 }); }
await b.close(); console.log('ok');
