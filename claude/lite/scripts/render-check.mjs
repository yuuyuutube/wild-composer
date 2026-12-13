import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
p.on('pageerror', e => console.log('ERR', String(e)));
p.on('console', m => { if (m.type()==='error') console.log('CERR', m.text()); });
await p.goto('http://localhost:5230/#/');
await p.waitForTimeout(500);
const r = await p.evaluate(async () => {
  const L = window.__lite; const out = [];
  for (const g of L.PUBLIC_ORDER) {
    const w = L.quickWork(g, 7);
    const t0 = performance.now();
    const buf = await L.renderScore(w.score);
    const t1 = performance.now();
    const st = L.stats(buf);
    out.push({ g, ms: Math.round(t1-t0), ...st, prePeak: L.renderInfo(buf).prePeak, notes: w.score.notes.length });
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
await b.close();
