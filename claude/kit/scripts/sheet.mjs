// Contact sheet: node kit/scripts/sheet.mjs out.png columns width image…
import fs from 'node:fs'; import { chromium } from './_build.mjs';
const [out, cols, w, ...f] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: cols * w + 10, height: 400 } });
await p.setContent(`<div style="display:grid;grid-template-columns:repeat(${cols},${w - 6}px);gap:6px;align-items:start">${f.map((x) => `<img style="width:100%;border:1px solid #999" src="data:image/png;base64,${fs.readFileSync(x).toString('base64')}">`).join('')}</div>`); await p.waitForTimeout(200); await p.screenshot({ path: out, fullPage: true }); await b.close();
