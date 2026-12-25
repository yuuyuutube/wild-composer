// Drives the built site like a person, under a sub-folder as on GitHub Pages. node scripts/e2e.mjs [outDir] [only]
import { chromium } from 'playwright';
import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), dist = join(root, 'dist'), OUT = process.argv[2] ?? join(root, '../evaluation/lite/shots'), only = process.argv[3];
if (!existsSync(join(dist, 'index.html'))) { console.error('先執行 npm run build'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (!u.startsWith('/pages/wild-composer/claude-lite/')) { s.statusCode = 404; return s.end(); } let f = join(dist, u.slice('/pages/wild-composer/claude-lite/'.length)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', TYPE[extname(f)] ?? 'application/octet-stream'); s.end(readFileSync(f)); }).listen(0);
const URL0 = `http://localhost:${srv.address().port}/pages/wild-composer/claude-lite/`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0; const lines = [];
const ok = (n, c, x = '') => { c ? pass++ : fail++; lines.push(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : `  ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
const sort = (x) => (Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])])) : x), same = (a, b) => JSON.stringify(sort(a)) === JSON.stringify(sort(b));
const STEPS = ['comp', 'rhythm', 'melody', 'second', 'form', 'ending'];

async function person(name, { w = 1280, h = 800, touch = false, reduced = false, seed = 21 } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true });
  const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('response', (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
  const u = { p, c, errs, name,
    open: async () => { await p.goto(`${URL0}?seed=${seed}`); await p.waitForSelector('.gate'); },
    hit: async (l) => { const x = typeof l === 'string' ? p.locator(l).first() : l.first(); await x.waitFor({ timeout: 8000 }); touch ? await x.tap() : await x.click(); },
    btn: (t) => p.getByRole('button', { name: t }), sounds: () => p.waitForFunction(() => window.__player.playing, null, { timeout: 8000 }), silent: () => p.evaluate(() => !window.__player.playing),
    shot: (n) => p.screenshot({ path: `${OUT}/${name}-${n}.png` }),
    fits: async (at) => { const r = await p.evaluate(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('page'); for (const e of document.querySelectorAll('.app button,.app input,.app h1,.app p:not(.note)')) { if (e.closest('.tray') || getComputedStyle(e).visibility === 'hidden') continue; const b = e.getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 && !e.closest('.body') || b.top < -1 && !e.closest('.body'))) out.push(`${e.className || e.tagName}:${e.textContent.slice(0, 12)}`); } return out; }); ok(`${name}：${at} 沒有東西超出畫面`, r.length === 0, r); },
    small: async (at) => { const r = await p.evaluate(() => [...document.querySelectorAll('.app button:not(:disabled)')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.height < 43.5 || b.width < 33.5); }).map((e) => `${e.getAttribute('aria-label') ?? e.textContent} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`)); ok(`${name}：${at} 觸控目標夠大`, r.length === 0, r); },
    end: async () => { ok(`${name}：沒有錯誤訊息`, errs.length === 0, errs.slice(0, 4)); await c.close(); },
    place: async (i) => { await u.hit(u.btn('開始創作')); await p.waitForTimeout(500); await u.hit(p.locator('.panels button').nth(i)); await p.waitForSelector('.cards .pick'); },
    choose: async (i = 0) => { await u.hit(p.locator('.cards .pick').nth(i)); await u.sounds(); await u.hit(u.btn('選擇並繼續')); await p.waitForTimeout(120); },
  };
  return u;
}
const db = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('wild-composer-claude-lite-2'); r.onsuccess = () => { const q = r.result.transaction('pieces').objectStore('pieces').getAll(); q.onsuccess = () => { ok(q.result); r.result.close(); }; }; }));
const grab = async (u, act) => { const [d] = await Promise.all([u.p.waitForEvent('download', { timeout: 60000 }), act()]); const f = await d.path(); return { name: d.suggestedFilename(), bytes: readFileSync(f), path: f }; };

const TESTS = {
  // each scene from the first card to the finished piece, at three sizes
  ...Object.fromEntries([['desk', { w: 1280, h: 800 }, 0], ['phone', { w: 390, h: 844, touch: true }, 1], ['tablet', { w: 820, h: 1180, touch: true }, 2], ['small', { w: 360, h: 640, touch: true }, 0]].map(([n, o, sc]) => [n, async () => {
    const u = await person(n, o), { p } = u; await u.open(); await p.waitForTimeout(1500); await u.shot('0-home'); await u.fits('首頁'); await u.small('首頁');
    await u.hit(u.btn('開始創作')); await p.waitForTimeout(1100); await u.shot('1-places'); const names = await p.locator('.panels button').allTextContents(); ok(`${n}：場景順序`, names.join() === '餐酒館,音樂祭,異世界', names);
    await u.hit(p.locator('.panels button').nth(sc)); await p.waitForTimeout(1400);
    for (const [i, s] of STEPS.entries()) {
      ok(`${n}：${s} 有三張卡`, await p.locator('.cards .pick').count() === 3); ok(`${n}：${s} 還沒選不能繼續`, await u.btn('選擇並繼續').isDisabled());
      await u.hit(p.locator('.cards .pick').nth(i % 3)); await u.sounds(); await p.waitForTimeout(1250); await u.shot(`2-${i + 1}${s}`); await u.fits(s); if (i < 2) await u.small(s);
      const before = (await db(p))[0]?.picks?.[s]; ok(`${n}：${s} 試聽不會直接採用`, !before, before);
      await u.hit(u.btn('選擇並繼續')); await p.waitForTimeout(200); ok(`${n}：${s} 選完聲音停止`, await u.silent());
    }
    await p.waitForSelector('.done'); await u.shot('3-done'); await u.fits('完成頁'); await u.small('完成頁');
    await u.hit(u.btn('播放整首')); await u.sounds(); await p.waitForTimeout(2300);
    const t = await p.evaluate(() => ({ a: document.querySelector('[data-now]').textContent, b: document.querySelector('[data-total]').textContent, pos: window.__player.position() / 960 })); const bpm = (await db(p))[0].bpm;
    ok(`${n}：時間是 mm:ss 且和聲音同步`, /^\d\d:\d\d$/.test(t.a) && /^\d\d:\d\d$/.test(t.b) && Math.abs(Number(t.a.slice(3)) - t.pos * 60 / bpm) < 1.2, t);
    await u.hit(p.locator('.parts button').nth(5)); await p.waitForTimeout(500); const q = await p.evaluate(() => window.__player.position() / 3840); ok(`${n}：跳到第六段是整首的位置`, q >= 20 && q < 21.5, q); await u.shot('4-playing');
    await u.hit(p.locator('.parts button').nth(7)); await p.waitForTimeout(4200); await u.shot('5-ending');
    await u.hit(u.btn('停止播放')); await p.waitForTimeout(150); ok(`${n}：停止後回到 00:00`, await p.locator('[data-now]').textContent() === '00:00');
    await u.hit(u.btn('匯出到其他工具')); await p.waitForTimeout(300); await u.shot('6-export'); await u.fits('匯出'); await u.end();
  }])),
  // one person sends, another opens: two separate browsers with nothing in common but the address
  ...Object.fromEntries([['desk', { w: 1280, h: 800 }, 0], ['phone', { w: 390, h: 844, touch: true }, 1], ['tablet', { w: 820, h: 1180, touch: true }, 2], ['small', { w: 360, h: 640, touch: true }, 2]].map(([n, o, sc]) => [`share-${n}`, async () => {
    const a = await person(`share-${n}`, { ...o, seed: 90 + sc }), t = `分享 ${n}`;
    await a.c.grantPermissions(['clipboard-read', 'clipboard-write']); await a.p.addInitScript(() => { navigator.share = async (d) => { window.__shared = d; }; });
    await a.open(); await a.hit(a.btn('隨機產生一首')); await a.p.waitForTimeout(500); await a.hit(a.p.locator('.panels button').nth(sc)); await a.p.waitForSelector('.done');
    await a.p.locator('.title input').fill('雨天的 <b>曲子</b>'); await a.p.keyboard.press('Enter'); await a.p.waitForTimeout(1200); await a.shot('1-own'); await a.fits('完成頁'); await a.small('完成頁');
    await a.hit(a.btn('分享')); await a.p.waitForTimeout(200); const got = await a.p.evaluate(async (touch) => (touch ? window.__shared?.url : navigator.clipboard.readText()), !!o.touch);
    ok(`${t}：連結短、指向場景頁`, got?.startsWith(`${URL0}${['bistro', 'fest', 'isekai'][sc]}/#p=1.`) && got.length < 200, got); const sent = (await db(a.p))[0];
    if (!o.touch) ok(`${t}：有說已複製`, await a.p.locator('.note.on').textContent() === '連結複製好了。');
    const b = await person(`share-${n}-friend`, o), { p } = b; await p.goto(got); await p.waitForSelector('.done'); await p.waitForTimeout(1500); await b.shot('2-friend'); await b.fits('朋友的畫面'); await b.small('朋友的畫面');
    ok(`${t}：名稱原樣顯示`, await p.locator('.theirs').textContent() === '雨天的 <b>曲子</b>'); ok(`${t}：樂手沒有被面板遮住`, !o.touch || o.w > 699 || await p.evaluate(() => Math.abs(document.querySelector('.scene').getBoundingClientRect().bottom - 16 - document.querySelector('.sheet').getBoundingClientRect().top) < 2)); ok(`${t}：沒有自己播放`, await b.silent()); ok(`${t}：沒有偷放進作品`, (await db(p)).length === 0);
    await b.hit(b.btn('播放整首')); await b.sounds(); await p.waitForTimeout(700); ok(`${t}：聽得到，時間在走`, await p.evaluate(() => window.__player.position() > 0)); await b.hit(b.btn('停止播放'));
    await p.reload(); await p.waitForSelector('.theirs'); ok(`${t}：重新整理還在`, true);
    await b.hit(b.btn('改編')); await p.waitForTimeout(350); await b.shot('3-swap'); await b.fits('改編');
    await b.hit(p.locator('.swap button').nth(1)); await p.waitForTimeout(200); await b.hit(b.btn('重新抽選')); await p.waitForTimeout(300); await b.hit(p.locator('.cards .pick').nth(1)); await b.sounds(); ok(`${t}：抽卡試聽不算收下`, (await db(p)).length === 0);
    await b.hit(b.btn('選擇並繼續')); await p.waitForSelector('.dialog'); await b.hit(p.locator('.choice').nth(0)); await p.waitForTimeout(700); let l = await db(p); ok(`${t}：改編存成自己的一份`, l.length === 1 && l[0].title === '雨天的 <b>曲子</b>（改 1）' && l[0].picks.rhythm !== sent.picks.rhythm && l[0].picks.melody === sent.picks.melody, l.map((x) => x.title)); ok(`${t}：改編後網址不再是朋友的`, !p.url().includes('#'), p.url());
    await p.goto('about:blank'); await p.goto(got); await b.hit(b.btn('收進作品')); await p.waitForTimeout(500); l = await db(p); const kept = l.find((x) => x.title === sent.title); ok(`${t}：收進作品，音符一個不差`, l.length === 2 && same(kept?.music, sent.music), l.length); ok(`${t}：收下後可以改名、匯出、再分享`, await p.locator('.title input').count() === 1 && await b.btn('匯出到其他工具').isVisible() && await b.btn('分享').isVisible()); await b.shot('4-kept');
    await p.goto('about:blank'); await p.goto(got); await p.waitForSelector('.done'); await p.waitForTimeout(400); ok(`${t}：再開一次就是作品裡那一份，不會重複`, await p.locator('.title input').count() === 1 && (await db(p)).length === 2);
    await a.end(); await b.end();
  }])),
  'share-edges': async () => {
    const LINKS = JSON.parse(readFileSync(join(root, 'tests/fixtures/links.json'), 'utf8')), u = await person('share-edges', { seed: 60 }), { p } = u;
    await p.goto(`${URL0}#${LINKS[0]}`); await p.waitForSelector('.theirs'); ok('從首頁網址也打得開', true); await p.goBack(); await p.waitForSelector('.gate'); ok('上一頁回到首頁，網址清乾淨', !p.url().includes('#'), p.url()); await p.waitForTimeout(300); ok('回首頁後不會又跳回來', await p.locator('.gate').count() === 1);
    await p.evaluate((h) => { location.hash = h; }, LINKS[20]); await p.waitForSelector('.theirs'); await p.waitForTimeout(400); ok('同一個分頁再開一個連結', await p.locator('.theirs').count() === 1 && p.url().endsWith(LINKS[20]), p.url());
    await p.evaluate((h) => { location.hash = h; }, LINKS[41]); await p.waitForTimeout(700); ok('聽著一首又開另一首，會換過去', await p.locator('.theirs').count() === 1 && p.url().endsWith(LINKS[41]) && await p.locator('main').getAttribute('data-scene') === LINKS[41].split('.')[1], p.url());
    await p.goto('about:blank'); await p.goto(`${URL0}bistro/#${LINKS[0].slice(0, 50)}`); await p.waitForSelector('.dialog'); await p.waitForTimeout(400); await u.shot('broken'); ok('少一段的連結會說明', (await p.locator('.dialog').textContent()).includes('請對方再傳一次')); await p.keyboard.press('Escape'); ok('關掉後是正常的首頁', await p.locator('.gate').count() === 1 && await p.locator('.dialog').count() === 0);
    // from a place's own page the rest of the site still works, and a piece from an older engine carries its notes
    await u.hit(u.btn('隨機產生一首')); await p.waitForTimeout(500); await u.hit(p.locator('.panels button').nth(1)); await p.waitForSelector('main[data-saved="ok"] .done');
    await p.evaluate(() => new Promise((done, no) => { setTimeout(() => no(new Error('db')), 5000); const r = indexedDB.open('wild-composer-claude-lite-2'); r.onsuccess = () => { const t = r.result.transaction('pieces', 'readwrite'), s = t.objectStore('pieces'); s.getAll().onsuccess = (e) => { const x = e.target.result[0]; x.engine = 'lite-1.9'; x.music[0].parts[0].notes[0].v = 0.4321; s.put(x); }; t.oncomplete = () => { r.result.close(); done(); }; }; }));
    await p.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('no'); }; }); await p.reload(); await p.waitForSelector('.gate'); await p.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('no'); }; });
    await u.hit(u.btn('作品')); await u.hit(p.locator('.work').first()); await p.waitForSelector('.done'); await p.waitForTimeout(500); await u.hit(u.btn('分享')); await p.waitForSelector('.address'); await p.waitForTimeout(300); await u.shot('address'); const long = await p.locator('.address').inputValue(); ok('不能複製時，直接給連結', long.includes('/fest/#n=1.'), long.slice(0, 90));
    ok('連結已經選取', await p.evaluate(() => { const i = document.querySelector('.address'); return document.activeElement === i && i.selectionEnd - i.selectionStart === i.value.length; }));
    const was = (await db(p))[0], v = await person('share-long', {}); await v.p.goto(long); await v.hit(v.btn('收進作品')); await v.p.waitForTimeout(500); ok('舊引擎的作品，音符照原樣送到', same((await db(v.p))[0].music, was.music)); await v.end(); await u.end();
  },
  cards: async () => {
    const u = await person('cards', {}), { p } = u; await u.open(); await u.place(0);
    const ids = () => p.locator('.cards .pick').evaluateAll((l) => l.map((e) => e.dataset.id)); const seen = new Set(await ids());
    await u.hit(p.locator('.keep').nth(0)); const kept = (await ids())[0]; await p.waitForTimeout(150); await u.hit(p.locator('.keep').nth(1)); await p.waitForSelector('.kept >> nth=1');
    let prev = await ids(); for (let i = 0; i < 4; i++) { await u.hit(u.btn('重新抽選')); await p.waitForTimeout(150); const now = await ids(); if (i < 2) now.forEach((x) => seen.add(x)); ok(`重抽 ${i + 1}：三張都換了`, !now.some((x) => prev.includes(x)), now); prev = now; }
    ok('初始加兩次重抽，九張都不同', seen.size === 9, [...seen]);
    await p.waitForTimeout(400); const d = (await db(p)); ok('保留的卡存了實際音符', d.length === 0 || d[0].decks.comp.kept[0].music[0].parts[0].notes.length > 0);
    await u.hit(p.locator('.kept button').first()); await u.sounds(); await u.hit(u.btn('選擇並繼續')); await p.waitForTimeout(400); const x = (await db(p))[0]; ok('重抽後仍可採用保留的卡', x.picks.comp === kept, x.picks); ok('保留的音樂存進作品', x.decks.comp.kept.length === 2 && x.decks.comp.kept[0].music[0].parts[0].notes.length > 3);
    // quick, repeated clicking: only the last one sounds
    await p.evaluate(() => { const l = [...document.querySelectorAll('.cards .pick')]; for (let i = 0; i < 9; i++) setTimeout(() => l[i % 3].click(), i * 35); }); await p.waitForTimeout(900);
    const st = await p.evaluate(() => ({ playing: window.__player.playing, on: [...document.querySelectorAll('.cards .pick')].findIndex((e) => e.getAttribute('aria-checked') === 'true'), heads: document.querySelectorAll('.head').length })); ok('快速連點只播最後一張', st.playing && st.on === 2 && st.heads === 1, st);
    await p.evaluate(() => { const l = document.querySelectorAll('.cards .pick'); l[0].click(); document.querySelector('.acts .prev').click(); }); await p.waitForTimeout(500); ok('準備中就離開，不會留下聲音', await u.silent());
    await u.hit(u.btn('隨機選一個')); await u.sounds(); ok('隨機選一個只是試聽', await p.locator('.pick[aria-checked="true"]').count() === 1);
    await u.end();
  },
  change: async () => {
    const u = await person('change', { seed: 40 }), { p } = u; await u.open(); await u.place(1); for (let i = 0; i < 6; i++) await u.choose(0); await p.waitForSelector('.done'); await p.waitForTimeout(300);
    const a = (await db(p))[0]; ok('完成的作品存了八段音符', a.music.length === 8);
    await u.hit(u.btn('修改作品')); await p.waitForTimeout(300); await u.shot('swap'); await u.hit(p.locator('.swap button').nth(0)); await p.waitForTimeout(200); await u.hit(u.btn('選擇並繼續')); await p.waitForTimeout(300);
    let all = await db(p); ok('重新確認同一張不會動到後面', all.length === 1 && JSON.stringify(all[0].music) === JSON.stringify(a.music) && Object.keys(all[0].picks).length === 6);
    await u.hit(p.locator('.path button').nth(0)); await p.waitForTimeout(200); const other = p.locator('.cards .pick[aria-checked="false"]').first(); await u.hit(other); await u.sounds(); await u.hit(u.btn('選擇並繼續')); await p.waitForSelector('.dialog'); await p.waitForTimeout(350); await u.shot('later'); ok('換伴奏前先問後面怎麼辦', await p.locator('.choice').count() === 2 && await u.silent());
    await u.hit(p.locator('.choice').nth(0)); await p.waitForSelector('.done'); await p.waitForTimeout(400); all = await db(p); const old = all.find((x) => x.id === a.id), nu = all.find((x) => x.id !== a.id);
    ok('原版一個音都沒變', JSON.stringify(old.music) === JSON.stringify(a.music)); ok('新版另存、沿用後面的選擇、音符重新配合', nu && nu.picks.melody === a.picks.melody && nu.picks.comp !== a.picks.comp && nu.music.length === 8 && nu.from.id === a.id, nu?.picks);
    await u.hit(p.locator('.path button').nth(2)); await p.waitForTimeout(200); await u.hit(p.locator('.cards .pick[aria-checked="false"]').first()); await u.sounds(); await u.hit(u.btn('選擇並繼續')); await u.hit(p.locator('.choice').nth(1)); await p.waitForTimeout(400); ok('選「後面重新選」會到下一步', await p.locator('h1').textContent() === '選擇第二段旋律'); all = await db(p); ok('又多一個版本', all.length === 3, all.length);
    await p.reload(); await p.waitForSelector('.gate'); await p.waitForTimeout(400); await u.hit(u.btn('繼續上次的作品')); await p.waitForTimeout(300); ok('重新整理後可以接著做', await p.locator('h1').textContent() === '選擇第二段旋律');
    await u.end();
  },
  quickly: async () => {
    const u = await person('quickly', { seed: 77 }), { p } = u; await u.open(); await u.hit(u.btn('隨機產生一首')); await p.waitForTimeout(400); await u.hit(p.locator('.panels button').nth(2)); await p.waitForSelector('.done'); await p.waitForTimeout(400);
    const a = (await db(p))[0]; ok('隨機產生的是正式作品（六個選擇、八段）', Object.keys(a.picks).length === 6 && a.music.length === 8 && a.scene === 'isekai');
    await p.locator('.title input').fill('測試曲'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); ok('改名會存', (await db(p))[0].title === '測試曲');
    await u.hit(u.btn('匯出到其他工具')); const got = {}; for (const k of ['cover', 'backup', 'melody', 'second', 'harmony', 'rhythm', 'collage']) got[k] = await grab(u, () => u.hit(`[data-file="${k}"]`));
    ok('七種文字檔都下載得到、檔名有作品名稱', Object.values(got).every((g) => g.name.includes('測試曲') && g.bytes.length > 300), Object.values(got).map((g) => `${g.name} ${g.bytes.length}`));
    const wav = await grab(u, () => u.hit('[data-file="wav"]')); let peak = 0; for (let i = 44; i + 1 < wav.bytes.length; i += 2) peak = Math.max(peak, Math.abs(wav.bytes.readInt16LE(i))); ok('WAV 有聲音、沒有削波', wav.bytes.toString('latin1', 0, 4) === 'RIFF' && peak > 3000 && peak < 32700, { peak, size: wav.bytes.length });
    await p.keyboard.press('Escape'); await u.hit(u.btn('作品')); await p.waitForSelector('.works'); await p.waitForTimeout(350); await u.shot('works');
    await p.setInputFiles('input[type=file]', got.backup.path); await p.waitForTimeout(600); let all = await db(p); ok('匯入備份是另一份副本，音符相同', all.length === 2 && all[0].id !== all[1].id && same(all[0].music, all[1].music), all.length);
    for (const [n, buf] of [['不是 JSON', '{{{'], ['別種檔案', got.melody.bytes.toString()], ['缺東西的備份', got.backup.bytes.toString().replace(/"music"/g, '"musik"')], ['空檔', '']]) { await p.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(buf) }); await p.waitForTimeout(250); ok(`壞檔（${n}）有說明、不動到作品`, await p.locator('.bad').isVisible() && (await db(p)).length === 2); }
    await u.hit(p.locator('.works .round').first()); await u.hit(u.btn('取消')); ok('刪除前會問', (await db(p)).length === 2); await u.hit(p.locator('.works .round').first()); await u.hit(p.locator('.sure .main')); await p.waitForTimeout(400); ok('確認後刪除一份', (await db(p)).length === 1);
    await u.end();
  },
  keys: async () => {
    const u = await person('keys', { reduced: true, seed: 5 }), { p } = u; await u.open(); const k = (x) => p.keyboard.press(x);
    await u.btn('開始創作').focus(); await k('Enter'); await p.waitForTimeout(200); await p.locator('.panels button').first().focus(); await k('Tab'); await k('Enter'); await p.waitForSelector('.cards');
    await p.locator('.pick').first().focus(); await k('Enter'); await u.sounds(); await k('ArrowRight'); await p.waitForTimeout(400); const s = await p.evaluate(() => ({ i: [...document.querySelectorAll('.pick')].indexOf(document.activeElement), c: document.activeElement.getAttribute('aria-checked') })); ok('方向鍵換卡並試聽', s.i === 1 && s.c === 'true', s);
    await u.shot('focus'); await k('Enter'); await p.waitForTimeout(200); ok('再按一次停止', await u.silent());
    const t0 = await p.evaluate(() => window.__view.s?.time ?? 0); await p.waitForTimeout(400); ok('減少動態：畫面不漂動', (await p.evaluate(() => window.__view.s?.time ?? 0)) === t0);
    ok('沒有原生選單與勾選框', await p.evaluate(() => document.querySelectorAll('select,input[type=radio],input[type=checkbox]').length === 0));
    await k('Escape'); await u.hit(u.btn('導覽')); await p.waitForTimeout(300); for (let i = 0; i < 4; i++) { await u.shot(`guide${i + 1}`); await u.hit(p.locator('.gsay .main')); await p.waitForTimeout(200); } ok('導覽四頁走完會關閉', await p.locator('.guide').count() === 0); await p.goBack(); await p.waitForTimeout(300); ok('瀏覽器上一頁不會離開網站', p.url().startsWith(URL0)); await u.end();
  },
  lab: async () => {
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
      const u = await person(`lab${w}`, { w, h, touch }), { p } = u; await p.goto(`${URL0}#/lab`); await p.waitForSelector('.row'); ok(`試聽室 ${w}：舊連結會帶到試聽室`, p.url().includes('lab.html'), p.url());
      const names = await p.locator('[role=radio]').allTextContents(); ok(`試聽室 ${w}：只有三個公開場景、六個步驟`, ['餐酒館', '音樂祭', '異世界', '伴奏', '節奏', '主旋律', '第二段旋律', '整首安排', '結尾'].every((n) => names.includes(n)) && !names.some((n) => n.includes('海岸')), names);
      for (const place of ['餐酒館', '音樂祭', '異世界']) { await u.hit(p.getByRole('radio', { name: place })); for (const st of ['伴奏', '節奏', '主旋律', '第二段旋律', '整首安排', '結尾']) { await u.hit(p.getByRole('radio', { name: st, exact: true })); await p.waitForTimeout(60); const n = await p.locator('.row').count(), over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (n < 9 || over > 0) ok(`試聽室 ${w}：${place} ${st}`, false, { n, over }); } }
      ok(`試聽室 ${w}：18 頁每頁至少九種、沒有寬度溢出`, true);
      await u.hit(p.locator('.hear').nth(0)); await p.waitForSelector('.row.playing, .row .head'); await u.hit(p.locator('.hear').nth(1)); await p.waitForTimeout(700); ok(`試聽室 ${w}：換一項會停掉前一項`, await p.locator('.row .head').count() === 1); await u.shot('lab');
      const wav = await grab(u, () => u.hit(p.locator('.row').nth(1).getByRole('button', { name: /WAV/ }))); ok(`試聽室 ${w}：WAV 下載得到`, wav.bytes.toString('latin1', 0, 4) === 'RIFF' && wav.bytes.length > 2e5, wav.name);
      ok(`試聽室 ${w}：沒有寫進作品庫`, await p.evaluate(async () => !(await indexedDB.databases()).some((d) => d.name === 'wild-composer-claude-lite-2'))); await u.end();
    }
  },
  ending: async () => {
    const u = await person('end', { seed: 77 }), { p } = u; await u.open(); await u.hit(u.btn('隨機產生一首')); await p.waitForTimeout(300); await u.hit(p.locator('.panels button').nth(1)); await p.waitForSelector('.done'); await u.hit(u.btn('播放整首')); await u.sounds();
    const t = await p.locator('.track').boundingBox(); await p.mouse.click(t.x + t.width * 0.985, t.y + 20); await p.waitForFunction(() => !window.__player.playing, null, { timeout: 14000 }); await p.waitForTimeout(200); const e = await p.evaluate(() => [document.querySelector('[data-now]').textContent, document.querySelector('[data-total]').textContent, document.querySelector('.play').textContent]); ok('自然播完停在結尾，按鈕回到「播放整首」', e[0] === e[1] && e[2] === '播放整首', e); await u.end();
  },
};
const run = Object.entries(TESTS).filter(([n]) => !only || only.split(',').includes(n));
const queue = [...run]; await Promise.all(Array.from({ length: 5 }, async () => { for (let x; (x = queue.shift());) { try { await x[1](); } catch (e) { ok(`${x[0]} 跑完`, false, `${e.message.split('\n').slice(0, 3).join(' ')} ${/e2e\.mjs:\d+:\d+/.exec(e.stack ?? '')?.[0] ?? ''}`); } } }));
console.log(lines.filter((l) => process.env.ALL || l.startsWith('FAIL')).join('\n')); console.log(`\n${pass} PASS  ${fail} FAIL`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
