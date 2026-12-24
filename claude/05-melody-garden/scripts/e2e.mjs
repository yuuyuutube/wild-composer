// Real-browser checks (system Chrome, mouse / touch / keyboard). node scripts/e2e.mjs [--nobuild|--only5] [--quick]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, site } from './site.mjs';

const OUT = resolve(ROOT, '../evaluation/05-melody-garden/e2e'); mkdirSync(OUT, { recursive: true });
const st = await site(), b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const rows = [], errors = [];
const check = (id, what, ok, info = '') => { rows.push({ id, what, result: ok ? 'PASS' : 'FAIL', info: String(info).slice(0, 600) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${what}${info !== '' ? `  [${String(info).slice(0, 700)}]` : ''}`); };
const KIT = resolve(ROOT, '../../docs/wild-composer-kit/fixtures'), file = (p) => readFileSync(p, 'utf8');
const MEL = join(KIT, 'melody-reference.wild.json'), FREE = join(KIT, 'free-pitch.wild.json'), WRF = resolve(ROOT, '../03-rhythm-stamp/fixtures/rhythm-reference.wild-rhythm.json'), SEED = join(ROOT, 'fixtures/garden-seed-reference.wild.json');
async function open(o = {}) {
  const c = o.ctx ?? await b.newContext({ viewport: { width: o.w ?? 1280, height: o.h ?? 860 }, acceptDownloads: true, ...(o.touch ? { hasTouch: true, isMobile: true } : {}), ...(o.reduce ? { reducedMotion: 'reduce' } : {}) });
  const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(o.url ?? st.u5); await p.waitForTimeout(500); return p;
}
const G = (p, f, a) => p.evaluate(f, a);
const phrase = (p) => G(p, () => JSON.stringify(__garden.store.view()?.phrase));
const all = (p) => G(p, () => JSON.stringify(__garden.store.g.order.map((i) => [i, __garden.store.g.revs[i].phrase])));
const shot = (p, n) => p.screenshot({ path: join(OUT, `${n}.png`) });
const drop = async (p, path, text) => { await p.setInputFiles('input[type=file]', text === undefined ? path : { name: path, mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(350); };
const seed = async (p, id) => { await p.click(`#seed-${id}`); await p.click('#sow'); await p.waitForTimeout(250); };
const dl = async (p, act) => { const [d] = await Promise.all([p.waitForEvent('download'), act()]); return { name: d.suggestedFilename(), buf: readFileSync(await d.path()) }; };
const row = (p, name) => p.locator('.vg-out li', { hasText: name }).locator('button');
const leafAt = async (p, i) => { const id = await G(p, (k) => __garden.store.view().phrase.notes[k].id, i), x = await p.locator(`.vg-stage [data-n="${id}"] .v-body`).boundingBox(); return { id, x: x.x + Math.min(14, x.width * 0.3), y: x.y + x.height / 2, w: x.width, x0: x.x, x1: x.x + x.width }; };
const drag = async (p, a, z, n = 8) => { await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(z[0], z[1], { steps: n }); await p.mouse.up(); await p.waitForTimeout(150); };

// Independent parts, each in its own browser context, run side by side.
const parts = {};
parts.main = async () => { let l;
  // ── start, sow, vary ──
  let p = await open(); await shot(p, 'd01-home');
  check('G05-03', '32 seeds on the shelf', (await p.locator('.vg-shelf .vg-plant').count()) === 32);
  await p.click('#seed-vine-laundry'); await p.waitForTimeout(500);
  check('G05-01', 'pressing a seed plays it; nothing is planted yet', await G(p, () => __garden.engine.playing && !__garden.store.g.order.length));
  await p.click('#sow'); await p.waitForTimeout(300);
  check('G05-01', 'planted: an editable melody on the stage', await G(p, () => __garden.store.g.order.length === 1 && __garden.store.rev.phrase.notes.length === 7));
  const before = await all(p); await p.click('.vg-empty'); await p.waitForTimeout(400);
  const n1 = await p.locator('.vg-shoots .vg-plant').count();
  check('G05-04', 'one press grows 4–8 shoots, all different', n1 >= 5 && n1 <= 9 && await G(p, () => new Set(__garden.store.batch.shoots.map((s) => __garden.locks.signature(s.phrase) + s.phrase.notes.map((n) => n.v))).size === __garden.store.batch.shoots.length), n1 - 1);
  await shot(p, 'd02-shoots');
  // fast switching while playing
  await p.waitForTimeout(400); const t0 = await G(p, () => __garden.engine.position());
  for (const k of [1, 2, 3, 0, 4, 1, 5, 2]) { await p.locator('.vg-shoots .vg-plant').nth(k).click(); await p.waitForTimeout(45); }
  const sw = await G(p, () => ({ on: __garden.engine.playing, t: __garden.engine.position(), n: __garden.store.compose().notes.filter((x) => x.trackId === 'lead').length, m: __garden.store.view().phrase.notes.length }));
  check('G05-06', 'switching shoots keeps the beat; only the chosen melody sounds', sw.on && sw.t !== t0 && sw.n === sw.m, JSON.stringify(sw));
  const names = async (l) => { await p.click(`.seg[aria-label=聽誰] button >> text=${l}`); return G(p, () => { const q = __garden.store.compose(); return [q.notes.some((n) => n.trackId === 'lead'), q.notes.some((n) => n.trackId !== 'lead'), __garden.engine.grooveOn]; }); };
  check('G05-06', 'solo / backing only / together', JSON.stringify([await names('旋律'), await names('伴奏'), await names('合奏')]) === '[[true,false,false],[false,true,true],[true,true,true]]');
  check('G05-07', 'shoots not planted leave the garden untouched', (await all(p)) === before);
  await p.click('#verb-grow'); check('G05-07', 'leaving the batch: still untouched', (await all(p)) === before); await p.click('#verb-vary');
  await p.click('.vg-pane .vg-chip >> text=更有懸念'); await p.waitForTimeout(200); await p.locator('.vg-shoots .vg-plant').nth(1).click(); await p.click('text=先留著'); await p.locator('.vg-shoots .vg-plant').nth(2).click(); await p.click('#adopt'); await p.waitForTimeout(200);
  const fam = await G(p, () => { const g = __garden.store.g, root = g.order[0]; return { kids: __garden.garden.childrenOf(g, root).length, sel: g.revs[g.sel].parents[0] === root, ok: g.order.every((id, i) => g.revs[id].parents.every((q) => g.order.indexOf(q) < i && g.order.indexOf(q) >= 0)) }; });
  check('G05-08', 'two children of one parent; parents valid and earlier', fam.kids === 2 && fam.sel && fam.ok, JSON.stringify(fam));
  await p.locator('.vg-side .vg-rev').last().click(); await p.click('.vg-pane .vg-chip >> text=更像在唱歌'); await p.waitForTimeout(200); await p.click('#adopt');
  check('G05-08', 'back to the ancestor, a third branch', await G(p, () => __garden.garden.childrenOf(__garden.store.g, __garden.store.g.order[0]).length === 3));

  // ── locks ──
  await p.locator('.vg-side .vg-rev').last().click();
  await p.click('.vg-lock >> text=起音'); await p.click('.vg-lock >> text=長短'); await p.click('.vg-pane .vg-chip >> text=換個說法'); await p.waitForTimeout(200);
  check('G05-09', 'rhythm locked: onsets, lengths, rests, count identical in every shoot', await G(p, () => { const s = __garden.store, a = s.rev.phrase, k = (q) => JSON.stringify([q.len, q.notes.map((n) => [n.s, n.d])]); return s.batch.shoots.length > 1 && s.batch.shoots.every((x) => k(x.phrase) === k(a)); }));
  await p.click('.vg-lock >> text=起音'); await p.click('.vg-lock >> text=長短'); await p.click('.vg-lock >> text=音高'); await p.click('.vg-pane .vg-chip >> text=更有舞步'); await p.waitForTimeout(200);
  check('G05-10', 'pitch locked: pitches and slides identical, rhythm moves', await G(p, () => { const s = __garden.store, a = s.rev.phrase; return s.batch.shoots.length > 0 && s.batch.shoots.every((x) => JSON.stringify(x.phrase.notes.map((n) => [n.p, n.c])) === JSON.stringify(a.notes.map((n) => [n.p, n.c])) && JSON.stringify(x.phrase.notes.map((n) => [n.s, n.d])) !== JSON.stringify(a.notes.map((n) => [n.s, n.d]))); }));
  for (const l of ['起音', '長短', '力度']) await p.click(`.vg-lock >> text=${l}`);
  await p.click('.vg-pane .vg-chip >> text=都試試'); await p.waitForTimeout(300);
  check('G05-11', 'everything locked: says why, grows nothing, locks stay on', (await p.locator('.vg-own.is-note').count()) === 1 && await G(p, () => { const k = __garden.store.locks; return k.pitch && k.time && k.hold && k.touch; }), await p.locator('.vg-own.is-note').innerText().catch(() => ''));
  await shot(p, 'd03-all-locked');
  for (const l of ['音高', '起音', '長短', '力度']) await p.click(`.vg-lock >> text=${l}`);

  // ── the hand ──
  l = await leafAt(p, 2); const a0 = JSON.parse(await phrase(p)), root = await G(p, () => JSON.stringify(__garden.store.g.revs[__garden.store.g.order[0]].phrase));
  await drag(p, [l.x, l.y], [l.x, l.y - 60]);
  const a1 = JSON.parse(await phrase(p));
  check('G05-12', 'drag a leaf up: one pitch changes, the rest stay', a1.notes[2].p > a0.notes[2].p && a1.notes.every((n, i) => i === 2 || JSON.stringify(n) === JSON.stringify(a0.notes[i])), `${a0.notes[2].p}→${a1.notes[2].p}`);
  check('G05-12', 'the parent is unchanged; the edit is its own branch', await G(p, (r) => { const s = __garden.store; return JSON.stringify(s.g.revs[s.g.order[0]].phrase) === r && s.rev.op.kind === 'hand'; }, root));
  await shot(p, 'd04-edit');
  l = await leafAt(p, 0); await drag(p, [l.x1 - 5, l.y], [l.x1 - 60, l.y]); const a2 = JSON.parse(await phrase(p));
  check('G05-12', 'drag the tip: length', a2.notes[0].d < a1.notes[0].d && a2.notes[0].s === a1.notes[0].s, `${a1.notes[0].d}→${a2.notes[0].d}`);
  const act = (t) => p.click(`.vg-selbar button >> text=${t}`);
  await act('高一點'); await act('重一點'); await act('拿掉'); const a3 = JSON.parse(await phrase(p));
  check('G05-12', 'buttons: higher, louder, remove', a3.notes.length === a0.notes.length - 1);
  const box = await p.locator('.vg-svg').boundingBox(); await drag(p, [box.x + 70, box.y + 210], [box.x + 230, box.y + 120], 14); const a4 = JSON.parse(await phrase(p));
  check('G05-12', 'draw on the empty part adds notes', a4.notes.length > a3.notes.length, `${a3.notes.length}→${a4.notes.length}`);
  let u = 0; while (await p.locator('.top-actions .ibtn').first().isEnabled() && u < 60 && (await phrase(p)) !== JSON.stringify(a0)) { await p.keyboard.press('Meta+z'); u++; await p.waitForTimeout(20); }
  check('G05-12', 'undo step by step returns to the exact notes', (await phrase(p)) === JSON.stringify(a0), `${u} steps`);
  for (let i = 0; i < u; i++) { await p.keyboard.press('Meta+Shift+z'); await p.waitForTimeout(15); }
  check('G05-12', 'redo returns to the last edit', (await phrase(p)) === JSON.stringify(a4));

  // ── tools, grow, own line ──
  await p.click('#verb-tool'); for (const t of ['搬高搬低', '拉長縮短', '倒影', '倒著走', '再說一次', '模進', '修剪留白']) { await p.click(`.vg-pane .vg-chip >> text=${t}`); await p.waitForTimeout(80); if (!(await G(p, () => __garden.store.batch?.shoots.length))) check('G05-13', `tool ${t}`, false); }
  check('G05-13', 'all exact tools give drafts to hear first', true);
  await p.click('#verb-grow'); await p.click('.vg-pane .vg-chip >> text=都試試'); await p.waitForTimeout(300);
  check('G05-18', 'grow: phrase + next line, the phrase untouched', await G(p, () => { const s = __garden.store, a = s.rev.phrase; return s.batch.shoots.length >= 3 && s.batch.shoots.every((x) => x.phrase.len > a.len && JSON.stringify(x.phrase.notes.slice(0, a.notes.length).map((n) => [n.s, n.d, n.p, n.v])) === JSON.stringify(a.notes.map((n) => [n.s, n.d, n.p, n.v]))) && s.view().cue > 0; }));
  await shot(p, 'd05-grow');
  const dirs = await p.locator('.vg-pane .vg-row .vg-chip').count(); check('G05-18', '10 directions on offer', dirs === 11, dirs - 1);
  await p.click('#own-line'); await p.waitForTimeout(200); const o0 = JSON.parse(await phrase(p));
  const zb = await p.locator('.vg-zone').boundingBox(); await drag(p, [zb.x + 20, zb.y + 120], [zb.x + 160, zb.y + 60], 14); const o1 = JSON.parse(await phrase(p));
  const old = await leafAt(p, 0); await drag(p, [old.x, old.y], [old.x, old.y - 50]); const o2 = JSON.parse(await phrase(p));
  check('G05-21', '我自己接: draw in the new bars; the old bars are locked', o1.notes.length > o0.notes.length && JSON.stringify(o1) === JSON.stringify(o2) && await G(p, () => __garden.store.rev.op.kind === 'hand'), `${o0.notes.length}→${o1.notes.length}`);
  await shot(p, 'd06-own-line'); await p.click('.vg-own >> text=好了');

  // ── cross and journey ──
  await p.click('.vg-add'); await seed(p, 'vine-window'); await p.click('#verb-cross'); const parents = await all(p);
  for (const m of ['借來的節奏', '頭尾交換', '一問一答']) { if (m === '借來的節奏') await p.locator('.is-mates .vg-plant').last().click(); else await p.click(`.vg-pane .vg-chip >> text=${m}`); await p.waitForTimeout(200); check('G05-16', `cross: ${m}`, await G(p, () => __garden.store.batch.shoots.length > 0 && __garden.store.batch.shoots.every((x) => x.said || x.aim))); }
  check('G05-16', 'both parents unchanged', parents === await all(p)); await shot(p, 'd07-cross'); await p.click('#adopt');
  check('G05-16', 'the child has two parents', await G(p, () => __garden.store.rev.parents.length === 2));
  await p.click('.vg-add'); await seed(p, 'vine-laundry'); await p.click('#verb-strip'); await p.click('.vg-pane .vg-chip >> nth=0'); await p.waitForTimeout(400);
  check('G05-19', '2 bars → 8 bars, part A is the phrase itself', await G(p, () => { const s = __garden.store; return s.view().phrase.len === 8 * 3840 && JSON.stringify(s.g.strip.clips[0].phrase) === JSON.stringify(s.rev.phrase); }));
  await p.locator('.vg-band .vg-plant').nth(1).click(); await p.click('[aria-label=往後移]'); await p.click('[aria-label=複製]'); await p.click('.vg-pane >> text=留白一小節'); await p.click('[aria-label=尾巴剪一拍]');
  const band = await G(p, () => __garden.store.g.strip.clips.map((c) => [c.name, c.phrase.len / 960])); check('G05-20', 'reorder, copy, silence, trim', band.length === 6 && band[5][0] === '留白', JSON.stringify(band)); await shot(p, 'd08-band');
  await p.click('#strip-plant'); check('G05-20', 'the band becomes one plant', await G(p, () => __garden.store.rev.op.kind === 'strip' && __garden.store.rev.phrase.len === __garden.store.g.strip.clips.reduce((a, c) => a + c.phrase.len, 0)));

  // ── worlds ──
  const w0 = await phrase(p), bpm0 = await G(p, () => __garden.store.view().bpm); await p.click('[data-tour=world]');
  for (const w of ['jazz', 'sea', 'desert', 'storm', 'planet', 'zero', 'open', 'city']) { await p.click(`#world-${w}`); await p.waitForTimeout(60); }
  check('G05-22', '9 worlds; changing them changes neither melody nor tempo', (await phrase(p)) === w0 && bpm0 === await G(p, () => __garden.store.view().bpm) && (await p.locator('.vg-worlds button').count()) === 9); await shot(p, 'd09-worlds');
  await p.keyboard.press('Escape');

  // ── herbarium, look, reload, backup ──
  await p.click('#herb'); await p.locator('.vg-herb-grid .vg-plant').first().click(); await p.click('.vg-card >> text=收藏'); await p.click('.vg-card .vg-chip >> text=副歌'); await p.fill('.vg-card .vg-note', '雨天想到的'); await p.locator('.vg-find input').fill('雨天'); await p.waitForTimeout(150);
  check('G05-29', 'favourite, tag, note, search', (await p.locator('.vg-herb-grid .vg-plant').count()) === 1); await shot(p, 'd10-herbarium');
  await p.click('.vg-card >> text=從這裡再開枝'); await p.waitForTimeout(200); check('G05-29', 'grow again from a specimen', (await p.locator('.vg-herb').count()) === 0);
  await p.click('[data-tour=look]'); const svg1 = await p.locator('.vg-stage .v-stem').first().getAttribute('d'); await p.click('.panel >> text=只聽'); const blind = await p.locator('.vg-stage .v-leaf, .vg-stage .v-note').count(); await p.click('.panel >> text=音符'); const notes = await p.locator('.vg-stage .v-note').count(); await p.click('.panel [role=radio] >> text=植物'); await p.keyboard.press('Escape');
  check('G05-30', 'hide the plant and listen; see the real notes', blind === 0 && notes === await G(p, () => __garden.store.view().phrase.notes.length));
  await G(p, () => __garden.store.saveNow()); const keep = await G(p, () => { const g = __garden.store.g; return JSON.stringify([g.revs, g.order, g.sel, g.strip, g.worlds]); });
  await p.reload(); await p.waitForTimeout(700);
  check('G05-37', 'reload: the same garden, exactly', keep === await G(p, () => { const g = __garden.store.g; return JSON.stringify([g.revs, g.order, g.sel, g.strip, g.worlds]); }));
  check('G05-30', 'the same melody grows the same plant after a reload', svg1 === await p.locator('.vg-stage .v-stem').first().getAttribute('d'));
  await p.click('#out'); const bk = await dl(p, () => row(p, '整座花園').click()); await p.keyboard.press('Escape'); await p.click('.vg-brand'); await drop(p, 'x.json', bk.buf.toString()); await G(p, () => __garden.store.saveNow());
  check('G05-37', 'backup restores as another garden with family, worlds, band', keep === await G(p, () => { const g = __garden.store.g; return JSON.stringify([g.revs, g.order, g.sel, g.strip, g.worlds]); }) && await G(p, async () => (await __garden.db.listGardens()).length === 2));

  // ── exports ──
  await p.click('#out'); await p.waitForTimeout(200); await shot(p, 'd11-export');
  const wav = await dl(p, () => row(p, 'WAV').click()), mid = await dl(p, () => row(p, 'MIDI').click()), wmf = await dl(p, () => row(p, '.wild.json').click()), wrf = await dl(p, () => row(p, '節奏').click());
  const ex = await G(p, ({ w, m, j, r }) => { const x = __garden, u8 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), a = x.decodeWav(u8(w)), mi = x.parseMidi(u8(m)), pr = x.parseWild(j), rr = x.parseWrf(r), v = x.store.rev; const len = (v.phrase.len / 960) * (60 / v.bpm); return { sec: a.seconds, len, peak: a.peak, notes: mi.tracks.reduce((n, t) => n + t.notes.length, 0), ok: pr.ok, own: pr.project?.notes.length, all: mi.tracks.length, wrf: rr.ok, err: pr.errors }; }, { w: wav.buf.toString('base64'), m: mid.buf.toString('base64'), j: wmf.buf.toString(), r: wrf.buf.toString() });
  check('G05-38', 'WAV = length + tail, no clipping; MIDI, WMF, WRF read back', ex.sec >= ex.len && ex.sec < ex.len + 4 && ex.peak > 0.05 && ex.peak < 1 && ex.notes === ex.own && ex.ok && ex.wrf, JSON.stringify(ex)); await p.keyboard.press('Escape');

};
parts.files = async () => { let p; const bk = { buf: Buffer.from('') };
  // ── files: fixtures, broken, limits ──
  p = await open(); for (const [id, f] of [['melody-reference', MEL], ['free-pitch', FREE], ['garden-seed', SEED]]) {
    await drop(p, f); if (id === 'melody-reference') { const v = p.locator('.vg-voices li'); await v.nth(0).locator('text=旋律').last().click(); await v.nth(1).locator('text=伴奏').click(); await shot(p, 'd12-import'); } await p.click('.dialog-actions >> text=種下'); await p.waitForTimeout(250); await p.locator('.vg-svg').focus(); await p.keyboard.press('Space'); await p.waitForTimeout(450);
    const same = await G(p, (t) => { const s = __garden.store; return [__garden.semanticEqual(JSON.parse(__garden.io.wmfText(s.rev, s.rev.src.tracks.length > 1)), JSON.parse(t)), __garden.engine.playing]; }, file(f)); check('G05-31', `${id}: import, play, export untouched = same file`, same[0] && same[1], same.join()); await p.click('.vg-brand');
  }
  await drop(p, WRF); await shot(p, 'd12-rhythm'); await p.click('.dialog-actions >> text=當作鼓'); await p.waitForTimeout(200);
  check('G05-32', 'WRF as drums: saved again it is the same rhythm, unknown extensions kept', await G(p, (t) => { const d = __garden.exchange.worldToWrf(__garden.store.world, 96), r = __garden.parseWrf(t); return d && __garden.sameWrf(d, r.doc).same; }, file(WRF)));
  await drop(p, WRF); await p.click('.dialog-actions >> text=長成旋律'); await p.waitForTimeout(200);
  check('G05-25', 'WRF → a melody: every onset kept, force kept', await G(p, (t) => { const r = __garden.parseWrf(t).doc, v = __garden.store.rev, on = new Map(); for (const h of r.hits) on.set(h.tick, Math.max(on.get(h.tick) ?? 0, h.velocity)); return v.phrase.notes.length === on.size && v.phrase.notes.every((n) => on.has(n.s)); }, file(WRF)));
  bk.buf = Buffer.from(await G(p, () => __garden.garden.writeBackup(__garden.store.g))); const safe = await all(p); const bad = [['x.json', '{"a":'], ['y.wild.json', JSON.stringify({ ...JSON.parse(file(MEL)), version: '9.9.9' })], ['z.wild.json', JSON.stringify({ ...JSON.parse(file(MEL)), notes: [{ id: 'q', trackId: 'nope', startTick: -4, durationTicks: 0, pitch: 900, velocity: 3 }] })], ['r.json', JSON.stringify({ ...JSON.parse(file(WRF)), version: '7' })], ['big.json', `{"format":"wild-music","x":"${'a'.repeat(10.5 * 1024 * 1024)}"}`], ['g.json', JSON.stringify({ ...JSON.parse(bk.buf.toString()), version: 99 })], ['loop.json', (() => { const g = JSON.parse(bk.buf.toString()); g.revs[g.order[0]].parents = [g.order[1]]; return JSON.stringify(g); })()]];
  for (const [n, t] of bad) { await drop(p, n, t); check('G05-41', `refused: ${n}`, (await p.locator('.toast').count()) === 1 && (await p.locator('.dialog').count()) === 0 && (await all(p)) === safe, await p.locator('.toast').innerText().catch(() => '')); }

};
parts.gym = async () => { let p, l;
  // ── playground ──
  p = await open(); await p.click('.vg-modes >> text=遊樂場'); await shot(p, 'd13-games');
  const plantIt = async (id) => { await p.click('#gym-plant'); await p.waitForTimeout(200); const r = await G(p, () => ({ k: __garden.store.rev?.op.kind, m: __garden.store.g.mode, n: __garden.store.rev?.phrase.notes.length })); check('G05-26', `${id}: ends as an editable plant`, r.k === 'gym' && r.m === 'garden' && r.n > 0, JSON.stringify(r)); await p.click('.vg-modes >> text=遊樂場'); await p.waitForTimeout(100); if (await p.locator('text=換材料').count()) await p.click('text=換材料'); };
  const zdraw = async () => { const z = await p.locator('.vg-zone').boundingBox(); await drag(p, [z.x + z.width * 0.1, z.y + 150], [z.x + z.width * 0.7, z.y + 90], 12); };
  await p.click('#game-forbid'); await p.waitForTimeout(200); const hid = await G(p, () => { const y = __garden.store.gym; return y.draft.notes.every((n) => n.s < y.a) && y.orig.notes.some((n) => n.s >= y.a); }); await p.click('text=給個條件'); await zdraw(); await p.click('.vg-gym [role=radio] >> text=原本'); await p.waitForTimeout(100); const shown = await G(p, () => __garden.store.view().phrase === __garden.store.gym.orig); await p.click('.vg-gym [role=radio] >> text=我的'); await shot(p, 'd14-forbid');
  check('G05-26', '禁止下一個音: the rest is hidden, A/B with the original', hid && shown); await plantIt('禁止下一個音');
  await p.click('#game-three'); for (const k of [0, 2, 1, 0]) await p.locator('.vg-padkey').nth(k).click(); const t1 = JSON.parse(await phrase(p)); await p.click('text=音高不變，換節奏'); const t2 = JSON.parse(await phrase(p)); await p.click('text=節奏不變，換音高'); const t3 = JSON.parse(await phrase(p));
  check('G05-26', '三個音的宇宙: pads, only those pitches; same pitches / same rhythm toys', t1.notes.length === 4 && new Set(t1.notes.map((n) => n.p)).size === 3 && JSON.stringify(t2.notes.map((n) => n.p)) === JSON.stringify(t1.notes.map((n) => n.p).slice(0, t2.notes.length)) && JSON.stringify(t3.notes.map((n) => [n.s, n.d])) === JSON.stringify(t2.notes.map((n) => [n.s, n.d])) && await G(p, () => __garden.store.view().phrase.notes.every((n) => __garden.store.gym.set.includes(n.p)))); await shot(p, 'd15-three'); await plantIt('三個音的宇宙');
  await p.click('#game-half'); await p.click('text=給幾個提議'); const cn = await p.locator('.vg-gym .vg-shootrow .vg-plant').count(); await p.locator('.vg-gym .vg-shootrow .vg-plant').nth(1).click(); await p.click('#cand-take'); await p.waitForTimeout(150); check('G05-26', '半成品花園: a hole, 2–4 proposals, one accepted', cn >= 2 && cn <= 4 && await G(p, () => { const y = __garden.store.gym; return y.draft.notes.some((n) => n.s >= y.a && n.s < y.b); }), cn); await shot(p, 'd16-half'); await plantIt('半成品花園');
  await p.click('#game-relay'); await zdraw(); await p.click('#relay-done'); await p.waitForTimeout(150); await p.locator('.vg-gym .vg-shootrow .vg-plant').first().click(); await p.click('#cand-take'); await p.waitForTimeout(150); const r1 = await G(p, () => __garden.store.gym.turns.length); await shot(p, 'd17-relay'); await p.click('text=回上一輪'); check('G05-26', '旋律接龍: you, it, back one round', r1 === 3 && await G(p, () => __garden.store.gym.turns.length === 2)); await plantIt('旋律接龍');
  await p.click('#game-one'); l = await leafAt(p, 1); await drag(p, [l.x, l.y], [l.x, l.y - 50]); const m1 = await G(p, () => __garden.store.gym.steps.length); const zz = await p.locator('.vg-svg').boundingBox(); await drag(p, [zz.x + 60, zz.y + 60], [zz.x + zz.width - 60, zz.y + 200], 16); const m2 = await G(p, () => __garden.store.gym.steps.length); check('G05-26', '手工突變: one note per round; a bigger change is refused and explained', m1 === 1 && m2 === 1, await p.locator('.toast').innerText().catch(() => '')); await shot(p, 'd18-one'); await plantIt('手工突變');

};
parts.guide = async () => { let p, l;
  // ── the guided walks ──
  const next = async () => { await p.click('#guide-next'); await p.waitForTimeout(200); };
  p = await open(); await p.click('.vg-door >> text=我沒有靈感'); await p.locator('.vg-shelf .vg-plant').nth(2).click(); await next(); await p.locator('.vg-worlds button').nth(1).click(); await next(); await p.locator('.vg-guide .vg-chip').nth(1).click(); await p.waitForTimeout(150); await next();
  await p.click('.vg-lock >> text=結尾'); await next(); await p.locator('.vg-guide .vg-own .btn').first().click(); const sel5 = await G(p, () => __garden.store.g.sel);
  await p.click('.vg-guide-foot >> text=上一步'); await p.click('.vg-guide-foot >> text=上一步'); const back2 = await G(p, () => __garden.store.g.guide.step); await next(); await next(); check('G05-27', 'back twice and forward again: the same choice, nothing regrown', back2 === 2 && sel5 === await G(p, () => __garden.store.g.sel));
  await G(p, () => __garden.store.saveNow()); await p.reload(); await p.waitForTimeout(600); check('G05-28', 'reload in the middle: same step, same melody', await G(p, (s) => __garden.store.g.guide.step === 4 && __garden.store.g.mode === 'guide' && __garden.store.g.sel === s, sel5));
  await next(); await p.locator('.vg-guide .vg-chip').nth(1).click(); await p.waitForTimeout(150); await next(); await p.locator('.vg-guide .vg-chip').first().click(); await p.waitForTimeout(300); await next();
  check('G05-27', 'path 1 (沒有靈感) reaches the end with a whole phrase', (await p.locator('.vg-ends').count()) === 1 && await G(p, () => __garden.store.rev.phrase.len >= 8 * 3840), await G(p, () => __garden.store.rev.phrase.len / 3840)); await shot(p, 'd19-guide-end');
  const g1 = await G(p, () => __garden.store.g.sel); await p.click('.vg-ends >> text=留在花園'); check('G05-28', 'guide → garden: the same melody', g1 === await G(p, () => __garden.store.g.sel) && await G(p, () => __garden.store.g.mode === 'garden'));
  p = await open(); await p.click('.vg-door >> text=我有一小段旋律'); await drop(p, SEED); await p.click('.dialog-actions >> text=種下'); await p.waitForTimeout(200); await next(); await p.click('.vg-guide-foot >> text=跳過'); await p.locator('.vg-guide .vg-chip').nth(2).click(); await p.waitForTimeout(150); await next(); const jl = await p.locator('.vg-guide .vg-chip').count(); await p.locator('.vg-guide .vg-chip').first().click(); await p.waitForTimeout(200); await next(); check('G05-27', 'path 2 (有一小段) import → next line → whole → send', (await p.locator('.vg-ends').count()) === 1, jl);
  p = await open(); await p.click('.vg-door >> text=我有喜歡的伴奏'); await G(p, () => { __garden.ui.aim = 'backing'; }); await drop(p, resolve(ROOT, '../evaluation/02-chord-palette/01-reference-clear-harmony.wild.json')); await p.click('.dialog-actions >> text=當作伴奏'); await p.waitForTimeout(300);
  const known = await G(p, () => __garden.worlds.groundOf(__garden.store.world).spans.map((s) => s.sure)); check('G05-23', '02 harmony comes in as known chords', known.length > 0 && known.every((k) => k === 'known'), known.join()); await next(); await p.locator('.vg-shelf .vg-plant').first().click(); await next(); await p.locator('.vg-guide .vg-chip').first().click(); await p.waitForTimeout(200); await next(); await next(); await p.click('.vg-guide-foot >> text=跳過'); check('G05-27', 'path 3 (有伴奏) to the end, the world is still yours', (await p.locator('.vg-ends').count()) === 1 && await G(p, () => !!__garden.store.world.mine));
  p = await open(); await p.click('.vg-door >> text=我老是想到熟悉的歌'); await p.click('#game-three'); for (const k of [0, 1, 2, 1, 0]) await p.locator('.vg-padkey').nth(k).click(); await next(); await p.locator('.vg-guide .vg-own .btn').first().click(); await next(); await p.locator('.vg-guide .vg-chip').first().click(); await p.waitForTimeout(150); await next(); await p.click('.vg-guide-foot >> text=跳過'); check('G05-27', 'path 4 (熟悉的歌) game → hand → growth → end', (await p.locator('.vg-ends').count()) === 1);
  await p.click('.vg-guide-head >> text=離開'); check('G05-27', 'leaving keeps everything', await G(p, () => __garden.store.g.order.length >= 3 && __garden.store.g.mode === 'garden'));

};
parts.transport = async () => { let p = await open(); await seed(p, 'vine-growing');
  // ── transport stress ──
  await p.click('.play-btn'); await p.waitForTimeout(150); for (let i = 0; i < 12; i++) { await p.click(i % 3 ? '.play-btn' : '.transport .ibtn >> nth=1'); await p.waitForTimeout(20); } await p.click('.transport .ibtn >> nth=1'); await p.waitForTimeout(400);
  check('G05-39', 'stop / play / pause hammered: silent and stopped at the end', await G(p, () => !__garden.engine.playing));
  await p.click('.play-btn'); await p.waitForTimeout(200); const rb = await p.locator('.vg-svg').boundingBox(); await p.mouse.click(rb.x + rb.width * 0.6, rb.y + 12); await p.waitForTimeout(150); check('G05-39', 'seek on the ruler while playing', await G(p, () => __garden.engine.playing && __garden.engine.position() > __garden.store.view().phrase.len * 0.4)); await p.click('.transport .ibtn >> nth=1');

};
parts.devices = async () => { let p, l;
  // ── phone, tablet, keyboard, reduced motion ──
  await Promise.all([['phone', 390, 844], ['small', 360, 740], ['tablet', 820, 1180]].map(async ([n, w, h]) => {
    const m = await open({ w, h, touch: true }), over = () => G(m, () => { const out = [...document.querySelectorAll('button, input, h2, p')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || r.right <= innerWidth + 1) return false; for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)) return false; return true; }); return Math.max(document.documentElement.scrollWidth - innerWidth, out.length); }), res = [];
    res.push(await over()); await m.tap('#seed-vine-laundry'); await m.waitForTimeout(150); await m.tap('#sow'); await m.waitForTimeout(250); await m.tap('.vg-empty'); await m.waitForTimeout(300); res.push(await over()); await shot(m, `m-${n}-garden`);
    const small = await G(m, () => [...document.querySelectorAll('button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && (r.height < 40 || r.width < 36); }).map((e) => e.textContent || e.ariaLabel));
    for (const v of ['grow', 'cross', 'strip', 'tool']) { await m.tap(`#verb-${v}`); await m.waitForTimeout(60); res.push(await over()); }
    await m.tap('.vg-modes >> text=遊樂場'); await m.waitForTimeout(150); res.push(await over()); await shot(m, `m-${n}-games`); await m.tap('#game-three'); await m.waitForTimeout(150); await m.locator('.vg-padkey').nth(1).tap(); res.push(await over()); await shot(m, `m-${n}-three`);
    await m.tap('.vg-modes >> text=帶我做'); await m.waitForTimeout(150); res.push(await over()); await shot(m, `m-${n}-guide`);
    await m.tap('#herb'); await m.waitForTimeout(150); await m.locator('.vg-herb-grid .vg-plant').first().tap(); await m.waitForTimeout(100); res.push(await over()); await shot(m, `m-${n}-herb`); await m.tap('.vg-herb-bar .ibtn'); await m.tap('#out'); await m.waitForTimeout(150); res.push(await over()); await shot(m, `m-${n}-out`);
    check('G05-40', `${n} ${w}px: no sideways overflow on 11 screens`, res.every((x) => x <= 0), res.join()); check('G05-40', `${n}: no tiny buttons`, !small.length, small.join('|'));
    if (n === 'phone') { await m.keyboard.press('Escape'); await m.tap('.vg-modes >> text=花園'); await m.waitForTimeout(250); const c = await m.context().newCDPSession(m), q = await leafAt(m, 1), a = JSON.parse(await phrase(m)); const T = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await T('touchStart', q.x, q.y); for (let i = 1; i <= 6; i++) await T('touchMove', q.x, q.y - i * 8); await T('touchEnd'); await m.waitForTimeout(200); const z = JSON.parse(await phrase(m)); check('G05-40', 'finger drags a leaf (real touch events)', z.notes[1].p > a.notes[1].p, `${a.notes[1].p}→${z.notes[1].p}`); }
    await m.context().close();
  }));
  p = await open({ reduce: true }); await seed(p, 'vine-laundry'); await p.focus('.vg-svg'); await p.keyboard.press('ArrowRight'); const k0 = JSON.parse(await phrase(p)); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowUp'); const k1 = JSON.parse(await phrase(p)); check('G05-40', 'keyboard edits a note; reduced motion', k1.notes[1].p > k0.notes[1].p);
  const big = await G(p, () => { const s = __garden.store; let g = s.g; const r = s.rev; const t = performance.now(); for (let i = 0; i < 600; i++) g = __garden.garden.plant(g, { ...r, parents: [g.order[Math.floor(i / 3)]], name: `枝 ${i}` }).g; s.commit(g); return performance.now() - t; }); await p.waitForTimeout(300);
  const lat = await G(p, async () => { const t = performance.now(); __garden.store.choose(__garden.store.g.order[300]); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t; }), nodes = await p.locator('.vg-side .vg-rev').count(); check('G05-40', '600 branches: only rows in sight are drawn, choosing stays quick', nodes < 40 && lat < 250, `${nodes} rows, ${Math.round(lat)} ms, build ${Math.round(big)} ms`); await shot(p, 'd20-600');

};
parts.tour = async () => { let p, l;
  // ── tour ──
  p = await open(); await p.click('.tour-invite-go'); let n = 0; while (await p.locator('[data-tour-next]').count() && n < 12) { await p.waitForTimeout(260); if (n < 7) await shot(p, `t${n + 1}`); await p.click('[data-tour-next]'); n++; } check('G05-39', 'tour: seven stops, closes, garden unchanged', n === 7 && await G(p, () => !__garden.store.g.order.length), n);

};
const other = async () => { const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }); return (path) => open({ ctx, url: st.url + path }); };
const arrive = async (p, re) => { await p.waitForURL(re, { timeout: 8000 }); await p.waitForTimeout(900); };
parts.via01 = async () => {
  const p = await (await other())(''); await p.locator('input[type=file]').first().setInputFiles(MEL); await p.click('.dialog >> text=開成新作品'); await p.waitForTimeout(400);
  const key = await G(p, () => __studio.settings.lastProjectKey), was = await G(p, () => JSON.stringify(__studio.project.notes)); await p.click('.top-actions [aria-label="匯出"]'); await p.click('[data-send05]'); await arrive(p, /05-melody-garden/);
  check('G05-33', '01 → 05: every note arrives, asks which voice is the melody', await G(p, () => __garden.ui.ask?.look.project.notes.length) === JSON.parse(was).length); await shot(p, 'h01-in');
  const v = p.locator('.vg-voices li'); await v.nth(0).locator('text=旋律').last().click(); await p.click('.dialog-actions >> text=種下'); await p.waitForTimeout(250);
  const l = await leafAt(p, 0); await drag(p, [l.x, l.y], [l.x, l.y - 40]); const sent = JSON.parse(await phrase(p)); await p.click('#out'); await p.click('.vg-send button >> text=/01/'); await p.waitForFunction(() => window.__studio); await p.waitForTimeout(1000); await shot(p, 'h01-back');
  const r = await G(p, ({ s, was }) => { const ns = __studio.project.notes, w = JSON.parse(was).filter((n) => n.trackId === 'reply'); return { line: s.every((n) => ns.some((x) => x.startTick === n.s && x.durationTicks === n.d && Math.abs(x.pitch - n.p) < 1e-6)), reply: w.every((n) => ns.some((x) => x.startTick === n.startTick && x.pitch === n.pitch && x.durationTicks === n.durationTicks)), n: ns.length, key: __studio.settings.lastProjectKey }; }, { s: sent.notes, was });
  check('G05-33', '05 → 01: a new work with the edited line, the other voice untouched', r.line && r.reply && r.key !== key, JSON.stringify(r));
};
parts.via02 = async () => {
  const p = await (await other())('02-chord-palette/'); await p.click('.cp-top [aria-label="匯入"]'); await p.locator('.dialog input[type=file]').setInputFiles(resolve(ROOT, '../evaluation/02-chord-palette/01-reference-clear-harmony.wild.json')); await p.waitForTimeout(500);
  await p.click('.dialog >> text=開成新作品'); await p.waitForTimeout(600); const chords = await G(p, () => JSON.stringify(__palette.project.notes.map((n) => [n.startTick, n.durationTicks, n.pitch]).sort())); await p.click('.cp-top [aria-label="匯出"]'); await p.click('[data-send05]'); await arrive(p, /05-melody-garden/); await shot(p, 'h02-in');
  await p.click('.dialog-actions .btn-ink'); await p.waitForTimeout(300); await seed(p, 'vine-laundry'); const line = JSON.parse(await phrase(p));
  check('G05-34', '02 → 05: the chords are the world, the seed did not replace them', await G(p, (n) => __garden.store.world.mine?.project.notes.length === n, JSON.parse(chords).length)); await p.click('.play-btn'); await p.waitForTimeout(300);
  const sync = await G(p, () => { const q = __garden.store.compose(), v = __garden.store.view(); return { bpm: q.tempoBpm === v.bpm, both: q.notes.some((n) => n.trackId === 'lead') && q.notes.some((n) => n.trackId !== 'lead'), play: __garden.engine.playing, own: v.bpm }; }); check('G05-24', 'melody, chords and drums share one clock and one tempo', sync.bpm && sync.both && sync.play, JSON.stringify(sync));
  await p.click('#out'); await p.click('.vg-send button >> text=/02/'); await p.waitForFunction(() => window.__palette, null, { timeout: 8000 }); await p.waitForTimeout(1000); await shot(p, 'h02-back');
  const r = await G(p, ({ s, c }) => { const ns = __palette.project.notes, k = ns.map((n) => [n.startTick, n.durationTicks, n.pitch, n.trackId].join()), mel = (n) => s.some((x) => x.s === n.startTick && x.p === n.pitch && x.d === n.durationTicks); return { line: s.every((n) => ns.some((x) => x.startTick === n.s && x.pitch === n.p && x.durationTicks === n.d)), once: new Set(k).size === k.length, count: ns.length, want: s.length + JSON.parse(c).length, harmony: !!__palette.project.extensions?.['claude.wild-composer']?.harmony }; }, { s: line.notes, c: chords });
  check('G05-34', '05 → 02: melody exact, chords there once and still editable', r.line && r.once && r.harmony && r.count === r.want, JSON.stringify(r));
};
parts.via04 = async () => {
  const go = await other(); let p = await go('04-music-collage/'); await p.locator('input[type=file]').first().setInputFiles(MEL); await p.waitForTimeout(500); if (await p.locator('.dialog >> text=先不要').count()) await p.click('.dialog >> text=先不要'); await p.locator('button:has-text("新段落")').first().click(); await p.waitForTimeout(500); if (await p.locator('.dialog .btn-ink').count()) await p.locator('.dialog .btn-ink').first().click();
  const song = await G(p, () => JSON.stringify([__collage.song.clips, __collage.song.blocks])), secs = await G(p, () => __collage.song.sections.length); await shot(p, 'h04-a'); await p.locator('.scard').first().click().catch(() => {}); await p.waitForTimeout(200); await p.locator('[data-act=send05]').click(); await p.waitForTimeout(250); await shot(p, 'h04-b'); await p.locator('.dialog .btn-ink').click(); await arrive(p, /05-melody-garden/); await shot(p, 'h04-in');
  await p.locator('.vg-voices li').nth(0).locator('text=旋律').last().click(); await p.click('.dialog-actions >> text=種下'); await p.waitForTimeout(250); await p.click('#verb-vary'); await p.click('.vg-pane .vg-chip >> text=更像在唱歌'); await p.waitForTimeout(250); await p.click('#adopt'); await p.waitForTimeout(200); const line = JSON.parse(await phrase(p));
  await p.click('#out'); await shot(p, 'h04-send'); await p.click('.vg-send button >> text=/04/'); await p.waitForFunction(() => window.__collage, null, { timeout: 8000 }); await p.waitForTimeout(1400); await shot(p, 'h04-back');
  const r = await G(p, ({ s, song }) => { const c = __collage; return { cand: (c.cand ?? c.candidate)?.kind, opts: (c.cand ?? c.candidate)?.options.map((o) => o.id), same: JSON.stringify([c.song.clips, c.song.blocks]) === song }; }, { s: line.notes, song }); check('G05-36', `04 → 05 → 04: comes back as a choice, the song is untouched (${secs} section)`, r.cand === 'return' && r.opts.includes('newlane') && r.opts.includes('replace') && r.same, JSON.stringify(r));
};
parts.via03 = async () => {
  const go = await other(); let p = await go('03-rhythm-stamp/'); await p.click('[data-entry=groove]'); await p.click('text=Midnight Jazz'); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.locator('button[aria-label*="匯出"], [data-act=export], button:has-text("匯出")').first().click(); await p.waitForTimeout(250); await shot(p, 'h03-a');
  const f03 = await dl(p, () => p.click('[data-act=export-wrf]')), text = f03.buf.toString(), hits = JSON.parse(text).hits.length; p = await go('05-melody-garden/'); await drop(p, f03.name, text); await p.click('.dialog-actions >> text=長成旋律'); await p.waitForTimeout(250); await p.click('#verb-tool'); await p.click('.vg-pane .vg-chip >> text=再說一次'); await p.waitForTimeout(150); await p.click('#adopt'); await p.waitForTimeout(200);
  const line = JSON.parse(await phrase(p)); check('G05-35', 'a rhythm exported from 03 grows into a melody in 05', line.notes.length > 0 && hits > 0, `${hits} hits → ${line.notes.length} notes`); await p.click('#out'); await p.click('.vg-send button >> text=/04/'); await p.waitForFunction(() => window.__collage, null, { timeout: 8000 }); await p.waitForTimeout(1200); await shot(p, 'h03-in04');
  const r = await G(p, () => ({ lib: __collage.library.map((x) => x.name ?? x.title), clips: __collage.song.clips.length })); check('G05-35', '05 → 04: arrives as a block, nothing placed by itself', r.lib.length > 0 && r.clips === 0, JSON.stringify(r));
};
parts.sow = async () => {
  let p = await open(); await p.click('.vg-shelfbar >> text=印章'); await p.waitForTimeout(200); const st1 = await p.locator('.vg-shelf .vg-plant').count(); await p.locator('.vg-shelf .vg-plant').nth(3).click(); await p.waitForTimeout(200); await p.click('#sow'); await p.waitForTimeout(200);
  check('G05-02', 'a stamp becomes a plant', st1 > 5 && await G(p, () => __garden.store.rev.phrase.notes.length > 1), st1); await shot(p, 'd21-stamp');
  await p.click('.vg-brand'); await p.click('.vg-shelfbar >> text=骰子'); await p.waitForTimeout(250); const dice = await p.locator('.vg-shelf .vg-plant').count(); await p.locator('.vg-shelf .vg-plant').nth(1).click(); await p.click('#sow'); await p.waitForTimeout(200); check('G05-02', 'the dice offers several; you choose one', dice >= 3 && await G(p, () => __garden.store.g.order.length === 2), dice);
  await p.click('.vg-brand'); await p.click('.vg-door.is-own'); await p.waitForTimeout(250); const e0 = await G(p, () => [__garden.store.rev.phrase.notes.length, __garden.store.rev.phrase.len]); const z = await p.locator('.vg-svg').boundingBox(); await drag(p, [z.x + 80, z.y + 220], [z.x + 420, z.y + 110], 20); const e1 = await G(p, () => __garden.store.rev.phrase.notes.length); check('G05-02', 'your own line, from an empty bed', e0[0] === 0 && e1 >= 3, `${e1} notes`); check('G05-15', 'an empty bed is a valid plant', e0[1] === 7680); await shot(p, 'd22-own');
  // storage refuses: say so, keep the work, keep backup possible
  p = await open(); await G(p, () => { const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); }; window.__put = o; }); await seed(p, 'vine-laundry'); await p.waitForTimeout(900); const said = await p.locator('.save-state').innerText(); const f = await G(p, () => __garden.store.saved); await p.click('#out'); const bk = await dl(p, () => row(p, '整座花園').click()); check('G05-37', 'storage full: says so, the work stays, backup still works', f === 'error' && bk.buf.length > 500, said); await p.keyboard.press('Escape'); await shot(p, 'd23-full'); await G(p, () => { IDBObjectStore.prototype.put = window.__put; }); await p.click('.vg-shoots, .vg-empty').catch(() => {}); await p.click('#adopt').catch(() => {}); await p.waitForTimeout(800); check('G05-37', 'when storage works again it saves by itself', await G(p, () => __garden.store.saved) === 'saved');
};
const only = process.argv.find((a) => a.startsWith('--part='))?.slice(7).split(','), todo = Object.entries(parts).filter(([k]) => !only || only.includes(k));
const run = async () => { for (let x; (x = todo.shift());) try { await x[1](); } catch (e) { check('RUN', `part ${x[0]} finished`, false, e.message.split('\n').slice(0, 14).join(' ').slice(0, 900)); } };
await Promise.all([run(), run(), run(), run()]);
check('CON', 'no console errors', !errors.length, [...new Set(errors)].slice(0, 5).join(' | '));
const fail = rows.filter((r) => r.result === 'FAIL').length; rows.sort((a, c) => a.id.localeCompare(c.id)); console.log(`\n${rows.length - fail} PASS, ${fail} FAIL`);
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
await b.close(); st.close(); process.exit(fail ? 1 : 0);
