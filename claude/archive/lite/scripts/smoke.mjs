// Open a page and print page errors. Usage: node scripts/smoke.mjs <url>
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', String(e), e.stack));
p.on('console', (m) => console.log('LOG', m.type(), m.text()));
await p.goto(process.argv[2] ?? 'http://localhost:5230/');
await p.waitForTimeout(1500);
console.log((await p.content()).slice(0, 300));
await b.close();
