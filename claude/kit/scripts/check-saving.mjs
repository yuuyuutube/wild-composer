// Closing the page right after a change must not lose it. Real Chrome, the shared `Works` of 06–08: node kit/scripts/check-saving.mjs
import http from 'node:http'; import { bundle, chromium } from './_build.mjs';
const js = (await bundle({ contents: `import { Works } from '@kit/ui/base'; window.W = new Works('check-saving');` }, { write: false, format: 'iife' })).outputFiles[0].text;
const srv = http.createServer((q, r) => { r.setHeader('content-type', q.url === '/a.js' ? 'text/javascript' : 'text/html'); r.end(q.url === '/a.js' ? js : '<!doctype html><meta charset=utf-8><script src=/a.js></script>'); }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ channel: 'chrome' }), url = `http://127.0.0.1:${srv.address().port}/`; let bad = 0; const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'PASS' : 'FAIL', what, more); };
const page = async () => { const p = await (await b.newContext()).newPage(); await p.goto(url); return p; }, change = (p, n, at = n) => p.evaluate(([n, at]) => { W.later(() => ({ p: { id: 'a', title: 't' + n, updatedAt: at, n }, wmf: null }), (s) => { window.S = s; }); }, [n, at]);
const got = (p) => p.evaluate(async () => ({ n: (await W.load('a'))?.n, row: (await W.shelf.get('own', 'a'))?.own.n, aside: localStorage.getItem('check-saving:aside') })), saved = (p) => p.waitForFunction(() => window.S === 'saved');
// the hard case: the browser gives the closing page no time for its database at all
const deaf = (p) => p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new Error('closing'); }; });
try {
  { const p = await page(); let lost = 0; for (let n = 1; n <= 12; n++) { await change(p, n); await p.reload(); if ((await got(p)).n !== n) lost++; } ok('change, then reload at once, twelve times', !lost, `lost ${lost}`); }
  { const p = await page(); await change(p, 1); await saved(p); await change(p, 2); await deaf(p); await p.reload(); const g = await got(p); ok('no time for the database: the change comes back and is saved', g.n === 2 && g.row === 2 && g.aside === null, JSON.stringify(g)); }
  { const p = await page(); await change(p, 5); await saved(p); await change(p, 4); await deaf(p); await p.reload(); const g = await got(p); ok('an undo (older date) is kept too', g.n === 4 && g.row === 4, JSON.stringify(g)); }
  { const p = await page(); await change(p, 1); await deaf(p); await p.reload(); await p.evaluate(() => W.save({ id: 'a', title: 'later', updatedAt: Date.now() + 1000, n: 9 }, null)); const g = await got(p); ok('a newer save elsewhere wins', g.n === 9 && g.aside === null, JSON.stringify(g)); }
  { const p = await page(); await change(p, 1); await saved(p); await p.reload(); ok('nothing is put aside when all is saved', (await got(p)).aside === null); }
} finally { await b.close(); srv.close(); } process.exitCode = bad ? 1 : 0;
