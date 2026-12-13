import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.goto('http://localhost:5230/#/');
await p.waitForTimeout(500);
const r = await p.evaluate(async () => {
  const L = window.__lite; const out = {};
  const w = L.quickWork('isekai', 7);
  const s = w.score;
  const run = async (label, f) => { const t0 = performance.now(); await L.renderScore(f(s)); out[label] = Math.round(performance.now() - t0); };
  await run('empty', (s) => ({ ...s, notes: [], hits: [] }));
  await run('drums', (s) => ({ ...s, notes: [] }));
  for (const part of Object.keys(s.mix)) await run(part + ':' + s.mix[part].timbre + ':' + s.notes.filter(n=>n.part===part).length, (s) => ({ ...s, hits: [], notes: s.notes.filter((n) => n.part === part) }));
  return out;
});
console.log(r);
await b.close();
