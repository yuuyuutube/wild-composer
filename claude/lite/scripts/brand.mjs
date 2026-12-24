// favicon.svg, apple-touch-icon.png and og.png, drawn with the site's own inks and musicians.
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)); mkdirSync(`${root}public`, { recursive: true });
// one chosen slip of paper with a tune on it
const mark = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${pad ? '<path fill="#E9DFCD" d="M0 0h64v64H0z"/>' : ''}<g transform="translate(32 32) scale(${pad ? 0.8 : 1}) translate(-32 -32)"><path fill="#D3A04A" d="M15 12 55 6l5 45-41 6z"/><path fill="#9B3F37" d="M5 9 51 5l5 47-46 6z"/><path fill="none" stroke="#FFF8EA" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" d="M15 41c5 1 6-15 12-16s5 11 11 9 4-14 10-17"/></g></svg>`;
writeFileSync(`${root}public/favicon.svg`, mark(false));
const js = (await esbuild.build({ stdin: { resolveDir: root, loader: 'ts', contents: `import { drawPlayer } from './src/scene/cast'; import { restStage } from './src/scene/stage'; import { INKS, blob, grain, rnd } from './src/scene/ink';
window.og = () => { const c = document.querySelector('canvas'), g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = INKS.bistro.paper; g.fillRect(0, 0, 1200, 630);
 g.save(); g.translate(0, -58); blob(g, [[90, 520], [330, 498], [620, 506], [900, 494], [1120, 514], [1080, 566], [800, 580], [430, 584], [130, 572]], INKS.bistro.wash, 1);
 const s = restStage({ time: 2.2, beat: 5.3 }); for (const k in s.pulse) Object.assign(s.pulse[k], { hit: 0.75, hold: 1, pitch: 0.7, count: 3 });
 for (const [w, x, y, z] of [['cat', 205, 536, 235], ['bear', 435, 540, 370], ['tanuki', 690, 536, 235], ['heron', 893, 548, 370], ['frog', 1035, 552, 170]]) drawPlayer(g, w, 'bistro', { x, y, size: z }, s); g.restore(); grain(g, 1200, 630); };` }, bundle: true, write: false, format: 'iife' })).outputFiles[0].text;
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); await p.setContent('<body style="margin:0"><canvas width="2400" height="1260" style="width:1200px;height:630px;display:block"></canvas>'); await p.addScriptTag({ content: js }); await p.evaluate(() => window.og()); await p.screenshot({ path: `${root}public/og.png` });
await p.setViewportSize({ width: 180, height: 180 }); await p.setContent(`<body style="margin:0"><div style="width:180px;height:180px">${mark(true)}</div>`); await p.screenshot({ path: `${root}public/apple-touch-icon.png` }); await b.close(); console.log('ok');
