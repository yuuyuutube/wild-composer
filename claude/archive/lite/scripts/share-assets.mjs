// Draw og.png (1200×630) and apple-touch-icon.png (180×180) with the app's own scene code.
// Usage: node scripts/share-assets.mjs <dev-url>   (writes into public/)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5230/';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.goto(url);
await p.waitForFunction(() => window.__lite?.drawScene);
await p.evaluate(() => document.fonts.ready);
const out = await p.evaluate(() => {
  const { drawScene } = window.__lite;
  const og = document.createElement('canvas');
  og.width = 1200; og.height = 630;
  const g = og.getContext('2d');
  g.fillStyle = '#f6f3ee'; g.fillRect(0, 0, 1200, 630);
  g.save(); g.beginPath(); g.rect(0, 0, 1200, 390); g.clip();
  drawScene(g, 'home', 1200, 390, 5, { energy: 1 });
  g.restore();
  g.fillStyle = '#1f1b2e';
  g.font = '700 64px "Noto Sans TC","PingFang TC",sans-serif';
  g.textBaseline = 'alphabetic';
  g.fillText('一步一步，完成一首音樂。', 72, 500);
  g.font = '500 26px "Helvetica Neue",Helvetica,Arial,sans-serif';
  g.fillStyle = '#5a43b8';
  g.fillText('WILD COMPOSER · CLAUDE LITE', 74, 560);
  return { og: og.toDataURL('image/png') };
});
// the touch icon is the favicon drawing at 180 px (no rounded corners: iOS rounds it)
const icon = await p.evaluate(async () => {
  const txt = await (await fetch('./favicon.svg')).text();
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt.replace('rx="14"', 'rx="0"'));
  await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 180;
  c.getContext('2d').drawImage(img, 0, 0, 180, 180);
  return c.toDataURL('image/png');
});
out.icon = icon;
writeFileSync('public/og.png', Buffer.from(out.og.split(',')[1], 'base64'));
writeFileSync('public/apple-touch-icon.png', Buffer.from(out.icon.split(',')[1], 'base64'));
await b.close();
console.log('ok');
