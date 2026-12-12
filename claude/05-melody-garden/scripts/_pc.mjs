import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1100, height: 1150 }, deviceScaleFactor: 2 });
await p.goto('http://localhost:5220/?postcards'); await p.waitForTimeout(1500);
await p.screenshot({ path: process.argv[2], timeout: 30000 });
await b.close();
