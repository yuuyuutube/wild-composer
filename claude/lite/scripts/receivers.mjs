// Opens LITE's exports in the tools they are made for, through each tool's own import button, and uses them there:
// same length, notes, parts, drums and sounds; it plays (signal at the speakers); it is saved and survives a reload; it can be edited.
// node scripts/receivers.mjs [--build]   SITE=<folder> reuses a built copy of 01–05 (05's scripts/site.mjs builds one when missing)
import { chromium } from 'playwright';
import esbuild from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { site } from '../../05-melody-garden/scripts/site.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), alias = { '@core': `${root}../01-melody-paint/src`, '@song': `${root}../04-music-collage/src` };
const tmp = mkdtempSync(join(tmpdir(), 'lite-receivers-'));
await esbuild.build({ stdin: { contents: `export * from './src/export/exports'; export { quick } from './src/state/piece'; export { SCENE_NAMES } from './src/music/lib'; export { materialize } from '@song/model/materialize';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: join(tmp, 'lite.mjs'), alias, nodePaths: [join(root, 'node_modules')], logLevel: 'error' });
const L = await import(pathToFileURL(join(tmp, 'lite.mjs')).href);

const st = await site({ build: process.argv.includes('--build') });
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let pass = 0, fail = 0;
const check = (who, what, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${who}  ${what}${ok || info === '' ? '' : `  [${typeof info === 'string' ? info : JSON.stringify(info).slice(0, 500)}]`}`); };
/** Everything that reaches the speakers also reaches a meter. */
const meter = () => { const go = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) { const m = (window.__meter ??= this.context.createAnalyser()); m.fftSize = 32768; go.call(this, m); } return go.call(this, to, ...a); }; };
const level = (p) => p.evaluate(() => { const m = window.__meter; if (!m) return 0; const d = new Float32Array(m.fftSize); m.getFloatTimeDomainData(d); return d.reduce((a, x) => Math.max(a, Math.abs(x)), 0); });
async function heard(p) { let top = 0; for (let i = 0; i < 24 && top < 0.01; i++) { await p.waitForTimeout(150); top = Math.max(top, await level(p)); } return top; }
const NOTE = (n) => [n.trackId, n.startTick, n.durationTicks, n.pitch, n.velocity].join();
const sorted = (ns) => ns.map(NOTE).sort().join('|');
const give = (loc, f) => loc.setInputFiles({ name: f.name, mimeType: f.mime, buffer: Buffer.from(f.text) });
const sounds = (j) => j.tracks.map((t) => { const q = j.patches.find((x) => x.id === t.patchId); return `${q.name}:${JSON.stringify(q.portable)}:${JSON.stringify(q.extensions?.['claude.wild-composer']?.recipe ?? null).length}`; }).sort().join('|');

const TOOLS = {
  '01': { path: '', ready: () => window.__studio?.ready === true },
  '02': { path: '02-chord-palette/', ready: () => window.__palette?.ready === true },
  '03': { path: '03-rhythm-stamp/', ready: () => window.__rstore?.ready === true },
  '04': { path: '04-music-collage/', ready: () => window.__collage?.ready === true },
  '05': { path: '05-melody-garden/', ready: () => !!window.__garden },
};
const jobs = [];
for (const [scene, seed] of [['bistro', 41], ['fest', 52], ['isekai', 63]]) {
  const p = { ...L.quick(scene, seed), title: `接收測試 ${L.SCENE_NAMES[scene]}` };
  const m = L.exportMelody(p), s = L.exportSecond(p), h = L.exportHarmony(p), r = L.exportRhythm(p), c = L.exportCollage(p);
  jobs.push([scene, '01', m, melody01], [scene, '01', s, melody01], [scene, '05', m, melody05], [scene, '05', s, melody05], [scene, '02', h, harmony02], [scene, '03', r, rhythm03], [scene, '04', c, project04]);
}

async function melody01(p, f, j, say, again) {
  await give(p.locator('input[type=file]').first(), f); await p.click('.dialog >> text=開成新作品'); await p.waitForTimeout(300);
  const now = () => p.evaluate(() => __studio.project);
  const a = await now();
  say('length, speed and every note arrive', a.lengthTicks === j.lengthTicks && a.tempoBpm === j.tempoBpm && sorted(a.notes) === sorted(j.notes), [a.lengthTicks, a.notes.length, j.notes.length]);
  say('its own sound and key arrive', sounds(a) === sounds(j) && a.assistance.rootPitchClass === j.assistance.rootPitchClass && a.assistance.scaleIntervals.join() === j.assistance.scaleIntervals.join());
  await p.getByRole('button', { name: '播放（空白鍵）' }).click(); const v = await heard(p); say('plays', v > 0.01 && await p.evaluate(() => __studio.playing), v); await p.getByRole('button', { name: '停止並回到開頭' }).click();
  await p.waitForFunction(() => __studio.saveState === 'saved'); await again();
  say('still there after a reload', sorted((await now()).notes) === sorted(j.notes) && (await now()).title === j.title);
  const box = await p.locator('canvas.overlay').boundingBox();
  await p.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.12); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.3, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(200);
  const e = await now(), mine = e.notes.filter((n) => n.sourceStrokeId); await p.waitForFunction(() => __studio.saveState === 'saved'); await again();
  say('a line drawn on it becomes notes and is kept', mine.length > 0 && sorted((await now()).notes) === sorted(e.notes), [mine.length, e.notes.length]);
}
async function melody05(p, f, j, say, again) {
  await p.setInputFiles('input[type=file]', { name: f.name, mimeType: f.mime, buffer: Buffer.from(f.text) }); await p.click('.dialog-actions >> text=種下'); await p.waitForTimeout(300);
  const now = () => p.evaluate(() => ({ len: __garden.store.rev.phrase.len, bpm: __garden.store.rev.bpm, lead: JSON.stringify(__garden.store.rev.lead), notes: __garden.store.rev.phrase.notes }));
  const line = (ns) => ns.map((n) => [n.s ?? n.startTick, n.d ?? n.durationTicks, n.p ?? n.pitch].join()).sort().join('|'), a = await now();
  say('length, speed and every note arrive', a.len === j.lengthTicks && a.bpm === j.tempoBpm && line(a.notes) === line(j.notes), [a.len, a.bpm, a.notes.length, j.notes.length]);
  say('its own sound arrives', a.lead.includes(j.patches[0].name) || a.lead.includes(j.patches[0].extensions['claude.wild-composer'].timbre), a.lead.slice(0, 200));
  await p.click('.play-btn'); const v = await heard(p); say('plays', v > 0.01, v); await p.keyboard.press('Escape'); await p.click('.play-btn'); await p.waitForTimeout(700); await again();
  say('still there after a reload', line((await now()).notes) === line(j.notes));
  const id = await p.evaluate(() => __garden.store.view().phrase.notes[0].id), x = await p.locator(`.vg-stage [data-n="${id}"] .v-body`).boundingBox(), y = x.y + x.height / 2;
  await p.mouse.move(x.x + Math.min(14, x.width * 0.3), y); await p.mouse.down(); await p.mouse.move(x.x + Math.min(14, x.width * 0.3), y - 50, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(700);
  const e = await now(); await again();
  say('a dragged note changes and is kept', line(e.notes) !== line(j.notes) && e.notes.length === j.notes.length && line((await now()).notes) === line(e.notes));
}
async function harmony02(p, f, j, say, again) {
  await p.click('.cp-top [aria-label="匯入"]'); await give(p.locator('.dialog input[type=file]'), f); await p.click('.dialog >> text=開成新作品'); await p.waitForTimeout(400);
  const now = () => p.evaluate(() => ({ p: __palette.project, r: __palette.regions })), a = await now(), want = j.extensions['claude.wild-composer'].harmony.regions;
  say('eight bars, speed and every note arrive', a.p.lengthTicks === 8 * 3840 && a.p.lengthTicks === j.lengthTicks && a.p.tempoBpm === j.tempoBpm && sorted(a.p.notes) === sorted(j.notes), [a.p.notes.length, j.notes.length]);
  say('every part and its sound arrive', sounds(a.p) === sounds(j), a.p.tracks.map((t) => t.name).join());
  say('the chords are regions, not loose notes', a.r.length === want.length && a.r.every((r, i) => r.start === want[i].start && r.dur === want[i].dur && r.root === want[i].root && r.swatch.intervals.join() === want[i].swatch.intervals.join()) && await p.locator('g.strip:not(.is-candidate)').count() === want.length, [a.r.length, want.length]);
  await p.keyboard.press('Space'); const v = await heard(p); say('plays', v > 0.01, v); await p.keyboard.press('Space');
  await p.waitForFunction(() => __palette.saveState === 'saved'); await again();
  say('still there after a reload', sorted((await now()).p.notes) === sorted(j.notes));
  // choose the second chord and put another colour on it
  const id = want[1].id, bb = await p.locator('g.strip').nth(1).boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(200);
  const rest = (o) => { const mine = new Set(o.r.find((r) => r.id === id)?.noteIds ?? []); return sorted(o.p.notes.filter((n) => !mine.has(n.id))); }, before = await now();
  const sel = await p.evaluate(() => __palette.selectedRegion?.id ?? [...(__palette.sel ?? [])][0] ?? null);
  await p.locator('.pchip-face').nth(2).click(); await p.locator('.pchip.is-selected .pchip-act').first().click(); await p.getByRole('button', { name: '採用', exact: true }).click(); await p.waitForTimeout(300);
  const after = await now(), changed = after.r.find((r) => r.start === want[1].start);
  await p.waitForFunction(() => __palette.saveState === 'saved'); await again();
  say('one chord can be swapped; the others stay', changed && sorted(after.p.notes) !== sorted(j.notes) && after.r.length === want.length && rest({ p: after.p, r: after.r.map((r) => (r === changed ? { ...r, id } : r)) }) === rest(before) && sorted((await now()).p.notes) === sorted(after.p.notes), { sel, n: after.r.length });
}
async function rhythm03(p, f, j, say, again) {
  await give(p.locator('input[type=file]').last(), f); await p.waitForSelector('[data-canvas]'); await p.waitForTimeout(300);
  const now = () => p.evaluate(() => ({ len: __rstore.pattern.lengthTicks, bpm: __rstore.work.tempoBpm, wrf: __rhythmTest.toWrf(__rstore.work, __rstore.pattern) }));
  const hits = (d) => d.hits.map((h) => { const v = d.voices.find((x) => x.id === h.voiceId); return [v.extensions?.['claude.wild-composer']?.sound ?? v.role, h.tick, h.velocity].join(); }).sort().join('|'), a = await now();
  say('four bars, speed and every hit arrive', a.len === 4 * 3840 && a.len === j.lengthTicks && a.bpm === j.tempoBpm && a.wrf.hits.length === j.hits.length && a.wrf.hits.map((h) => h.tick).sort().join() === j.hits.map((h) => h.tick).sort().join(), [a.len, a.bpm, a.wrf.hits.length, j.hits.length]);
  const played = await p.evaluate(() => { const s = __rstore; return s.work.voices.filter((v) => s.pattern.hits.some((h) => h.voiceId === v.id)).map((v) => v.sound ?? v.kit ?? v.name); });
  say('the drums keep their sounds', played.length === j.voices.length && (hits(a.wrf) === hits(j) || j.voices.every((v) => played.some((s) => s === v.id || s === v.name))), played);
  await p.click('[data-act=play]'); const v = await heard(p); say('plays', v > 0.01, v); await p.click('[data-act=play]');
  await p.waitForFunction(() => __rstore.saveState === 'saved'); await again();
  const r = await now(); say('still there after a reload', r.wrf.hits.length === j.hits.length && hits(r.wrf) === hits(a.wrf));
  // a new hit in an empty place of the last row
  const at = await p.evaluate(() => { const s = __rstore; for (let i = 1; i < 60; i++) { const t = i * 480; if (!s.pattern.hits.some((h) => Math.abs(h.tick - t) < 300)) return t / s.pattern.lengthTicks; } return 0.012; });
  const box = await p.locator('[data-canvas]').boundingBox(), label = await p.locator('.rs-row-label').first().boundingBox(); let n = 0;
  for (const u of [at, 0.013, 0.03]) { await p.mouse.click(box.x + box.width * u + 2, label.y + label.height / 2); await p.waitForTimeout(150); n = (await now()).wrf.hits.length; if (n !== j.hits.length) break; }
  await p.waitForFunction(() => __rstore.saveState === 'saved'); await again();
  say('a click on the grid edits it and is kept', n !== j.hits.length && (await now()).wrf.hits.length === n, [n, j.hits.length]);
}
async function project04(p, f, j, say, again) {
  await give(p.locator('input[type=file]').first(), f); await p.waitForFunction((t) => __collage.song.title === t, j.song.title);
  const now = () => p.evaluate(() => { const s = __collage.song, m = __collageTest.materialize(s, { forExport: true }); return { len: m.lengthTicks, bpm: m.tempoBpm, secs: s.sections.map((x) => x.title).join(), lanes: s.lanes.map((l) => `${l.name}:${l.role}:${l.gain}:${l.pan}`).join(), fades: s.transitions.length, sounds: [...new Set(m.notes.map((n) => n.patch.name))].sort().join(), drums: m.drums.map((d) => [d.at, d.voice, d.vel, d.gain].join()).join('|'), notes: m.notes.map((n) => [n.laneId, n.start, n.dur, n.pitch, n.velocity, n.gain].join()).sort().join('|'), auto: JSON.stringify(m.lanes.map((l) => l.auto)), bad: __collageTest.validateSong(s) }; });
  const m = L.materialize(j.song, { forExport: true }), a = await now();
  say('thirty-two bars, eight sections, same speed', a.len === 32 * 3840 && a.secs === j.song.sections.map((x) => x.title).join() && a.bpm === j.song.tempoBpm && !a.bad.length, [a.len, a.secs, a.bad]);
  say('every player and note arrives', a.lanes === j.song.lanes.map((l) => `${l.name}:${l.role}:${l.gain}:${l.pan}`).join() && a.notes === m.notes.map((n) => [n.laneId, n.start, n.dur, n.pitch, n.velocity, n.gain].join()).sort().join('|'), a.lanes);
  say('the drums arrive', m.drums.length > 0 && a.drums === m.drums.map((d) => [d.at, d.voice, d.vel, d.gain].join()).join('|'));
  say('sounds, section levels and the ending arrive', a.sounds === [...new Set(m.notes.map((n) => n.patch.name))].sort().join() && a.auto === JSON.stringify(m.lanes.map((l) => l.auto)) && a.fades === j.song.transitions.length, a.sounds);
  const later = p.locator('.dialog >> text=先不要'); if (await later.count()) await later.click();
  await p.locator('[data-act=play]').first().click(); const v = await heard(p); say('plays', v > 0.01 && await p.evaluate(() => __collage.playing), v); await p.locator('[data-act=play]').first().click();
  await p.waitForFunction(() => __collage.saveState === 'saved'); await again();
  const r = await now(); say('still there after a reload', r.notes === a.notes && r.drums === a.drums && r.secs === a.secs);
  // rub one bar of one player out with the brush
  await p.locator('.scard').nth(5).click(); await p.locator('[data-act=sculpt-brush]').click(); let e = r;
  for (let i = 0, n = await p.locator('.scell').count(); i < n && e.notes === r.notes && e.drums === r.drums; i++) { await p.locator('.scell').nth(i).click(); await p.waitForTimeout(60); e = await now(); }
  await p.waitForTimeout(200); await p.waitForFunction(() => __collage.saveState === 'saved'); await again(); const z = await now();
  say('one bar rubbed out stays out, the length stays', (e.notes.length < r.notes.length || e.drums.length < r.drums.length) && z.notes === e.notes && z.drums === e.drums && z.len === r.len);
}

const run = async ([scene, tool, f, how]) => {
  const c = await b.newContext({ viewport: { width: 1366, height: 860 } }), p = await c.newPage(), who = `${tool} ← ${f.name}`, errs = []; p.setDefaultTimeout(9000); p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(meter);
  const T = TOOLS[tool], open = async () => { await p.waitForFunction(T.ready); await p.waitForTimeout(350); };
  try { await p.goto(st.url + T.path); await open(); await how(p, f, JSON.parse(f.text), (what, ok, info) => check(who, what, !!ok, info), async () => { await p.reload(); await open(); }); } catch (e) { check(who, 'the whole visit', false, String(e.message).split('\n').slice(0, 3).join(' ')); if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `fail-${scene}-${tool}.png`) }); }
  if (errs.length) check(who, 'no page errors', false, errs[0]);
  await c.close();
};
const t0 = Date.now(), queue = [...jobs], only = process.env.ONLY; if (only) queue.splice(0, queue.length, ...jobs.filter((j) => only.split(',').includes(j[1])));
await Promise.all(Array.from({ length: 7 }, async () => { for (let j; (j = queue.shift()); ) await run(j); }));
await b.close(); st.close(); rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} PASS, ${fail} FAIL, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(fail ? 1 : 0);
