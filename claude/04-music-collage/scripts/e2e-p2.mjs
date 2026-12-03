/**
 * P2 checks (構圖觀察簿, 我的構圖, storage upgrade, the 03 / 05 adapter). Called by e2e.mjs on the
 * same server and browser; `node scripts/e2e-p2.mjs` runs only these (needs the built 04).
 */
import { join } from 'node:path';

export async function runP2({ browser, page, A04, out, check, S, ready04, sleep }) {
  // ── P2-1 observe by tapping (real clock, keys and buttons) → section cards → edit → collect ──
  await S(page, async () => {
    const c = window.__collage;
    c.stop();
    await c.newSongNow('p2-blueprint');
    await c.ensureReference();
  });
  await page.locator('[data-tab=layout]').click();
  const refIds = await S(page, () => window.__collage.library.filter((b) => b.source.tool === 'reference').map((b) => b.id).slice(0, 3));
  for (const id of refIds) await page.locator(`[data-seed="${id}"]`).click();
  await page.locator('[data-act=blueprints]').click();
  await page.locator('[data-act=bp-observe]').click();
  // 240 BPM: one bar = 1 s
  await S(page, () => window.__collage.editDraft((d) => ({ ...d, tempoBpm: 240 })));
  const disabledBefore = await page.locator('[data-mark=section]').isDisabled();
  await page.locator('[data-act=bp-start]').click();
  await sleep(150);
  await page.keyboard.press('m'); // 主旋律出現
  await sleep(2000);
  await page.keyboard.press('Enter'); // 新段落
  await sleep(100);
  await page.locator('[data-mark=drums-in]').click();
  await sleep(1900);
  await page.keyboard.press('Enter');
  await sleep(100);
  await page.keyboard.press('c'); // 高潮
  await sleep(1900);
  await page.locator('[data-mark=section]').click();
  await page.keyboard.press('t'); // 主題回來
  await sleep(1950);
  await page.locator('[data-act=bp-stop]').click();
  const obs = await S(page, () => { const d = window.__collage.bpDraft; return { marks: d.marks.map((m) => m.kind), seconds: d.seconds, bpm: d.tempoBpm }; });
  await page.screenshot({ path: join(out, '16-p2-observe.png') });
  await page.locator('[data-act=bp-to-cards]').click();
  const cards0 = await S(page, () => window.__collage.bpDraft.sections.map((x) => ({ bars: x.bars, letter: x.letter, drums: x.who.drums, melody: x.who.melody, energy: x.energy })));
  // edit: card 1 one bar longer, card 3 a rest, card 2's bass comes in late, a seam, card 4 very quiet
  await page.locator('[data-bp-sec="0"] [data-act=bp-bars-plus]').click();
  await page.locator('[data-bp-sec="2"] [data-bp-letter=rest]').click();
  await page.locator('[data-bp-sec="1"] [data-bp-who=bass]').click(); // on → late
  await page.locator('[data-bp-sec="0"] [data-bp-seam="0"]').click();
  await page.locator('[data-bp-sec="0"] [data-bp-seam-kind=breath]').click();
  await page.locator('[data-bp-sec="3"] [data-bp-energy="0"]').click();
  await page.screenshot({ path: join(out, '17-p2-cards.png') });
  await page.locator('[data-act=bp-save]').click();
  await sleep(200);
  const saved = await S(page, async () => {
    const c = window.__collage;
    const d = c.bpDraft;
    const req = indexedDB.open('wild-composer-claude-04');
    const inDb = await new Promise((r) => { req.onsuccess = () => { const db = req.result; const g = db.transaction('blueprints').objectStore('blueprints').getAll(); g.onsuccess = () => { db.close(); r(g.result.length); }; }; });
    return { n: c.blueprints.length, inDb, sections: d.sections.map((x) => ({ bars: x.bars, letter: x.letter, bass: x.who.bass, seam: x.seam, energy: x.energy })) };
  });
  check('P2-1', 'P2', '構圖觀察簿: taps (keys and buttons, on a real clock) become section cards — new sections, the melody and drums coming in, the climax and the theme coming back; the cards can be edited (length, rest card, a player coming in late, seam, energy) and collected into IndexedDB',
    disabledBefore && obs.marks.length === 7 && cards0.length === 4 && cards0.every((x) => x.bars === 2) && cards0[0].drums === 'off' && cards0[1].drums === 'on' && cards0[0].melody === 'on' && cards0[2].letter === 2 && cards0[2].energy === 4 && cards0[3].letter === 0
      && saved.n === 1 && saved.inDb === 1 && saved.sections[0].bars === 3 && saved.sections[0].seam === 'breath' && saved.sections[2].letter === null && saved.sections[1].bass === 'late' && saved.sections[3].energy === 0,
    JSON.stringify({ obs, cards0, saved }));

  // ── P2-2 用它排我的素材: the blueprint on the user's seeds, heard first, accepted, undone ──
  await page.locator('[data-act=bp-try]').click();
  await page.waitForSelector('.cand [data-opt]');
  const cand = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    const o = c.candidate.options[0];
    const s = o.song;
    const plan = T.materialize(s);
    const lay = T.layout(s);
    const bass = s.lanes.find((l) => l.role === 'melody') && s.lanes.find((l) => l.role === 'bass');
    const half = lay[1].start + (Math.round((lay[1].end - lay[1].start) / 2 / 3840) * 3840);
    const bassNotes = bass ? plan.notes.filter((n) => n.laneId === bass.id && n.start >= lay[1].start && n.start < lay[1].end) : [];
    return {
      kind: c.candidate.kind, title: c.candidate.title, opts: c.candidate.options.length, note: o.note,
      secLens: s.sections.map((x) => x.lengthTicks / 3840), restClips: s.clips.filter((k) => k.sectionId === s.sections[2].id).length,
      seam: s.transitions.find((t) => t.afterSectionId === s.sections[0].id)?.kind, valid: T.validateSong(s).length, notes: plan.notes.length, drums: plan.drums.length,
      bassLate: bassNotes.length > 0 && bassNotes.every((n) => n.start >= half), songBefore: c.song.sections.length,
    };
  });
  await page.screenshot({ path: join(out, '18-p2-candidate.png') });
  await page.locator('[data-act=cand-accept]').click();
  await sleep(200);
  const acc = await S(page, () => { const c = window.__collage; const r = { secs: c.song.sections.length, valid: window.__collageTest.validateSong(c.song).length }; c.undo(); r.undone = c.song.sections.length; c.redo(); return r; });
  const songJson = await S(page, () => JSON.stringify(window.__collage.song)); // 4 sections, for the upgrade check
  await sleep(1500); // past the autosave delay (0.7 s) before the reload below
  check('P2-2', 'P2', '用它排我的素材: a layout candidate on the chosen seeds; cards shorter than their 4-bar seed keep the whole seed (said, never cut), the rest card keeps its 2 bars of silence, the seam and the late player kept, drums added from the shared groove (said), sounding, valid; nothing changes until 採用; Undo',
    cand.kind === 'layout' && cand.opts >= 1 && cand.restClips === 0 && cand.secLens[2] === 2 && cand.secLens[0] === 4 && cand.secLens[1] === 4 && cand.seam === 'breath' && cand.valid === 0 && cand.notes > 0 && cand.drums > 0 && /共用鼓點/.test(cand.note) && /不裁切/.test(cand.note) && cand.bassLate && cand.songBefore === 0 && acc.secs === 4 && acc.valid === 0 && acc.undone === 0,
    JSON.stringify({ cand, acc }));

  // ── P2-3 收藏這首的構圖 + persistence across a reload; 我的構圖 in the layout tool ──
  await page.locator('[data-act=blueprints]').click();
  await page.locator('[data-act=bp-back]').click().catch(() => {}); // the draft from before → list
  await page.locator('[data-act=bp-from-song]').click();
  const fromSong = await S(page, () => { const c = window.__collage; return { cards: c.bpDraft.sections.length, secs: c.song.sections.length, bars: c.bpDraft.sections.map((x) => x.bars), letters: c.bpDraft.sections.map((x) => x.letter) }; });
  await page.locator('[data-act=bp-save]').click();
  await sleep(200);
  await page.keyboard.press('Escape');
  await page.reload();
  await ready04(page);
  await page.keyboard.press('Escape').catch(() => {});
  const afterReload = await S(page, () => window.__collage.blueprints.map((b) => b.name));
  const reloadedSong = await S(page, () => ({ title: window.__collage.song.title, secs: window.__collage.song.sections.length }));
  await page.locator('[data-tab=layout]').click();
  for (const id of refIds) { const on = await page.locator(`[data-seed="${id}"]`).getAttribute('aria-pressed'); if (on !== 'true') await page.locator(`[data-seed="${id}"]`).click(); }
  await page.locator('[data-act=my-layouts]').click();
  await page.waitForSelector('.cand [data-opt]');
  const mine = await page.locator('.cand [data-opt]').count();
  await page.locator('[data-act=cand-cancel]').click().catch(() => S(page, () => window.__collage.cancelCandidate()));
  check('P2-3', 'P2', '收藏這首的構圖 makes one card per section of the current song; the collection (and the song) survive a reload; 我的構圖 lists every collected layout as candidates',
    fromSong.cards === fromSong.secs && fromSong.secs === 4 && afterReload.length === 2 && mine === 2 && reloadedSong.secs === 4 && reloadedSong.title === 'p2-blueprint', JSON.stringify({ fromSong, afterReload, reloadedSong, mine }));

  // ── P2-4 export / import / duplicate / delete (custom confirm) and bad files ──
  const files = await S(page, async () => {
    const c = window.__collage;
    const f = c.exportBlueprintFile(c.blueprints[0]);
    const text = await f.blob.text();
    await c.importBlueprintText(text);
    const n1 = c.blueprints.length;
    const same = JSON.stringify(c.blueprints[0].sections.map((x) => [x.bars, x.letter, x.who, x.energy, x.seam])) === JSON.stringify(JSON.parse(text).sections.map((x) => [x.bars, x.letter, x.who, x.energy, x.seam]));
    await c.importBlueprintText('{"format":"claude.wild-composer.collage-blueprint","version":1,"sections":[{"bars":4,"letter":9}]}');
    await c.importBlueprintText('not json');
    return { name: f.name, n1, same, n2: c.blueprints.length };
  });
  await page.locator('[data-act=blueprints]').click();
  const before = await page.locator('[data-bp]').count();
  await page.locator('[data-bp] [data-act=bp-dup]').first().click();
  await sleep(150);
  const dup = await page.locator('[data-bp]').count();
  await page.locator('[data-bp] [data-act=bp-delete]').first().click();
  const asked = await page.locator('[data-ask=del]').count();
  await page.locator('[data-ask=no]').click();
  const kept = await page.locator('[data-bp]').count();
  await page.locator('[data-bp] [data-act=bp-delete]').first().click();
  await page.locator('[data-ask=del]').click();
  await sleep(150);
  const del = await page.locator('[data-bp]').count();
  await page.screenshot({ path: join(out, '19-p2-collection.png') });
  check('P2-4', 'P2', 'a layout exports as .blueprint.json and imports back the same; broken / unknown files are refused and change nothing; duplicate adds one; delete asks first (取消 keeps it) and then removes one',
    /\.blueprint\.json$/.test(files.name) && files.n1 === 3 && files.same && files.n2 === 3 && before === 3 && dup === 4 && asked === 1 && kept === 4 && del === 3, JSON.stringify({ files, before, dup, asked, kept, del }));

  // ── P2-5 phone: the dialog fits (touch), no horizontal scroll; the mark buttons are big enough ──
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pp = await phone.newPage();
  await pp.goto(A04);
  await ready04(pp);
  await pp.keyboard.press('Escape').catch(() => {});
  await pp.locator('.scrim').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await S(pp, () => { window.__collage.openBlueprints([]); window.__collage.startObservation(); });
  await pp.locator('[data-act=bp-start]').tap();
  await sleep(300);
  await pp.locator('[data-mark=section]').tap();
  await sleep(2200);
  await pp.locator('[data-act=bp-stop]').tap();
  const ph = await S(pp, () => ({
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('.dialog')].some((d) => d.scrollWidth > d.clientWidth + 1),
    btn: Math.min(...[...document.querySelectorAll('.bp-mark')].map((b) => b.getBoundingClientRect().height)), marks: window.__collage.bpDraft.marks.length,
  }));
  await pp.screenshot({ path: join(out, '20-p2-phone-observe.png') });
  await pp.locator('[data-act=bp-to-cards]').tap();
  const ph2 = await S(pp, () => ({ overflow: document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('.dialog')].some((d) => d.scrollWidth > d.clientWidth + 1) }));
  await pp.screenshot({ path: join(out, '21-p2-phone-cards.png') });
  await phone.close();
  check('P2-5', 'P2,C36', 'phone (touch): observing and editing cards fit the screen without horizontal scroll; tap buttons are at least 44 px tall', !ph.overflow && !ph2.overflow && ph.btn >= 44 && ph.marks === 1, JSON.stringify({ ph, ph2 }));

  // ── P2-6 storage upgrade 1 → 2 keeps an existing song and library, adds the collection ──
  const blockJson = await S(page, () => JSON.stringify(window.__collage.library.find((b) => b.source.tool === 'reference')));
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const fp = await fresh.newPage();
  // a blank page on the same origin: the app is not loaded, so its database is made the old way
  await fp.route('**/blank-for-upgrade', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>blank</title>' }));
  await fp.goto(`${A04}blank-for-upgrade`);
  await S(fp, async ({ songJson, blockJson }) => {
    const song = JSON.parse(songJson);
    const block = JSON.parse(blockJson);
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('wild-composer-claude-04', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('songs', { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt');
        db.createObjectStore('blocks', { keyPath: 'id' });
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('songKey', 'songKey');
      };
      req.onsuccess = () => {
        const db = req.result;
        const t = db.transaction(['songs', 'blocks'], 'readwrite');
        t.objectStore('songs').put({ key: 'old-song', title: 'v1 的作品', updatedAt: Date.now(), bars: 16, song: { ...song, title: 'v1 的作品' } });
        t.objectStore('blocks').put(block);
        t.oncomplete = () => { db.close(); resolve(); };
        t.onerror = () => reject(t.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, { songJson, blockJson });
  await fp.goto(A04);
  await ready04(fp);
  const mig = await S(fp, async () => {
    const c = window.__collage;
    const dbs = await indexedDB.databases();
    const v = dbs.find((d) => d.name === 'wild-composer-claude-04')?.version;
    const ok = await c.saveBlueprint({ format: 'claude.wild-composer.collage-blueprint', version: 1, id: 'bp-mig', name: '升級後', note: '', origin: 'blank', createdAt: 1, updatedAt: 1, tempoBpm: 100, marks: [], sections: [{ id: 'x', name: '一', bars: 4, letter: 0, who: { melody: 'on', harmony: 'on', bass: 'on', drums: 'off', response: 'off' }, energy: 2, seam: 'direct' }] });
    return { version: v, title: c.song.title, sections: c.song.sections.length, songs: c.songs.map((x) => x.title), lib: c.library.length, saved: ok, bps: c.blueprints.length };
  });
  check('P2-6', 'P2', 'storage upgrade: a version-1 database with a song and a block opens as version 2; the song and the block are still there and load; the new collection works',
    mig.version === 2 && mig.title === 'v1 的作品' && mig.sections === 4 && mig.songs.includes('v1 的作品') && mig.lib >= 1 && mig.saved && mig.bps === 1, JSON.stringify(mig));

  // ── P2-7 the 03 / 05 adapter: only an existing database is read; only valid WMF works appear ──
  const project = await S(page, () => { const b = window.__collage.library.find((x) => x.source.tool === 'reference'); return JSON.stringify(b.snapshot); });
  await S(fp, async (projectJson) => {
    const p = JSON.parse(projectJson);
    const bad = { ...p, notes: [{ id: 'n1', trackId: p.tracks[0].id, startTick: -50, durationTicks: 0, pitch: 400, velocity: 2 }] };
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('wild-composer-claude-05', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'key' });
      req.onsuccess = () => {
        const db = req.result;
        const t = db.transaction('projects', 'readwrite');
        t.objectStore('projects').put({ key: 'ok', title: '05 的作品', updatedAt: Date.now(), project: { ...p, title: '05 的作品' } });
        t.objectStore('projects').put({ key: 'bad', title: '壞掉的', updatedAt: Date.now(), project: bad });
        t.objectStore('projects').put({ key: 'junk', title: 'junk', updatedAt: Date.now(), project: { format: 'something-else' } });
        t.oncomplete = () => { db.close(); resolve(); };
        t.onerror = () => reject(t.error);
      };
      req.onerror = () => reject(req.error);
    });
  }, project);
  const ad = await S(fp, async () => {
    const c = window.__collage;
    await c.refreshSiblings();
    const s05 = c.siblings.filter((w) => w.tool === '05');
    const b = s05[0] ? await c.addSibling(s05[0]) : null;
    const names = (await indexedDB.databases()).map((d) => d.name);
    return { n05: s05.length, titles: s05.map((w) => w.title), added: b?.source.tool, notes: b?.snapshot.notes.length, has03: names.includes('wild-composer-claude-03'), v05: (await indexedDB.databases()).find((d) => d.name === 'wild-composer-claude-05')?.version };
  });
  await fp.getByRole('tab', { name: '01・02 作品' }).click().catch(() => {});
  const tag = await fp.locator('.sib-row .tool-tag.tool-05').count();
  await fp.screenshot({ path: join(out, '22-p2-sibling-05.png') });
  await fresh.close();
  check('P2-7', 'P2', '03 / 05 adapter: a 05 database on the same site is read (read-only, version unchanged); only the valid WMF work appears, tagged 05, and comes into the library; an invalid and a foreign record are skipped; the missing 03 database is never created',
    ad.n05 === 1 && ad.titles[0] === '05 的作品' && ad.added === '05' && ad.notes > 0 && !ad.has03 && ad.v05 === 1 && tag === 1, JSON.stringify({ ...ad, tag }));
}

// standalone: node scripts/e2e-p2.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const { createServer } = await import('node:http');
  const { readFileSync, existsSync, mkdirSync, statSync } = await import('node:fs');
  const { extname, resolve, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { chromium } = await import('playwright');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const out = process.env.OUT ?? resolve(root, '../evaluation/04-music-collage/e2e');
  mkdirSync(out, { recursive: true });
  const dist = join(root, 'dist');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const base = '/wc/claude/04-music-collage/';
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const file = url.pathname.startsWith(base) && join(dist, url.pathname.slice(base.length) || 'index.html');
    if (!file || !file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(5206, r));
  const A04 = `http://localhost:5206${base}`;
  const results = [];
  const check = (id, c, name, ok, detail = '') => { results.push({ id, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} [${c}]  ${name}${detail ? '  — ' + detail : ''}`); };
  const S = (page, fn, arg) => page.evaluate(fn, arg);
  const ready04 = (page) => page.waitForFunction(() => window.__collage?.ready === true, null, { timeout: 15000 });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(A04);
    await ready04(page);
    await page.keyboard.press('Escape');
    await runP2({ browser, page, A04, out, check, S, ready04, sleep });
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length) console.log('page errors:', errors.slice(0, 3));
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${pass}/${results.length} passed (P2 only)`);
  process.exit(pass === results.length && !errors.length ? 0 : 1);
}
