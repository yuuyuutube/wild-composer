// Run a TypeScript file in real Chrome (Web Audio works): node kit/scripts/web.mjs file.ts 'window.go()'
// The file puts what it wants on window. The expression's value is printed as JSON (arrays of rows as a table with --table).
// An object { files: { 'name.wav': base64 } } is written to the folder given by --out=DIR.
import http from 'node:http'; import { mkdirSync, writeFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path';
import { bundle, chromium } from './_build.mjs';
const [file, expr = 'window.go()', ...o] = process.argv.slice(2), dir = o.find((x) => x.startsWith('--out='))?.slice(6);
const js = (await bundle(resolve(file), { write: false, format: 'iife' })).outputFiles[0].text, srv = http.createServer((_, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset=utf-8>'); }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] }); let bad = 0;
try { const p = await b.newPage(); p.setDefaultTimeout(0); p.on('pageerror', (e) => { bad++; console.error('PAGE ERROR', e.message); }); p.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); else if (m.type() === 'info') console.log(m.text()); }); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.addScriptTag({ content: js }); const x = await p.evaluate(expr);
  if (dir && x?.files) { for (const [k, v] of Object.entries(x.files)) { const f = join(dir, k); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.from(v, 'base64')); } console.log(`${Object.keys(x.files).length} files → ${dir}`); delete x.files; }
  if (o.includes('--table') && Array.isArray(x)) console.table(x); else console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 1)); } catch (e) { bad++; console.error(e.message); } finally { await b.close(); srv.close(); } process.exit(bad ? 1 : 0);
