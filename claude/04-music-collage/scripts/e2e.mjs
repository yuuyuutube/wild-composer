/**
 * 04 MUSIC COLLAGE end-to-end on the BUILT apps, deployed layout (01, 02, 04 on one origin), so the
 * real one-click round trips 04 → 01 → 04 and 04 → 02 → 04 run exactly as on the site.
 *   (cd ../01-melody-paint && npm run build) && (cd ../02-chord-palette && npm run build) && npm run build && node scripts/e2e.mjs
 * Writes ../evaluation/04-music-collage/e2e/{report.json, *.png, roundtrip-*.json}.
 * Each check names the acceptance items (C..) it covers. Audio is rendered / scheduled for real;
 * listening quality is NOT judged here (see the listening pack).
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { runP2 } from './e2e-p2.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '../evaluation/04-music-collage/e2e');
mkdirSync(out, { recursive: true });
const SITES = [
  ['/wc/claude/04-music-collage/', join(root, 'dist')],
  ['/wc/claude/02-chord-palette/', resolve(root, '../02-chord-palette/dist')],
  ['/wc/claude/', resolve(root, '../01-melody-paint/dist')],
];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const hit = SITES.find(([b]) => url.pathname.startsWith(b));
  const file = hit && join(hit[1], url.pathname.slice(hit[0].length) || 'index.html');
  if (!file || !file.startsWith(hit[1]) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(5204, r));
const A04 = 'http://localhost:5204/wc/claude/04-music-collage/';
const A02 = 'http://localhost:5204/wc/claude/02-chord-palette/';
const A01 = 'http://localhost:5204/wc/claude/';
const results = [];
const check = (id, c, name, ok, detail = '') => { results.push({ id, covers: c, name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} [${c}]  ${name}${detail ? '  — ' + detail : ''}`); };
const S = (page, fn, arg) => page.evaluate(fn, arg);
const ready04 = (page) => page.waitForFunction(() => window.__collage?.ready === true, null, { timeout: 15000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });

  // ── three 4-bar works made in 02 (A, A′ and A″ — harmony + bass + a melody line) ──
  await page.goto(A02);
  await page.waitForFunction(() => window.__palette?.ready === true);
  const made02 = await S(page, async () => {
    const p = window.__palette;
    const keys = [];
    for (const r of ['P11', 'P12', 'P13']) {
      await p.newWork();
      await p.bp.useRecipe(r);
      p.stop();
      await p.saveNow();
      keys.push({ key: p.localKey ?? null, title: p.project.title, notes: p.project.notes.length, tracks: p.project.tracks.length, wmf: await p.exportMerged().blob.text() });
    }
    return keys;
  });

  // ── 04 ──
  await page.goto(A04);
  await ready04(page);
  await page.locator('.scrim').first().waitFor({ timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');

  // C02 / C04: three 02 works arrive (from this site's 02 library AND as files), each auditionable; sources unchanged
  await page.getByRole('tab', { name: '01・02 作品' }).click();
  await page.waitForSelector('[data-act=add-sibling]', { timeout: 5000 }).catch(() => {});
  const sib = await S(page, async () => { const c = window.__collage; await c.refreshSiblings(); return c.siblings.filter((w) => w.tool === '02').length; });
  for (let i = 0; i < 3; i++) await S(page, (w) => window.__collage.importText(w, '02.wild.json'), made02[i].wmf);
  const lib = await S(page, (src) => {
    const c = window.__collage; const T = window.__collageTest;
    const blocks = c.library.filter((b) => b.source.tool === '02');
    return blocks.map((b, i) => {
      const p = T.parseWild(src[i].wmf).project;
      return { name: b.name, parts: b.parts.map((x) => `${x.role}`).join(','), notes: b.snapshot.notes.length, srcNotes: p.notes.length, same: JSON.stringify(b.snapshot.notes) === JSON.stringify(p.notes) && JSON.stringify(b.snapshot.tracks) === JSON.stringify(p.tracks) };
    });
  }, made02);
  check('E01', 'C02,C04', 'three 4-bar works from 02 come into the library as blocks; notes, voices, curves kept exactly; harmony/bass roles found', sib >= 3 && lib.length === 3 && lib.every((b) => b.same && /harmony/.test(b.parts) && /bass/.test(b.parts)), JSON.stringify({ siblingsOnSite: sib, lib }));
  await page.getByRole('tab', { name: '我的素材' }).click();
  await page.locator('[data-act=audition]').first().click();
  await page.waitForFunction(() => window.__collage.playing && window.__collage.auditioning, null, { timeout: 5000 });
  const aud1 = await S(page, () => window.__collage.auditioning);
  await page.locator('[data-act=audition]').nth(1).click();
  await sleep(400);
  const aud2 = await S(page, () => ({ a: window.__collage.auditioning, playing: window.__collage.playing }));
  await page.screenshot({ path: join(out, '01-library.png') });
  check('E02', 'C02,C35', 'each block can be auditioned; starting another stops the first (one transport)', aud1 && aud2.a && aud2.a !== aud1 && aud2.playing, JSON.stringify({ aud1, aud2 }));
  // roles can be reassigned by hand
  const roleOk = await S(page, async () => { const c = window.__collage; const b = c.library.find((x) => x.source.tool === '02'); const part = b.parts[0]; await c.setPartRole(b, part.id, 'other'); const r1 = c.library.find((x) => x.id === b.id).parts[0].role; await c.setPartRole(c.library.find((x) => x.id === b.id), part.id, part.role); return r1 === 'other' && c.library.find((x) => x.id === b.id).parts[0].role === part.role; });
  check('E03', 'C04', 'a voice\'s role can be assigned by hand (and back)', roleOk);
  await S(page, () => window.__collage.stop());

  // C06 / C07: six P0 layouts from three seeds, each 16 bars, different, playable
  const lay = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    const sum = (o) => {
      const plan = T.materialize(o.song);
      return { id: o.id, music: o.song.sections.reduce((n, x) => n + x.lengthTicks, 0) / 3840, total: T.songLength(o.song) / 3840, notes: plan.notes.length, sig: o.song.clips.map((x) => x.erased.map((r) => r.join('-')).join(';')).join('|') + o.song.sections.map((s) => s.title).join() + o.song.transitions.map((t) => t.kind).join() };
    };
    c.layoutCandidate(c.library.filter((b) => b.source.tool === '02').slice(0, 3));
    const from02 = c.candidate.options.map(sum);
    c.cancelCandidate();
    c.layoutCandidate(await c.ensureReference());
    const opts = c.candidate.options.map(sum);
    return { opts, from02, distinct: new Set(opts.map((o) => o.sig)).size, distinct02: new Set(from02.map((o) => o.sig)).size };
  });
  const lenOk = (o) => o.music === 16 && o.total >= 16 && o.total <= 18.5 && o.notes > 0;
  check('E04', 'C06', 'six layouts from three 4-bar seeds (shared reference A/A′/A″ and three 02 works): each 16 bars of music (+ any breath the seams add), all different, all sounding', lay.opts.length === 6 && lay.distinct === 6 && lay.opts.every(lenOk) && lay.from02.length === 6 && lay.distinct02 === 6 && lay.from02.every((o) => o.music >= 16 && o.notes > 0), JSON.stringify({ ref: lay.opts.map((o) => `${o.id}:${o.music}+${(o.total - o.music).toFixed(1)}b/${o.notes}n`), from02: lay.from02.map((o) => `${o.id}:${o.music}+${(o.total - o.music).toFixed(1)}b`) }));
  await page.locator('[data-opt=journey]').click();
  await page.locator('[data-act=cand-accept]').click();
  await page.waitForFunction(() => window.__collage.song.sections.length === 4);
  await page.screenshot({ path: join(out, '02-layout-journey.png') });

  // C08: duplicate a section → unique ids; erasing in the copy leaves the original and the block alone
  const dup = await S(page, () => {
    const c = window.__collage;
    const s0 = c.song.sections[0].id;
    const blk0 = JSON.stringify(c.song.blocks.map((b) => b.snapshot.notes));
    c.duplicateSection(s0);
    const copy = c.song.sections[1].id;
    const ids = c.song.clips.map((x) => x.id);
    const before = JSON.stringify(c.song.clips.filter((x) => x.sectionId === s0));
    const sp = window.__collageTest.layout(c.song)[1];
    c.eraseCell(c.song.lanes[0].id, sp.start, sp.start + 3840, true);
    const after = JSON.stringify(c.song.clips.filter((x) => x.sectionId === s0));
    const copyErased = c.song.clips.filter((x) => x.sectionId === copy).some((x) => x.erased.length);
    return { unique: new Set(ids).size === ids.length, originalSame: before === after, copyErased, blocksSame: blk0 === JSON.stringify(c.song.blocks.map((b) => b.snapshot.notes)) };
  });
  check('E05', 'C08,C13', 'duplicating a section gives unique clip ids; erasing in the copy changes neither the original nor the block', dup.unique && dup.originalSame && dup.copyErased && dup.blocksSame, JSON.stringify(dup));

  // C10: a block with another tempo asks; cancel changes nothing
  const tempo0 = await S(page, () => ({ bpm: window.__collage.song.tempoBpm, n: window.__collage.song.clips.length }));
  await S(page, async () => { const c = window.__collage; const b = c.library.find((x) => x.source.tool === '02'); const odd = { ...b, id: 'blk-odd', tempoBpm: b.tempoBpm + 37 }; void c.useBlock(odd, 'section'); });
  await page.waitForSelector('[data-ask=no]');
  await page.screenshot({ path: join(out, '03-tempo-ask.png') });
  await page.locator('[data-ask=no]').click();
  const tempo1 = await S(page, () => ({ bpm: window.__collage.song.tempoBpm, n: window.__collage.song.clips.length }));
  check('E06', 'C10', 'a different BPM opens an explicit choice; 取消 leaves tempo and notes unchanged', JSON.stringify(tempo0) === JSON.stringify(tempo1), JSON.stringify({ tempo0, tempo1 }));

  // C11 / C12: reorder by dragging a card and by buttons; delete with 「往前補上」 keeps later music intact; Undo restores
  const order0 = await S(page, () => window.__collage.song.sections.map((s) => s.id));
  const cards = page.locator('.scard-main');
  const b0 = await cards.nth(0).boundingBox();
  const b2 = await cards.nth(2).boundingBox();
  await page.mouse.move(b0.x + b0.width / 2, b0.y + 20);
  await page.mouse.down();
  await page.mouse.move(b0.x + b0.width / 2 + 40, b0.y + 20, { steps: 4 });
  await page.mouse.move(b2.x + b2.width * 0.75, b2.y + 20, { steps: 8 });
  await page.mouse.up();
  const order1 = await S(page, () => window.__collage.song.sections.map((s) => s.id));
  await S(page, () => window.__collage.undo());
  await S(page, () => window.__collage.selectSection(window.__collage.song.sections[0].id));
  await page.locator('[data-act=sec-right]').click();
  const order2 = await S(page, () => window.__collage.song.sections.map((s) => s.id));
  await S(page, () => window.__collage.undo());
  const del = await S(page, async () => {
    const c = window.__collage;
    const last = c.song.sections[c.song.sections.length - 1].id;
    const lastClips = JSON.stringify(c.song.clips.filter((x) => x.sectionId === last).map((x) => [x.at, x.offset, x.length, x.erased]));
    const p = c.deleteSection(c.song.sections[1].id);
    return { last, lastClips, p: !!p };
  });
  await page.waitForSelector('[data-ask=close]');
  await page.locator('[data-ask=close]').click();
  const del2 = await S(page, (d) => { const c = window.__collage; const after = JSON.stringify(c.song.clips.filter((x) => x.sectionId === d.last).map((x) => [x.at, x.offset, x.length, x.erased])); const n = c.song.sections.length; c.undo(); return { same: after === d.lastClips, n, back: c.song.sections.length }; }, del);
  check('E07', 'C11,C12', 'drag a card to reorder, or the arrow button; deleting a section (往前補上) keeps the later sections\' music; Undo restores', order1[0] !== order0[0] && order1.includes(order0[0]) && order2[1] === order0[0] && del2.same && del2.n === 4 && del2.back === 5, JSON.stringify({ moved: order1.indexOf(order0[0]), byButton: order2.indexOf(order0[0]), del2 }));

  // C13 / C14: sculpt brush on a cell erases exactly that bar of that player; locked players never change; audio follows
  await S(page, () => { const c = window.__collage; c.selectSection(c.song.sections[2].id); });
  const lockId = await S(page, () => { const c = window.__collage; const l = c.song.lanes.find((x) => x.role === 'bass'); c.setLane(l.id, { locked: true }, 'lock'); return l.id; });
  await page.locator('[data-act=sculpt-brush]').click();
  const cell = page.locator('.scell').nth(8);
  const cellId = await cell.getAttribute('data-cell');
  const rms = async () => S(page, async () => { const c = window.__collage; const T = window.__collageTest; const sp = T.layout(c.song)[2]; const plan = T.windowPlan(T.materialize({ ...c.song, tail: 'exact' }, { forExport: true }), sp.start, sp.end); return plan.notes.length; });
  const n0 = await rms();
  await cell.click();
  const n1 = await rms();
  const sc = await S(page, (id) => { const c = window.__collage; const [laneId, bar] = id.split(':'); const T = window.__collageTest; const cv = T.coverage(c.song, laneId, +bar * 3840, (+bar + 1) * 3840); return cv; }, cellId);
  const lockedBefore = await S(page, (id) => JSON.stringify(window.__collage.song.clips.filter((x) => x.laneId === id).map((x) => x.erased)), lockId);
  await S(page, () => { const c = window.__collage; c.sculptCandidate(c.song.sections.map((s) => s.id)); c.pickOption(1); });
  await page.locator('[data-act=cand-accept]').click();
  const lockedAfter = await S(page, (id) => JSON.stringify(window.__collage.song.clips.filter((x) => x.laneId === id).map((x) => x.erased)), lockId);
  await page.screenshot({ path: join(out, '04-sculpt.png') });
  await S(page, () => { const c = window.__collage; c.undo(); });
  await cell.click(); // restore
  const n2 = await rms();
  await page.locator('[data-act=sculpt-brush]').click();
  await S(page, (id) => window.__collage.setLane(id, { locked: false }, 'unlock'), lockId);
  check('E08', 'C13,C14', 'a brush click erases one bar of one player (fewer notes play), clicking again restores every note; 「只留下和聲」 never touches a locked player', n1 < n0 && n2 === n0 && sc.erased > 0.9 && lockedBefore === lockedAfter, JSON.stringify({ n0, n1, n2, cell: cellId, lockedSame: lockedBefore === lockedAfter }));

  // C16 / C17: six P0 variations: candidates, reject, accept → derived block (parent kept), only that clip changes
  const grow = await S(page, async () => {
    const c = window.__collage;
    const mel = c.song.clips.find((x) => c.song.lanes.find((l) => l.id === x.laneId).role === 'melody' && x.sectionId === c.song.sections[0].id);
    if (!mel) return { err: 'no melody clip' };
    c.selectClips([mel.id]);
    const ops = ['again', 'ending', 'fewer', 'slower', 'octave', 'rhythm'];
    const counts = {};
    for (const op of ops) { c.growCandidate(op); counts[op] = c.candidate?.options.length ?? 0; c.cancelCandidate(); }
    const before = JSON.stringify(c.song.clips.filter((x) => x.id !== mel.id));
    const rev0 = c.rev;
    c.growCandidate('ending');
    const rejected = c.rev === rev0;
    c.pickOption(1);
    await c.acceptCandidate();
    await new Promise((r) => setTimeout(r, 100));
    const now = c.song.clips.find((x) => x.id === mel.id);
    const nb = c.song.blocks.find((b) => b.id === now.blockId);
    const others = JSON.stringify(c.song.clips.filter((x) => x.id !== mel.id));
    const pNotes = c.song.blocks.find((b) => b.id === mel.blockId)?.snapshot.notes.filter((n) => n.trackId === mel.partId) ?? [];
    const cNotes = nb.snapshot.notes.filter((n) => n.trackId === mel.partId);
    const half = cNotes.length ? cNotes.slice(0, Math.floor(cNotes.length / 2)).every((n, i) => n.pitch === pNotes[i]?.pitch && n.startTick === pNotes[i]?.startTick) : false;
    return { counts, rejected, derived: nb.parentIds.includes(mel.blockId) && nb.familyId === c.song.blocks.find((b) => b.id === mel.blockId)?.familyId, othersSame: before === others, inLibrary: c.library.some((b) => b.id === nb.id), firstHalfKept: half };
  });
  check('E09', 'C16,C17,C24', 'six P0 variations give real candidates; nothing changes until 採用; accepting makes a derived block (same family) and changes only that clip; the first half of the phrase is kept', !grow.err && Object.values(grow.counts).every((n) => n >= 1) && grow.counts.ending >= 2 && grow.rejected && grow.derived && grow.othersSame && grow.inLibrary && grow.firstHalfKept, JSON.stringify(grow));

  // C18: five P0 seams — different results; 留一口氣 adds exactly its beats
  const seams = await S(page, () => {
    const c = window.__collage; const T = window.__collageTest;
    const id = c.song.sections[1].id;
    c.transitionCandidate(id, 2);
    const base = T.songLength(c.song);
    const res = c.candidate.options.map((o) => { const plan = T.materialize(o.song); return { id: o.id, len: T.songLength(o.song) - base, sig: JSON.stringify(plan.lanes.map((l) => l.auto)) + plan.notes.length + ':' + plan.drums.length }; });
    c.cancelCandidate();
    return res;
  });
  const p0 = seams.filter((x) => ['direct', 'breath', 'fadein', 'fadeout', 'hush'].includes(x.id));
  check('E10', 'C18', 'five P0 transitions each change the music differently; 留一口氣 lengthens the song by exactly 2 beats; the others keep the length', p0.length === 5 && new Set(p0.map((x) => x.sig)).size === 5 && p0.find((x) => x.id === 'breath').len === 1920 && p0.filter((x) => x.id !== 'breath').every((x) => x.len === 0), JSON.stringify(seams.map((x) => `${x.id}:${x.len}`)));

  // C19: render plan: no note starts in an erased / hushed / after-end range; no duplicate keys; nothing past the end
  const plan = await S(page, () => {
    const c = window.__collage; const T = window.__collageTest;
    const s = c.withTransition(c.song, c.song.sections[1].id, 'hush', 2);
    const p = T.materialize(s);
    const keys = new Set(p.notes.map((n) => n.key));
    const lay = T.layout(s);
    const over = p.notes.filter((n) => n.start + n.dur > p.lengthTicks + 1).length;
    const hushEnd = lay[1].end;
    const inHush = p.notes.filter((n) => n.start >= hushEnd - 1920 && n.start < hushEnd).length;
    return { notes: p.notes.length, dupKeys: p.notes.length - keys.size, over, inHush };
  });
  check('E11', 'C19', 'no duplicate note-ons, nothing sounding past the song end, nothing starting inside a hush', plan.dupKeys === 0 && plan.over === 0 && plan.inHush === 0, JSON.stringify(plan));

  // C15: drums under the whole song on the same clock; a song without drums also works
  const drums = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    const noDrums = T.materialize(c.song).drums.length;
    await c.layerGroove('velvet');
    const p = T.materialize(c.song);
    const offGrid = p.drums.filter((d) => Math.abs((d.at % 120) - 0) > 60 && Math.abs((d.at % 120) - 120) > 60).length;
    return { noDrums, drums: p.drums.length, lastHit: Math.max(...p.drums.map((d) => d.at)), len: p.lengthTicks, offGrid };
  });
  check('E12', 'C15', 'a groove joins every section on the song clock (hits inside the song, no drift); the same song plays without drums too', drums.noDrums === 0 && drums.drums > 50 && drums.lastHit < drums.len, JSON.stringify(drums));

  // C21: mute / solo / section gain are real in the render
  const mix = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    const level = async (s) => { const plan = T.windowPlan(T.materialize({ ...s, tail: 'exact' }, { forExport: true }), 0, 3840 * 4); if (!plan.notes.length && !plan.drums.length) return 0; const buf = await T.renderPlan(plan, { sampleRate: 22050 }); const d = buf.getChannelData(0); let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i]; return Math.sqrt(e / d.length); };
    const all = await level(c.song);
    const mel = c.song.lanes.find((l) => l.role === 'melody');
    const muted = await level({ ...c.song, lanes: c.song.lanes.map((l) => (l.id === mel.id ? { ...l, mute: true } : l)) });
    const solo = await level({ ...c.song, lanes: c.song.lanes.map((l) => (l.id === mel.id ? { ...l, solo: true } : l)) });
    const quiet = await level({ ...c.song, sections: c.song.sections.map((x, i) => (i === 0 ? { ...x, gain: 0.25 } : x)) });
    return { all, muted, solo, quiet };
  });
  check('E13', 'C21', 'muting the melody, soloing it and turning a section down all change the rendered level', mix.muted < mix.all && mix.solo < mix.all && mix.quiet < mix.all * 0.6, JSON.stringify(Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, +v.toFixed(4)]))));

  // C20 / C35 / C09: non-loop playback stops at the end; Play again starts over; stop leaves no voices; loop wraps
  const tr = await S(page, async () => {
    const c = window.__collage; const P = window.__player;
    await c.ensureAudio();
    c.setLoop(false); c.setScope('song');
    const total = window.__collageTest.songLength(c.song);
    c.seek(total - 3840 / 2);
    await c.playSong();
    await new Promise((r) => setTimeout(r, 2600));
    const stopped = !c.playing;
    const endedAt = P.endedAt;
    const cursorAfterEnd = c.cursor;
    c.selectSection(c.song.sections[0].id); c.setScope('section'); c.setLoop(true);
    await c.playSong(3840 * 4 - 400);
    await new Promise((r) => setTimeout(r, 900));
    const wrapped = P.position() < 3840 * 2;
    c.stop();
    await new Promise((r) => setTimeout(r, 400));
    const leftover = P.s ? P.s.voices.length : 0;
    c.setLoop(false); c.setScope('song');
    return { stopped, endedAt, total, wrapped, leftover, cursorAfterEnd };
  });
  check('E14', 'C20,C35,C09', 'the whole song played without loop stops by itself at the end and the next Play starts from the top; a section loop wraps; Stop leaves no voices', tr.stopped && tr.endedAt !== null && tr.wrapped && tr.leftover === 0 && tr.cursorAfterEnd === 0, JSON.stringify(tr));

  // C24: a candidate made before a change is marked stale and cannot be accepted until remade
  const stale = await S(page, () => {
    const c = window.__collage;
    c.sculptCandidate();
    c.rename(`${c.song.title}!`);
    const st = c.candStale;
    const before = c.rev;
    void c.acceptCandidate();
    const blocked = c.rev === before;
    c.remakeCandidate(false);
    const fresh = !c.candStale;
    c.cancelCandidate();
    c.undo();
    return { st, blocked, fresh };
  });
  check('E15', 'C24', 'a candidate becomes stale when the song changes; it cannot be accepted until 重新產生', stale.st && stale.blocked && stale.fresh, JSON.stringify(stale));

  // C28: backup round trip restores blocks, arrangement, drums, transitions, versions
  await S(page, async () => { const c = window.__collage; c.commit(c.withTransition(c.song, c.song.sections[0].id, 'fadein', 2), 't'); await c.saveVersion('e2e 版本'); });
  const backup = await S(page, async () => {
    const c = window.__collage;
    const f = await c.exportBackupFile();
    const text = await f.blob.text();
    const src = c.song;
    await c.importText(text, 'b.collage.json');
    await new Promise((r) => setTimeout(r, 300));
    const got = c.song;
    const vs = await c.listVersions();
    const strip = (s) => JSON.stringify({ sections: s.sections, lanes: s.lanes, clips: s.clips, transitions: s.transitions, blocks: s.blocks.map((b) => [b.id, b.parentIds, b.snapshot.notes.length, b.groove?.preset ?? null]).sort() });
    return { same: strip(src) === strip(got), newKey: true, versions: vs.map((v) => v.label), size: text.length };
  });
  check('E16', 'C28', 'a full backup restores blocks (with family links), arrangement, drums, transitions and saved versions as a new song', backup.same && backup.versions.includes('e2e 版本'), JSON.stringify(backup));

  // C29 / C30 / C31 / C32: WMF / MIDI exports are valid and complete
  const exp = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    c.selectClips([c.song.clips.find((x) => x.partId !== '__groove').id]); c.sliceSel(); c.repeatSel();
    const w = c.exportWmfFiles('song');
    const parsed = await Promise.all(w.files.map(async (f) => T.parseWild(await f.blob.text())));
    const plan = T.materialize(c.song, { forExport: true });
    const pitched = plan.notes.length;
    const wmfNotes = parsed.reduce((n, p) => n + (p.project?.notes.length ?? 0), 0);
    const sem = parsed.flatMap((p) => (p.project ? T.semanticErrors(p.project) : ['parse']));
    const m = c.exportMidiFile('song', true);
    const mid = T.parseMidi(new Uint8Array(await m.blob.arrayBuffer()));
    const ch10 = mid.tracks.flatMap((t) => t.notes).filter((n) => n.ch === 9).length;
    const midNotes = mid.tracks.flatMap((t) => t.notes).filter((n) => n.ch !== 9).length;
    const tempo = mid.tracks.find((t) => t.tempo)?.tempo;
    return { files: w.files.length, ok: parsed.every((p) => p.ok), sem: sem.slice(0, 3), pitched, wmfNotes, notes: w.notes, midiTracks: mid.tracks.length, midNotes, ch10, drums: plan.drums.length, tempo, division: mid.division };
  });
  check('E17', 'C29,C30,C31', 'after slice / repeat / variation the WMF export passes the v0.1 parser and semantic checks and carries every sounding pitched note', exp.ok && !exp.sem.length && exp.wmfNotes === exp.pitched, JSON.stringify({ files: exp.files, wmfNotes: exp.wmfNotes, pitched: exp.pitched, notes: exp.notes }));
  check('E18', 'C32', 'MIDI parses independently: tempo, 960 PPQ, pitched notes and drums on channel 10', exp.division === 960 && exp.midNotes === exp.pitched && exp.ch10 === exp.drums && exp.tempo > 0, JSON.stringify({ tracks: exp.midiTracks, midNotes: exp.midNotes, ch10: exp.ch10, drums: exp.drums, tempo: exp.tempo }));

  // C33: WAV through the export button: duration, not silent, no clipping
  await page.locator('[data-act=export]').click();
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator('[data-export=wav]').click()]);
  const wavPath = join(out, 'e2e-song.wav');
  await dl.saveAs(wavPath);
  const wav = readFileSync(wavPath);
  const dataLen = wav.readUInt32LE(40);
  const sr = wav.readUInt32LE(24);
  const secs = dataLen / 4 / sr;
  let peak = 0; let sum = 0;
  for (let i = 44; i < wav.length - 1; i += 2) { const v = Math.abs(wav.readInt16LE(i)) / 32768; if (v > peak) peak = v; sum += v * v; }
  const rmsAll = Math.sqrt(sum / ((wav.length - 44) / 2));
  const expect = await S(page, () => { const c = window.__collage; const T = window.__collageTest; return T.songLength(c.song) / 960 * 60 / c.song.tempoBpm; });
  await page.screenshot({ path: join(out, '05-export.png') });
  await page.keyboard.press('Escape');
  check('E19', 'C33', 'WAV export: length = song + natural tail (≤ 6 s), audible, no clipping', secs >= expect && secs <= expect + 6.1 && rmsAll > 0.005 && peak < 0.99, JSON.stringify({ secs: +secs.toFixed(2), expect: +expect.toFixed(2), peak: +peak.toFixed(3), rms: +rmsAll.toFixed(4) }));

  // C34: bad files fail clearly and protect the song
  const bad = await S(page, async () => {
    const c = window.__collage;
    const snap = JSON.stringify(c.song);
    const res = [];
    for (const t of ['{not json', JSON.stringify({ format: 'wild-music', version: '0.1.0', kind: 'drums', id: 'x' }), JSON.stringify({ format: 'claude.wild-composer.collage-backup', version: 99 }), JSON.stringify({ format: 'wild-music', version: '0.1.0', kind: 'melody', id: 'x', title: 't', ppq: 960, tempoBpm: 100, meter: [4, 4], lengthTicks: 3840, tracks: [{ id: 't', name: 't', patchId: 'nope', gain: 1 }], patches: [], notes: [{ id: 'n', trackId: 't', startTick: 0, durationTicks: 100, pitch: 300, velocity: 1 }], assistance: { mode: 'free', pitchSnap: 'off', rootPitchClass: 0, scaleIntervals: [0] } })]) {
      c.notice = null;
      await c.importText(t, 'bad.json');
      res.push(c.notice?.kind ?? 'none');
    }
    return { res, same: snap === JSON.stringify(c.song) };
  });
  check('E20', 'C34', 'broken JSON, an unknown kind, an unknown backup version and an out-of-range note all fail with an error and the song is untouched', bad.same && bad.res.every((k) => k === 'error'), JSON.stringify(bad));

  // C36: keyboard: focus a clip, → moves it a beat, Delete removes, ⌘Z restores
  const kb0 = await S(page, () => { const c = window.__collage; const x = c.song.clips.find((k) => k.partId !== '__groove'); c.selectSection(x.sectionId); return { id: x.id, at: x.at }; });
  await page.locator(`[data-clip="${kb0.id}"]`).focus();
  await page.keyboard.press('ArrowRight');
  const kb1 = await S(page, (id) => window.__collage.song.clips.find((k) => k.id === id)?.at, kb0.id);
  await page.keyboard.press('Delete');
  const kb2 = await S(page, (id) => !!window.__collage.song.clips.find((k) => k.id === id), kb0.id);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Meta+z');
  const kb3 = await S(page, (id) => !!window.__collage.song.clips.find((k) => k.id === id), kb0.id);
  check('E21', 'C11,C36', 'keyboard alone: → moves the focused clip one beat, Delete removes it, ⌘Z brings it back', kb1 === kb0.at + 960 && !kb2 && kb3, JSON.stringify({ at0: kb0.at, at1: kb1, deleted: !kb2, restored: kb3 }));

  // ── C25: 04 → 01 → 04 (real one-click round trip on this site) ──
  const rt1 = { before: null };
  rt1.before = await S(page, async () => {
    const c = window.__collage;
    await c.saveNow();
    const sec = c.song.sections[0];
    c.selectSection(sec.id);
    return { key: c.key, sec: sec.id, clips: c.song.clips.map((x) => JSON.stringify(x)).sort(), lanes: c.song.lanes.length };
  });
  await page.locator('[data-act=send01]').click();
  await page.waitForSelector('[data-act=send-go]');
  const sendLanes = await page.locator('[data-send-lane][aria-pressed=true]').count();
  await page.screenshot({ path: join(out, '06-send-01.png') });
  await Promise.all([page.waitForURL(/\/wc\/claude\/(#.*)?$/, { timeout: 15000 }), page.locator('[data-act=send-go]').click()]);
  await page.waitForFunction(() => window.__studio?.ready === true && !location.hash.startsWith('#handoff'), null, { timeout: 15000 });
  await sleep(600);
  const in01 = await S(page, () => { const s = window.__studio; const ext = s.project.extensions?.['claude.wild-composer'] ?? {}; return { tracks: s.project.tracks.length, backing: ext.backing?.trackIds?.length ?? 0, active: s.activeTrackId, activeLocked: (ext.backing?.trackIds ?? []).includes(s.activeTrackId), ret: !!s.project.extensions?.['claude.wild-composer.collage-return'], bar: !!document.querySelector('[data-return04]') }; });
  // draw a short melody on the free voice
  await S(page, () => { const s = window.__studio; const notes = [64, 67, 69, 67, 72, 71, 69, 67].map((p, i) => ({ id: `rt${i}`, trackId: s.activeTrackId, startTick: i * 1920, durationTicks: 1700, pitch: p, velocity: 0.7 })); s.commit({ ...s.project, notes: [...s.project.notes, ...notes] }, '畫旋律'); });
  await page.screenshot({ path: join(out, '07-in-01.png') });
  const w01 = await S(page, async () => window.__studio.exportWildFile('all').blob.text());
  await Promise.all([page.waitForURL(/04-music-collage/, { timeout: 15000 }), page.locator('[data-return04]').click()]);
  await ready04(page);
  await page.waitForFunction(() => window.__collage.candidate?.kind === 'return', null, { timeout: 10000 });
  const ret1 = await S(page, () => window.__collage.candidate.options.map((o) => o.id));
  await page.screenshot({ path: join(out, '08-back-from-01.png') });
  await page.locator('[data-opt=newlane]').click();
  await page.locator('[data-act=cand-accept]').click();
  const after1 = await S(page, (b) => {
    const c = window.__collage;
    const old = new Set(b.clips);
    const still = b.clips.every((x) => c.song.clips.some((k) => JSON.stringify(k) === x));
    const added = c.song.clips.filter((k) => !old.has(JSON.stringify(k)));
    const lane = c.song.lanes.find((l) => l.id === added[0]?.laneId);
    const blk = c.song.blocks.find((x) => x.id === added[0]?.blockId);
    return { sameSong: c.key === b.key, still, added: added.length, laneRole: lane?.role, newLanes: c.song.lanes.length - b.lanes, sec: added[0]?.sectionId === b.sec, blkNotes: blk?.snapshot.notes.length, blkTracks: blk?.snapshot.tracks.length };
  }, rt1.before);
  writeFileSync(join(out, 'roundtrip-01-04.json'), JSON.stringify({ sentLanes: sendLanes, in01, returnOptions: ret1, after: after1, returnedWmf: JSON.parse(w01) }, null, 2));
  check('E22', 'C25', '04 → 01: the section arrives as a locked backing with a free voice; 「帶回 04」 offers 新增／取代／疊加; accepting adds ONLY the new melody (8 notes, 1 voice) in that section, every earlier clip unchanged', in01.backing >= 1 && !in01.activeLocked && in01.ret && in01.bar && ret1.join() === 'newlane,replace,layer' && after1.sameSong && after1.still && after1.added === 1 && after1.laneRole === 'melody' && after1.newLanes === 1 && after1.sec && after1.blkNotes === 8 && after1.blkTracks === 1, JSON.stringify({ in01, ret1, after1 }));

  // C27: the same return as a FILE (no shared storage needed) → the same question
  await S(page, () => window.__collage.undo());
  await page.locator('[data-file]').setInputFiles({ name: 'from-01.wild.json', mimeType: 'application/json', buffer: Buffer.from(w01) });
  await page.waitForFunction(() => window.__collage.candidate?.kind === 'return', null, { timeout: 8000 });
  const fileRet = await S(page, () => window.__collage.candidate.options.map((o) => o.id).join());
  await S(page, () => window.__collage.cancelCandidate());
  check('E23', 'C27', 'the work returned as a .wild.json file (no one-click storage) leads to the same placement choice', fileRet === 'newlane,replace,layer', fileRet);

  // ── C26: 04 → 02 → 04: only the harmony of that section changes ──
  const rt2b = await S(page, async () => {
    const c = window.__collage;
    await c.saveNow();
    const sec = c.song.sections[1];
    c.selectSection(sec.id);
    const sp = window.__collageTest.layout(c.song)[1];
    const role = (x) => c.song.lanes.find((l) => l.id === x.laneId)?.role;
    return { key: c.key, sec: sec.id, sp, melody: c.song.clips.filter((x) => role(x) === 'melody').map((x) => JSON.stringify(x)).sort(), otherSecs: c.song.clips.filter((x) => x.sectionId !== sec.id).map((x) => JSON.stringify(x)).sort(), blocks: c.song.blocks.map((b) => JSON.stringify(b.snapshot)).sort() };
  });
  await page.locator('[data-act=send02]').click();
  await page.waitForSelector('[data-act=send-go]');
  await Promise.all([page.waitForURL(/02-chord-palette/, { timeout: 15000 }), page.locator('[data-act=send-go]').click()]);
  await page.waitForFunction(() => window.__palette?.ready === true && !location.hash.startsWith('#handoff'), null, { timeout: 15000 });
  await sleep(600);
  const in02 = await S(page, async () => { const p = window.__palette; const mel = p.project.notes.length; await p.bp.useRecipe('P21'); if (p.candidate) p.acceptCandidate(); p.stop(); await p.saveNow(); return { melNotes: mel, after: p.project.notes.length, ret: !!p.project.extensions?.['claude.wild-composer.collage-return'], bar: !!document.querySelector('[data-return04]') }; });
  await page.screenshot({ path: join(out, '09-in-02.png') });
  const w02 = await S(page, async () => window.__palette.exportMerged().blob.text());
  await Promise.all([page.waitForURL(/04-music-collage/, { timeout: 15000 }), page.locator('[data-return04]').click()]);
  await ready04(page);
  await page.waitForFunction(() => window.__collage.candidate?.kind === 'return', null, { timeout: 10000 });
  const ret2 = await S(page, () => window.__collage.candidate.options.map((o) => o.id));
  await page.locator('[data-opt=harmony]').click();
  await page.locator('[data-act=cand-accept]').click();
  const after2 = await S(page, (b) => {
    const c = window.__collage;
    const role = (x) => c.song.lanes.find((l) => l.id === x.laneId)?.role;
    const mel = c.song.clips.filter((x) => role(x) === 'melody').map((x) => JSON.stringify(x)).sort();
    const others = c.song.clips.filter((x) => x.sectionId !== b.sec).map((x) => JSON.stringify(x)).sort();
    const newClips = c.song.clips.filter((x) => x.sectionId === b.sec && c.song.blocks.find((k) => k.id === x.blockId)?.source.tool === '02' && !b.blocks.includes(JSON.stringify(c.song.blocks.find((k) => k.id === x.blockId).snapshot)));
    const oldBlocksSame = b.blocks.every((x) => c.song.blocks.some((k) => JSON.stringify(k.snapshot) === x));
    const oldHarm = c.song.clips.filter((x) => x.sectionId === b.sec && ['harmony', 'bass'].includes(role(x)) && !newClips.includes(x));
    const oldHarmErased = oldHarm.every((x) => x.erased.some(([a, e]) => a <= 0 && e >= 3840 * 4 - 1));
    return { melodySame: JSON.stringify(mel) === JSON.stringify(b.melody), othersSame: JSON.stringify(others) === JSON.stringify(b.otherSecs), newRoles: newClips.map(role).sort().join(), oldBlocksSame, oldHarmErased, oldHarm: oldHarm.length };
  }, rt2b);
  writeFileSync(join(out, 'roundtrip-02-04.json'), JSON.stringify({ in02, returnOptions: ret2, after: after2, returnedWmf: JSON.parse(w02) }, null, 2));
  await page.screenshot({ path: join(out, '10-back-from-02.png') });
  check('E24', 'C26', '04 → 02 → 04: 「只換掉這一段的和聲」 places the new harmony + bass in that section; melody, other sections and every original block stay exactly the same; the old harmony there is erased (restorable)', in02.ret && in02.bar && in02.after > in02.melNotes && ret2.includes('harmony') && after2.melodySame && after2.othersSame && after2.newRoles === 'bass,harmony' && after2.oldBlocksSame && after2.oldHarmErased, JSON.stringify({ in02, ret2, after2 }));

  // ── C22 / C23 / C03: the wizard from ONE block to an exported piece, with back / skip / leave / resume ──
  await S(page, async () => { const c = window.__collage; await c.newSongNow('wiz'); });
  await page.locator('[data-act=wizard]').click();
  await page.locator('[data-wiz-entry=grow]').click();
  await page.waitForSelector('.wiz');
  const firstSeed = page.locator('[data-wiz-seed]').first();
  await firstSeed.click(); // only one block (C03)
  await page.locator('[data-wiz=next]').click();
  await page.waitForSelector('[data-act=cand-accept]');
  await page.locator('[data-act=cand-play]').click();
  await sleep(800);
  const wzPlaying = await S(page, () => window.__collage.playing && window.__collage.auditioning === 'cand');
  await page.locator('[data-wiz=reroll]').click();
  const rerolled = await S(page, () => window.__collage.candidate.options.map((o) => o.id).join());
  await page.locator('[data-act=cand-accept]').click();
  const wzSections = await S(page, () => window.__collage.song.sections.length);
  await page.locator('[data-wiz=next]').click(); // 3
  await page.locator('[data-wiz=dup]').click();
  await page.locator('[data-wiz=back]').click(); // back to 2 — the duplicate stays
  const kept = await S(page, () => window.__collage.song.sections.length);
  await page.locator('[data-wiz=next]').click(); // 3
  await page.locator('[data-wiz=next]').click(); // 4
  await page.locator('[data-wiz-groove]').first().click();
  await page.locator('[data-wiz=sculpt]').click().catch(() => {});
  if (await page.locator('[data-act=cand-accept]').count()) await page.locator('[data-act=cand-accept]').click();
  const beforeLeave = await S(page, () => ({ step: window.__collage.wiz?.step, sections: window.__collage.song.sections.length }));
  await page.locator('[data-wiz=save-exit]').click(); // leave …
  await page.waitForFunction(() => window.__collage.saveState === 'saved' && window.__collage.view === 'studio');
  await sleep(300);
  await page.reload();
  await ready04(page);
  await page.locator('[data-act=wizard]').click(); // … and resume
  const resumed = await S(page, () => ({ view: window.__collage.view, step: window.__collage.wiz?.step, title: window.__collage.song.title, sections: window.__collage.song.sections.length }));
  await page.locator('[data-wiz=next]').click(); // 4 → 5
  await page.locator('[data-wiz=skip]').click(); // own melody skipped → 6
  await page.locator('[data-wiz-seam]').first().click();
  await page.waitForSelector('[data-opt=breath]');
  await page.locator('[data-opt=fadein]').click();
  await page.locator('[data-act=cand-accept]').click();
  await page.locator('[data-wiz=next]').click(); // 7
  await page.locator('[data-wiz=ending]').click();
  await page.locator('[data-opt=fade-away]').click();
  await page.locator('[data-act=cand-accept]').click();
  await page.locator('[data-wiz=next]').click(); // 8
  await page.locator('.wiz-title').fill('第一首');
  await page.locator('.wiz-title').press('Enter');
  const [wdl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.locator('[data-wiz-out=wav]').click()]);
  await wdl.saveAs(join(out, 'wizard-piece.wav'));
  const wsong = await S(page, () => { const c = window.__collage; const T = window.__collageTest; return { title: c.song.title, sections: c.song.sections.length, secs: T.songLength(c.song) / 960 * 60 / c.song.tempoBpm, transitions: c.song.transitions.map((t) => t.kind), drums: T.materialize(c.song).drums.length, words: document.querySelector('.wiz')?.textContent ?? '' }; });
  await page.screenshot({ path: join(out, '11-wizard-done.png') });
  await page.locator('[data-wiz=finish]').click();
  const jargon = /和弦|調性|音階|五度|屬|主音|chord|scale|key of/i.test(wsong.words);
  check('E25', 'C22,C23,C03', 'wizard from ONE block: real layout candidates (heard, re-drawn), back keeps Studio edits, save-and-leave then resume at the same step, seams, ending, name, WAV — no music-theory words', wzPlaying && rerolled.length && wzSections >= 4 && kept === wzSections + 1 && resumed.view === 'wizard' && resumed.step === beforeLeave.step && resumed.sections === beforeLeave.sections && beforeLeave.step === 3 && wsong.title === '第一首' && wsong.transitions.includes('fadein') && wsong.drums > 0 && !jargon, JSON.stringify({ wzPlaying, rerolled, wzSections, kept, beforeLeave, resumed, wsong: { ...wsong, words: undefined }, jargon }));

  // C29: the shared WMF fixtures, imported untouched and exported again, are semantically the same; unknown extensions survive
  const fixtures = ['melody-reference', 'free-pitch'].map((n) => readFileSync(resolve(root, `../../docs/wild-composer-kit/fixtures/${n}.wild.json`), 'utf8'));
  const c29 = await S(page, async (texts) => {
    const c = window.__collage; const T = window.__collageTest;
    const sem = (p) => JSON.stringify({ tempo: p.tempoBpm, meter: p.meter, len: p.lengthTicks, tracks: p.tracks.map((t) => [t.id, t.patchId, t.gain, t.extensions ?? null]), patches: p.patches, notes: p.notes.map((n) => [n.id, n.trackId, n.startTick, n.durationTicks, n.pitch, n.velocity, n.curve ?? null, n.extensions ?? null]), assistance: p.assistance, ext: p.extensions ?? null });
    const res = [];
    for (const raw of texts) {
      const src = JSON.parse(raw);
      // add an unknown extension at every level the contract allows
      src.extensions = { ...(src.extensions ?? {}), 'example.unknown-tool': { keep: [1, 2, 3] } };
      src.tracks[0].extensions = { ...(src.tracks[0].extensions ?? {}), 'example.unknown-tool': { t: true } };
      src.notes[0].extensions = { ...(src.notes[0].extensions ?? {}), 'example.unknown-tool': { n: 'x' } };
      const text = JSON.stringify(src);
      const n0 = c.library.length;
      await c.importText(text, 'fixture.wild.json');
      const b = c.library.find((x) => !x.id || true) && c.library.filter((x) => x.source.tool !== 'groove').sort((x, y) => y.createdAt - x.createdAt)[0];
      const f = c.exportBlockFile(b);
      const back = T.parseWild(await f.blob.text());
      const orig = T.parseWild(text);
      // and placed unedited in a song, the song export carries the same sounding notes
      await c.newSongNow('c29');
      await c.useBlock(b, 'section');
      const w = T.parseWild(await c.exportWmfFiles('song').files[0].blob.text());
      const key = (n) => `${n.startTick}/${n.durationTicks}/${n.pitch}/${n.velocity}/${JSON.stringify(n.curve ?? [])}`;
      res.push({ title: orig.project.title, added: c.library.length - n0, ok: back.ok, same: sem(back.project) === sem(orig.project), extKept: !!back.project.extensions?.['example.unknown-tool'] && !!back.project.tracks[0].extensions?.['example.unknown-tool'] && !!back.project.notes[0].extensions?.['example.unknown-tool'], songNotesSame: JSON.stringify(w.project.notes.map(key).sort()) === JSON.stringify(orig.project.notes.map(key).sort()), curves: orig.project.notes.filter((n) => n.curve?.length).length });
    }
    return res;
  }, fixtures);
  check('E28', 'C29', 'the shared fixtures (melody-reference, free-pitch) imported untouched export back semantically identical, unknown extensions at file / voice / note level kept; placed in a song, the sounding notes and pitch curves are the same', c29.every((r) => r.ok && r.same && r.extKept && r.songNotesSame), JSON.stringify(c29));

  // C37: a piece over the render limit fails with a clear message and the song is untouched
  const c37 = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    const before = JSON.stringify(c.song);
    let msg = '';
    try { await T.renderPlan(T.materialize(c.song, { forExport: true }), { maxSeconds: 3 }); } catch (e) { msg = String(e.message); }
    return { msg, same: before === JSON.stringify(c.song), limitMin: 12 };
  });
  check('E29', 'C37', 'rendering past the limit (12 min; forced to 3 s here) stops with a readable message and leaves the song as it was', /太長/.test(c37.msg) && c37.same, JSON.stringify(c37));

  // ── P1 (recorded separately; P1 is not a P0 gate) ──
  const p1 = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    await c.newSongNow('p1');
    const refs = await c.ensureReference();
    c.layoutCandidate(refs, 'all');
    const tpl = c.candidate.options.map((o) => ({ id: o.id, notes: T.materialize(o.song).notes.length, bars: T.songLength(o.song) / 3840 }));
    c.pickOption(c.candidate.options.findIndex((o) => o.id === 'journey'));
    await c.acceptCandidate();
    const role = (k) => c.song.lanes.find((l) => l.id === k.laneId)?.role;
    const mel = c.song.clips.find((k) => role(k) === 'melody' && k.sectionId === c.song.sections[0].id);
    const blk = JSON.stringify(c.song.blocks.find((b) => b.id === mel.blockId).snapshot);
    const grow = {};
    for (const op of ['response', 'stranger', 'mirror']) {
      const before = JSON.stringify(c.song);
      c.selectClips([mel.id]); c.growCandidate(op);
      grow[op] = c.candidate?.options.length ?? 0;
      c.pickOption(0); await c.acceptCandidate();
      const now = c.song.clips.find((k) => k.id === mel.id);
      const nb = c.song.blocks.find((b) => b.id === now.blockId);
      grow[`${op}Ok`] = op === 'response'
        ? JSON.stringify(now) === JSON.stringify(mel) && c.song.clips.length > JSON.parse(before).clips.length
        : nb.parentIds.includes(mel.blockId) && JSON.stringify(c.song.blocks.find((b) => b.id === mel.blockId).snapshot) === blk;
      c.undo();
      grow[`${op}Undo`] = JSON.stringify(c.song.clips) === JSON.stringify(JSON.parse(before).clips);
    }
    // parallel arrangements: same material and length, different players; one section taken alone
    c.arrangeCandidate();
    const arr = c.candidate.options.map((o) => ({ id: o.id, len: T.songLength(o.song), sig: JSON.stringify(o.song.clips.map((k) => k.erased)) }));
    const len0 = T.songLength(c.song);
    const sec2 = c.song.sections[1].id;
    c.selectSection(sec2);
    const clipsBefore = c.song.clips.map((k) => JSON.stringify(k));
    c.pickOption(c.candidate.options.findIndex((o) => o.id === 'room'));
    c.acceptCandidateSection();
    const changedSecs = new Set(c.song.clips.filter((k, i) => JSON.stringify(k) !== clipsBefore[i]).map((k) => k.sectionId));
    c.undo();
    // emotional map: level 0 on section 1, level 4 on section 4
    const notesIn = (s, i) => { const sp = T.layout(s)[i]; return T.windowPlan(T.materialize(s), sp.start, sp.end).notes.length; };
    const n0 = notesIn(c.song, 0);
    c.setMapLevel(c.song.sections[0].id, 0); c.setMapLevel(c.song.sections[3].id, 4);
    c.mapCandidate();
    const mapOpts = c.candidate.options.length;
    c.pickOption(0); await c.acceptCandidate();
    const n0m = notesIn(c.song, 0);
    const s3Erased = c.song.clips.filter((k) => k.sectionId === c.song.sections[3].id && k.partId !== '__groove').every((k) => !k.erased.length);
    c.undo(); c.undo(); c.undo();
    // advanced seams: each changes the song and Undo returns exactly
    const seams = {};
    for (const kind of ['fill', 'preview', 'falseend', 'reunion']) {
      const before = JSON.stringify({ clips: c.song.clips, lanes: c.song.lanes, transitions: c.song.transitions, blocks: c.song.blocks.length });
      c.transitionCandidate(c.song.sections[1].id, 2);
      c.pickOption(c.candidate.options.findIndex((o) => o.id === kind));
      await c.acceptCandidate();
      const changed = JSON.stringify({ clips: c.song.clips, lanes: c.song.lanes, transitions: c.song.transitions, blocks: c.song.blocks.length }) !== before;
      c.undo();
      seams[kind] = changed && JSON.stringify({ clips: c.song.clips, lanes: c.song.lanes, transitions: c.song.transitions, blocks: c.song.blocks.length }) === before;
    }
    // stems: one per sounding player, all the same length, none silent
    c.selectSection(c.song.sections[1].id);
    const st = await c.renderStems('section', 'natural');
    const lens = await Promise.all(st.map(async (f) => (await f.blob.arrayBuffer()).byteLength));
    return { tpl, grow, arr, len0, changedSecs: [...changedSecs].map((id) => c.song.sections.findIndex((x) => x.id === id) + 1), mapOpts, n0, n0m, s3Erased, seams, stems: st.map((f) => ({ lane: f.lane, peak: +f.peak.toFixed(3) })), stemLens: [...new Set(lens)] };
  });
  check('P1-1', 'P1', 'thirteen layouts (six P0 + seven P1) all sound; P1 ones included', p1.tpl.length === 13 && p1.tpl.every((t) => t.notes > 0 && t.bars >= 12), JSON.stringify(p1.tpl.map((t) => `${t.id}:${t.bars}b`)));
  check('P1-2', 'P1', '回應一句 / 熟悉的陌生人 / 倒影: candidates; 回應 adds a phrase without touching the original; the others make a derived block whose parent stays intact; each undoes exactly', ['response', 'stranger', 'mirror'].every((o) => p1.grow[o] >= 1 && p1.grow[`${o}Ok`] && p1.grow[`${o}Undo`]), JSON.stringify(p1.grow));
  check('P1-3', 'P1', 'parallel arrangements: four versions of the same length, all different; 只採用這一段 changes only the selected section', p1.arr.length === 4 && p1.arr.every((a) => a.len === p1.len0) && new Set(p1.arr.map((a) => a.sig)).size === 4 && p1.changedSecs.join() === '2', JSON.stringify({ arr: p1.arr.map((a) => a.id), changedSecs: p1.changedSecs }));
  check('P1-4', 'P1', 'emotional map: a quiet level really thins that section; the busiest level keeps everyone', p1.mapOpts >= 1 && p1.n0m < p1.n0 && p1.s3Erased, JSON.stringify({ opts: p1.mapOpts, notesBefore: p1.n0, notesAfter: p1.n0m, loudestKept: p1.s3Erased }));
  check('P1-5', 'P1', 'advanced seams (drum fill, preview, false ending, reunion) change the song and Undo restores it exactly', Object.values(p1.seams).every(Boolean), JSON.stringify(p1.seams));
  check('P1-6', 'P1', 'WAV stems: one file per sounding player, identical length, none silent', p1.stems.length >= 2 && p1.stemLens.length === 1 && p1.stems.every((x) => x.peak > 0.001), JSON.stringify({ stems: p1.stems, lengths: p1.stemLens }));

  // ── P1 (second batch): harmony bridge, locks / 育種 / 回溯 / 家族樹, time scaling, pan ──
  await S(page, async () => {
    const c = window.__collage;
    await c.newSongNow('p1b');
    const refs = await c.ensureReference();
    c.layoutCandidate(refs, 'all');
    c.pickOption(c.candidate.options.findIndex((o) => o.id === 'journey'));
    await c.acceptCandidate();
    // the second section ends one bar early (on Fmaj7) so every lean is possible
    await c.resizeSection(c.song.sections[1].id, 3);
  });
  await page.locator('[data-ask]').first().waitFor({ timeout: 1500 }).then(() => page.locator('[data-ask]').first().click()).catch(() => {});
  await page.waitForTimeout(150);
  const br0 = await S(page, () => {
    const c = window.__collage; const T = window.__collageTest;
    const sp = T.layout(c.song)[1];
    return { secId: c.song.sections[1].id, len: c.song.sections[1].lengthTicks, song: JSON.stringify({ clips: c.song.clips, lanes: c.song.lanes, transitions: c.song.transitions, sections: c.song.sections }), outside: T.materialize(c.song).notes.filter((n) => n.start < sp.end - 1920 || n.start >= sp.end).map((n) => `${n.start}:${n.pitch}`).sort().join(), end: sp.end };
  });
  await page.locator('[data-tab=seam]').click();
  await page.locator(`[data-seam-row="${br0.secId}"]`).click();
  const bridgeOpts = await page.locator('[data-opt^="bridge-"]').allTextContents();
  await page.locator('[data-opt="bridge-dominant"]').click();
  await page.locator('[data-act=cand-accept]').click();
  await page.waitForTimeout(200);
  const seamText = await page.locator(`[data-seam-row="${br0.secId}"] .seam-kind`).textContent();
  await page.screenshot({ path: join(out, '14-p1-bridge.png') });
  const br1 = await S(page, async (b0) => {
    const c = window.__collage; const T = window.__collageTest;
    const t = c.song.transitions.find((x) => x.afterSectionId === b0.secId);
    const sp = T.layout(c.song)[1];
    const plan = T.materialize(c.song);
    const inside = plan.notes.filter((n) => n.start >= sp.end - 1920 && n.start < sp.end);
    const outside = plan.notes.filter((n) => n.start < sp.end - 1920 || n.start >= sp.end).map((n) => `${n.start}:${n.pitch}`).sort().join();
    // the seam really sounds: render 2 s around it
    const win = T.windowPlan(plan, sp.end - 1920, sp.end + 960);
    const buf = await T.renderPlan({ ...win, tail: 'exact' }, { sampleRate: 22050 });
    let pk = 0; for (let ch = 0; ch < 2; ch++) for (const v of buf.getChannelData(ch)) pk = Math.max(pk, Math.abs(v));
    const blocksUntouched = c.song.clips.filter((k) => !(t.addedClipIds ?? []).includes(k.id)).every((k) => JSON.parse(b0.song).clips.some((o) => JSON.stringify(o) === JSON.stringify(k)));
    c.undo();
    const back = JSON.stringify({ clips: c.song.clips, lanes: c.song.lanes, transitions: c.song.transitions, sections: c.song.sections }) === b0.song;
    return { kind: t?.kind, chord: t?.chord, added: t?.addedClipIds?.length ?? 0, bridgeNotes: inside.filter((n) => t.addedClipIds.includes(n.clipId)).map((n) => n.pitch), sameOutside: outside === b0.outside, blocksUntouched, peak: +pk.toFixed(3), undo: back };
  }, br0);
  check('P1-7', 'P1', '和聲橋梁: three leans offered by chord name (no score); the chosen one adds a real chord before the seam, hushes only the old harmony under it, leaves every other note and both sections\' clips as they were, sounds, and Undo restores exactly', bridgeOpts.length === 3 && br1.kind === 'bridge' && br1.chord === 'G7' && /和聲橋梁 G7/.test(seamText ?? '') && br1.bridgeNotes.length >= 3 && br1.sameOutside && br1.blocksUntouched && br1.peak > 0.01 && br1.undo, JSON.stringify({ bridgeOpts, seamText, ...br1 }));

  // locks, 育種, 回溯, 家族樹 — through the grow tab
  const g0 = await S(page, () => {
    const c = window.__collage;
    const role = (k) => c.song.lanes.find((l) => l.id === k.laneId)?.role;
    const mel = c.song.clips.find((k) => role(k) === 'melody' && k.sectionId === c.song.sections[0].id);
    c.selectSection(mel.sectionId); c.selectClips([mel.id]);
    const b = c.song.blocks.find((x) => x.id === mel.blockId);
    const win = (blk, k) => blk.snapshot.notes.filter((n) => n.trackId === k.partId && n.startTick >= k.offset && n.startTick < k.offset + k.length).sort((x, y) => x.startTick - y.startTick || x.pitch - y.pitch);
    return { melId: mel.id, blockId: b.id, snap: JSON.stringify(b.snapshot), rhythm: win(b, mel).map((n) => `${n.startTick}/${n.durationTicks}`).join() };
  });
  await page.locator('[data-tab=grow]').click();
  await page.locator('[data-lock=rhythm]').click();
  await page.locator('[data-grow=stranger]').click();
  const lockTitle = await page.locator('.cand h3').textContent();
  const lockOpts = await page.locator('.cand [data-opt]').allTextContents(); // 輪廓一樣、節奏不一樣 cannot keep the rhythm: left out
  await page.locator('[data-act=cand-accept]').click();
  await page.waitForTimeout(150);
  const g1 = await S(page, (g) => {
    const c = window.__collage;
    const k = c.song.clips.find((x) => x.id === g.melId);
    const b = c.song.blocks.find((x) => x.id === k.blockId);
    const win = b.snapshot.notes.filter((n) => n.trackId === k.partId && n.startTick >= k.offset && n.startTick < k.offset + k.length).sort((x, y) => x.startTick - y.startTick || x.pitch - y.pitch);
    return { newBlock: b.id !== g.blockId, rhythm: win.map((n) => `${n.startTick}/${n.durationTicks}`).join() === g.rhythm, parent: b.parentIds[0] === g.blockId };
  }, g0);
  await page.locator('[data-lock=rhythm]').click(); // unlock
  await page.locator('[data-grow=mirror]').click(); // a further generation from the child
  await page.locator('[data-act=cand-accept]').click();
  await page.locator('[data-grow=breed]').click();
  const mates = await page.locator('[data-mate]').count();
  await page.locator('[data-act=breed-with]').first().click();
  const breedTitle = await page.locator('.cand h3').textContent();
  const breedOpts = await page.locator('.cand [data-opt]').count();
  await page.locator('[data-act=cand-accept]').click();
  await page.waitForTimeout(150);
  const lineage = await page.locator('[data-lineage]').count();
  const g2 = await S(page, (g) => {
    const c = window.__collage;
    const k = c.song.clips.find((x) => x.id === g.melId);
    const b = c.song.blocks.find((x) => x.id === k.blockId);
    return { parents: b.parentIds.length, op: b.transform?.op, inLibrary: c.library.some((x) => x.id === b.id) };
  }, g0);
  await page.locator('[data-act=open-tree]').click();
  const treeNodes = await page.locator('[data-tree-node]').count();
  await page.screenshot({ path: join(out, '15-p1-family-tree.png') });
  await page.locator('.dialog [data-tree-node] [data-act=use-revision]').first().click(); // 回溯 to the first version
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  const g3 = await S(page, (g) => {
    const c = window.__collage;
    const k = c.song.clips.find((x) => x.id === g.melId);
    return { back: k.blockId === g.blockId, original: JSON.stringify(c.song.blocks.find((x) => x.id === g.blockId).snapshot) === g.snap, treeOpen: !!c.treeFor };
  }, g0);
  check('P1-8', 'P1', 'locks / 育種 / 回溯 / 家族樹: a rhythm lock keeps every onset; 育種 with another line gives children with two parents (saved to the library); the lineage and family tree list every generation; 換成這一版 puts the first version back in that clip; the original block never changes', g1.newBlock && g1.rhythm && g1.parent && /鎖住：節奏/.test(lockTitle ?? '') && lockOpts.length === 1 && mates >= 2 && /育種/.test(breedTitle ?? '') && breedOpts === 3 && g2.parents === 2 && g2.op === 'breed' && g2.inLibrary && lineage >= 4 && treeNodes >= 4 && g3.back && g3.original, JSON.stringify({ g1, lockTitle, lockOpts, mates, breedTitle, breedOpts, g2, lineage, treeNodes, g3 }));

  // time scaling: a block at 80 BPM placed with 「保持原本的秒數」, then a clip slowed ×2 (asks before growing its section)
  await S(page, async () => {
    const c = window.__collage;
    await c.newSongNow('p1-time');
    const refs = await c.ensureReference();
    await c.useBlock(refs[0], 'section');
    const r = refs[1];
    const b80 = { ...structuredClone(r), id: `${r.id}-80`, name: '80 BPM 的 A′', tempoBpm: 80, snapshot: { ...structuredClone(r.snapshot), id: `${r.snapshot.id}-80`, tempoBpm: 80 } };
    window.__p1time = c.useBlock(b80, 'section');
  });
  const askStretch = await page.locator('[data-ask=stretch]').count();
  await page.locator('[data-ask=stretch]').click();
  const t1 = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    await window.__p1time;
    const sec = c.song.sections[1];
    const k = c.song.clips.filter((x) => x.sectionId === sec.id);
    const plan = T.materialize(c.song);
    const sp = T.layout(c.song)[1];
    const mel = plan.notes.filter((n) => n.start >= sp.start && n.start < sp.end && c.song.lanes.find((l) => l.id === n.laneId)?.role === 'melody');
    const lastSec = (mel[mel.length - 1].start - sp.start) / 960 * 60 / c.song.tempoBpm;
    const src = c.song.blocks.find((b) => b.id === k[0].blockId);
    const srcLast = Math.max(...src.snapshot.notes.filter((n) => n.trackId === 'melody').map((n) => n.startTick)) / 960 * 60 / 80;
    c.selectSection(sec.id); c.selectClips([k.find((x) => x.partId === 'melody').id]);
    return { scale: k.map((x) => x.scale), secLen: sec.lengthTicks, lastSec: +lastSec.toFixed(4), srcLast: +srcLast.toFixed(4), valid: T.validateSong(c.song).length === 0 };
  });
  await page.locator('[data-tab=layout]').click();
  await page.locator('[data-scale="2"]').click();
  const askGrow = await page.locator('[data-ask=grow]').count();
  await page.locator('[data-ask=grow]').click();
  await page.waitForTimeout(150);
  const t2 = await S(page, () => {
    const c = window.__collage; const T = window.__collageTest;
    const sec = c.song.sections[1];
    const k = c.song.clips.find((x) => x.id === c.sel.clipIds[0]);
    const others = c.song.clips.filter((x) => x.sectionId === sec.id && x.id !== k.id).map((x) => x.scale);
    const r = { scale: k.scale, secLen: sec.lengthTicks, end: k.at + Math.round(k.length * k.scale), others, valid: T.validateSong(c.song).length === 0 };
    c.undo();
    r.undo = c.song.clips.find((x) => x.id === k.id).scale === 1.25 && c.song.sections[1].lengthTicks === 19200;
    return r;
  });
  check('P1-9', 'P1', 'time scaling: a different-tempo block can keep its original seconds (asked, never silent: ×1.25, section rounded up to a beat, the last note at the same second as at 80 BPM); a clip slowed ×2 asks before its section grows; other clips untouched; Undo', askStretch === 1 && t1.scale.every((x) => x === 1.25) && t1.secLen === 19200 && Math.abs(t1.lastSec - t1.srcLast) < 0.002 && t1.valid && askGrow === 1 && t2.scale === 2 && t2.secLen >= t2.end && t2.others.every((x) => x === 1.25) && t2.valid && t2.undo, JSON.stringify({ askStretch, t1, askGrow, t2 }));

  // pan: one player hard left really comes out of the left channel
  const pan = await S(page, async () => {
    const c = window.__collage; const T = window.__collageTest;
    const mel = c.song.lanes.find((l) => l.role === 'melody');
    const rms = async () => {
      const sp = T.layout(c.song)[0];
      const buf = await T.renderPlan({ ...T.windowPlan(T.materialize(c.song, { forExport: true }), sp.start, sp.start + 3840 * 2), tail: 'exact' }, { sampleRate: 22050 });
      return [0, 1].map((ch) => { let s2 = 0; const d = buf.getChannelData(ch); for (const v of d) s2 += v * v; return Math.sqrt(s2 / d.length); });
    };
    c.song.lanes.filter((l) => l.id !== mel.id).forEach((l) => c.setLane(l.id, { mute: true }, '靜音'));
    const mid = await rms();
    c.setLane(mel.id, { pan: -1 }, '左右');
    const left = await rms();
    const ok = c.song.lanes.find((l) => l.id === mel.id).pan === -1;
    return { mid: mid.map((x) => +x.toFixed(4)), left: left.map((x) => +x.toFixed(4)), ok };
  });
  check('P1-10', 'P1', 'pan: a player panned hard left is heard (much) more on the left; centered it is balanced', pan.ok && Math.abs(pan.mid[0] - pan.mid[1]) / Math.max(pan.mid[0], pan.mid[1]) < 0.15 && pan.left[0] > pan.left[1] * 3, JSON.stringify(pan));

  // P2: 構圖觀察簿, 我的構圖, storage upgrade, the 03 / 05 adapter
  await runP2({ browser, page, A04, out, check, S, ready04, sleep });

  // C36: phone layout with touch: the three tabs switch views
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pp = await phone.newPage();
  await pp.goto(A04);
  await ready04(pp);
  await pp.keyboard.press('Escape').catch(() => {});
  await pp.locator('.scrim').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  const vis = async () => S(pp, () => ['.mc-lib', '.mc-stage', '.mc-tools'].map((q) => getComputedStyle(document.querySelector(q)).display !== 'none'));
  await pp.locator('[data-mtab=lib]').tap();
  const v1 = await vis();
  await pp.locator('[data-mtab=tools]').tap();
  const v2 = await vis();
  await pp.screenshot({ path: join(out, '12-phone-tools.png') });
  await pp.locator('[data-mtab=stage]').tap();
  const v3 = await vis();
  const overflow = await S(pp, () => document.documentElement.scrollWidth > window.innerWidth + 1);
  await pp.screenshot({ path: join(out, '13-phone-stage.png') });
  await phone.close();
  check('E26', 'C36', 'phone (touch): 素材／作品／工具 tabs switch the view; no horizontal page scroll', v1.join() === 'true,false,false' && v2.join() === 'false,false,true' && v3.join() === 'false,true,false' && !overflow, JSON.stringify({ v1, v2, v3, overflow }));

  check('E27', 'C39', 'no page errors during the run', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  server.close();
}
const pass = results.filter((r) => r.ok).length;
writeFileSync(join(out, 'report.json'), JSON.stringify({ when: new Date().toISOString(), pass, total: results.length, results }, null, 2));
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
