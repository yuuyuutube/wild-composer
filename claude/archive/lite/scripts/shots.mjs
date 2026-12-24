// Screenshots of the main screens at given widths. Usage: node scripts/shots.mjs <base-url> <out-dir>
import { chromium } from 'playwright';
const base = process.argv[2] ?? 'http://localhost:5230/';
const out = process.argv[3] ?? 'shots';
const sizes = [[1400, 900, 'desk'], [390, 844, 'phone']];
const browser = await chromium.launch({ channel: 'chrome' });
for (const [w, h, tag] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '#/');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${tag}-1-home.png`, fullPage: true });
  await page.goto(base + '#/new');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${tag}-2-scenes.png`, fullPage: true });
  await page.click('[data-testid=go-jazz]');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${tag}-3-step1.png`, fullPage: true });
  // go through all steps
  for (let i = 0; i < 6; i++) {
    await page.locator('[data-testid=card]').first().locator('[data-testid=preview]').click();
    await page.waitForTimeout(300);
    if (i === 2) await page.screenshot({ path: `${out}/${tag}-4-step3.png`, fullPage: true });
    await page.click('[data-testid=choose]');
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(500);
  await page.click('[data-testid=play-song]');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${tag}-5-done.png`, fullPage: true });
  await page.goto(base + '#/lab');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${tag}-6-lab.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(tag, 'errors:', errors.slice(0, 5), 'overflow', overflow);
  await ctx.close();
}
await browser.close();
