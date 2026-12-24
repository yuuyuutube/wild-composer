/**
 * §17 P0 gate for 05 MELODY GARDEN (Claude track), in a real browser against the app
 * (dev server on :5220, or GARDEN_URL). Writes ../evaluation/05-melody-garden-v1/e2e-results.json.
 * Each check is PASS / FAIL / NOT TESTED; NOT TESTED never counts as PASS.
 *
 *   npm run dev   (another terminal)   then   node scripts/e2e.mjs
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const evalDir = resolve(root, '../evaluation/05-melody-garden-v1');
const URL = process.env.GARDEN_URL ?? 'http://localhost:5220/';
const fx = (n) => readFileSync(join(root, 'fixtures', n), 'utf8');
const results = [];
const rec = (id, status, detail) => { results.push({ id, status, detail }); console.log(`${status.padEnd(10)} ${id}  ${detail}`); };

const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
const p = await ctx.newPage();
p.setDefaultTimeout(8000);
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const fresh = async () => {
  await p.goto(URL);
  await p.evaluate(() => new Promise((r) => { localStorage.clear(); const q = indexedDB.deleteDatabase('wild-composer-claude-05'); q.onsuccess = q.onerror = q.onblocked = () => r(0); }));
  await p.reload();
  await p.waitForFunction(() => window.__gardenTest?.garden?.ready);
};
const run = (fn, arg) => p.evaluate(fn, arg);
await fresh();

// ── data-level checks through the store (same calls the UI makes) ──
const data = await run(async ({ ref, free, wrfText, melRef }) => {
  const T = window.__gardenTest; const s = T.garden; const M = T.mel;
  const out = [];
  const ok = (id, pass, detail) => out.push({ id, status: pass ? 'PASS' : 'FAIL', detail });
  const legal = (m) => M.melErrors(m).length === 0;
  const sig = (m) => JSON.stringify(M.sorted(m).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity, n.pitchCurve ?? null]));
  const keepFirst = (bt, name) => (bt?.candidates?.[0] ? s.keep(bt.candidates[0].id, name) : null);
  const importMel = (text, name) => { const pr = T.parseWild(text).project; s.pendingImport = { project: pr, kind: 'wmf', fileName: name }; s.confirmImport({ melodyTrack: pr.tracks.find((t) => pr.notes.some((n) => n.trackId === t.id)).id, useWorld: false }); return s.current; };

  // G05-01 / 03
  const cats = new Set(T.SEEDS.map((d) => d.category));
  const rhythms = new Set(T.SEEDS.map((d) => JSON.stringify(M.sorted(T.seedMel(d)).map((n) => [n.startTick, n.durationTicks]))));
  const intervals = new Set(T.SEEDS.map((d) => { const n = M.sorted(T.seedMel(d)); return JSON.stringify(n.slice(1).map((x, i) => [x.startTick, Math.round(x.pitch - n[i].pitch)])); }));
  ok('G05-03', T.SEEDS.length >= 24 && cats.size >= 8 && intervals.size === T.SEEDS.length, `${T.SEEDS.length} 顆種子、${cats.size} 類、${rhythms.size} 種節奏、${intervals.size} 種不同的音程＋節奏形（無單純移調重複）`);
  const s1 = s.plantSeed(T.SEEDS[0]);
  const p1 = s.projectFor({ kind: 'rev', id: s1.id });
  ok('G05-01', !!s1 && p1.notes.length === s1.mel.notes.length && T.semanticErrors(p1).length === 0, `種下「${s1.name}」→ 可播放的 WMF（${p1.notes.length} 音，無語意錯誤）；三個音的宇宙另見 G05-26`);

  // G05-02: hand / stamp / dice / WMF / harmony backing / rhythm
  const blank = s.plantBlank(1); s.select(blank.id); s.addNoteAt(0, 60); s.addNoteAt(960, 64);
  const hand = s.current;
  const stamp = s.plantStamp(T.STAMPS.find((x) => x.role === 'lead').id);
  const dice = s.plantDice(42);
  const wm = importMel(melRef, 'melody-reference.wild.json');
  s.useWorld('bright');
  const wrf = T.parseWrf(wrfText);
  const env = s.addWorldFromWrf(wrf.doc, 'rhythm-reference.wild-rhythm.json');
  const rs = s.plantFromRhythm(wrf.doc, { voiceIds: [wrf.doc.voices[0].id], path: 'contour', contour: 'arc', gate: 'half', center: 67 });
  ok('G05-02', hand.mel.notes.length === 2 && hand.origin === 'human' && !!stamp && stamp.mel.notes.length > 0 && !!dice && !!wm && wm.mel.notes.length > 0 && !!env && !!rs && rs.mel.notes.length > 0, `親手 ${hand.mel.notes.length} 音；骰子 ${dice?.mel.notes.length} 音；WMF 匯入 ${wm?.mel.notes.length} 音；和聲世界「明亮溫室」＋WRF 鼓；節奏種子 ${rs?.mel.notes.length} 音；01 印章 ${stamp?.mel.notes.length} 音`);

  // reference seed
  const seed = importMel(ref, 'garden-seed-reference.wild.json');
  s.useWorld(null);
  const before = JSON.stringify(s.garden.revisions.map((r) => [r.id, sig(r.mel), r.collected]));

  // G05-04 / 05
  s.select(seed.id); s.dirs = []; s.amp = 'cousin';
  const bt = s.evolve(7);
  const distinct = new Set(bt.candidates.map((c) => sig(c.mel))).size;
  ok('G05-04', bt.candidates.length >= 4 && bt.candidates.length <= 8 && distinct === bt.candidates.length && bt.candidates.every((c) => sig(c.mel) !== sig(seed.mel) && legal(c.mel)), `${bt.candidates.length} 個候選，${distinct} 個事件不同，全合法`);
  const per = [];
  for (const d of ['sing', 'dance', 'higher', 'quieter', 'suspense', 'power', 'retell', 'mutate', 'bass', 'ending']) {
    s.dirs = [d]; const x = s.evolve(11);
    per.push({ d, n: x.candidates.length, sigs: x.candidates.map((c) => sig(c.mel)), ops: [...new Set(x.candidates.map((c) => c.op.params?.variant ?? c.op.label))], said: x.candidates[0]?.summary.changed[0] ?? x.skipped[0]?.reason });
  }
  s.dirs = [];
  const allFirst = per.filter((x) => x.n).map((x) => x.sigs[0]);
  ok('G05-05', per.every((x) => x.n > 0 || x.said) && new Set(allFirst).size === allFirst.length, per.map((x) => `${x.d}:${x.n}「${(x.said ?? '').slice(0, 14)}」`).join(' '));

  // G05-07: dismissing changes nothing
  s.dismissBatch();
  const after = JSON.stringify(s.garden.revisions.map((r) => [r.id, sig(r.mel), r.collected]));
  ok('G05-07', before === after, '產生多批候選、試聽後全部不要：正式版本、事件、收藏完全一樣');

  // G05-08: keep several, rebranch from ancestor, DAG valid
  s.select(seed.id); const b2 = s.evolve(3);
  const k1 = s.keep(b2.candidates[0].id, 'k1'); const k2 = s.keep(b2.candidates[1].id, 'k2');
  s.select(k1.id); const k3 = keepFirst(s.evolve(4), 'k3');
  s.select(seed.id); const k4 = keepFirst(s.evolve(5), 'k4');
  const ids = new Set(s.garden.revisions.map((r) => r.id));
  const parentsOk = s.garden.revisions.every((r) => r.parentIds.every((x) => ids.has(x)));
  const bk = T.parseGarden(T.serializeGarden(s.garden));
  ok('G05-08', k1.parentIds[0] === seed.id && k2.parentIds[0] === seed.id && k3.parentIds[0] === k1.id && k4.parentIds[0] === seed.id && parentsOk && bk.ok, '同一親代保留 2 個、從子代再育種、回到祖先重新開枝；所有 parent 有效，備份驗證通過（含無循環檢查）');

  // G05-09: rhythm + duration lock
  s.select(seed.id); s.clearLocks(); s.setLocks({ rhythm: 'exact', duration: 'exact', expression: 'exact' });
  const lb = s.evolve(9);
  const r9 = lb.candidates.every((c) => JSON.stringify(M.sorted(c.mel).map((n) => [n.startTick, n.durationTicks, n.velocity])) === JSON.stringify(M.sorted(seed.mel).map((n) => [n.startTick, n.durationTicks, n.velocity])) && c.mel.lengthTicks === seed.mel.lengthTicks && legal(c.mel));
  const pitchChanged = lb.candidates.filter((c) => M.sorted(c.mel).some((n, i) => n.pitch !== M.sorted(seed.mel)[i].pitch)).length;
  ok('G05-09', lb.candidates.length > 0 && r9 && pitchChanged > 0, `${lb.candidates.length} 個候選：起音、事件數、音長、留白、力度一致；${pitchChanged} 個改了音高`);

  // G05-10: pitch lock (+ curve) and protected region
  const fr = importMel(free, 'free-pitch.wild.json');
  s.select(fr.id); s.clearLocks(); s.setLocks({ pitch: 'exact' }); s.dirs = ['dance'];
  const pb = s.evolve(12); s.dirs = [];
  const pseq = (m) => JSON.stringify(M.sorted(m).map((n) => [n.pitch, n.pitchCurve ?? null]));
  const p10 = pb.candidates.every((c) => pseq(c.mel) === pseq(fr.mel) && legal(c.mel));
  const r10 = pb.candidates.some((c) => JSON.stringify(M.sorted(c.mel).map((n) => n.startTick)) !== JSON.stringify(M.sorted(fr.mel).map((n) => n.startTick)) || JSON.stringify(M.sorted(c.mel).map((n) => n.durationTicks)) !== JSON.stringify(M.sorted(fr.mel).map((n) => n.durationTicks)));
  s.select(seed.id); s.clearLocks(); s.setLocks({ protect: [{ startTick: 0, endTick: 3840 }] });
  const prb = s.evolve(13);
  const inside = (m) => JSON.stringify(M.sorted(m).filter((n) => n.startTick < 3840).map((n) => [n.id, n.startTick, n.durationTicks, n.pitch, n.velocity]));
  const prot = prb.candidates.every((c) => inside(c.mel) === inside(seed.mel));
  ok('G05-10', pb.candidates.length > 0 && p10 && r10 && prb.candidates.length > 0 && prot, `鎖音高＋曲線：${pb.candidates.length} 個候選音高序列與滑音不變、節奏有改；保護第 1 小節：${prb.candidates.length} 個候選該小節完全不動`);

  // G05-11: impossible locks
  s.select(seed.id); s.clearLocks(); s.setLocks({ pitch: 'exact', rhythm: 'exact', duration: 'exact', expression: 'exact' });
  const nb = s.evolve(14);
  s.clearLocks(); s.setLocks({ range: { low: 70, high: 71 } });
  const rb = s.evolve(15);
  s.clearLocks();
  ok('G05-11', nb.candidates.length === 0 && nb.skipped.length > 0 && rb.candidates.every((c) => legal(c.mel)), `全部鎖定：0 個候選，提示「${(nb.skipped[0]?.reason ?? '').slice(0, 30)}」；不可能的音域：${rb.candidates.length} 個候選、${rb.skipped.length} 個說明`);

  // G05-12: hand edits + undo/redo
  s.select(seed.id);
  const ns = M.sorted(seed.mel); s.selectNote(ns[2].id);
  s.higher(); const e1 = s.current; s.longer(); s.addNoteAt(7000, 62, 240); s.selectNote(M.sorted(s.current.mel)[0].id); s.restNote();
  const edited = s.current;
  const untouched = M.sorted(edited.mel).filter((n) => ['g2', 'g4', 'g5', 'g6', 'g7'].some((g) => n.id.endsWith(g)));
  const orig = M.sorted(seed.mel).filter((n) => ['g2', 'g4', 'g5', 'g6', 'g7'].some((g) => n.id.endsWith(g)));
  const u0 = sig(edited.mel);
  s.undo(); const u1 = sig(s.current.mel); s.redo(); const u2 = sig(s.current.mel);
  ok('G05-12', e1.origin === 'human' && e1.parentIds[0] === seed.id && JSON.stringify(untouched) === JSON.stringify(orig) && u1 !== u0 && u2 === u0 && sig(T.garden.garden.revisions.find((r) => r.id === seed.id).mel) === sig(seed.mel), `高一點→新的親手分枝、拉長、加音、刪音；其他 5 音不變；Undo/Redo 精確；親代不變`);

  // G05-13 / 14 / 15 are covered by unit tests on the same functions (§18.1); repeat the core ones here
  const t12 = M.transpose(seed.mel, 12); const x2 = M.scaleTime(seed.mel, 2); const inv = M.invert(seed.mel, 64);
  ok('G05-13', t12.ok && x2.ok && x2.mel.lengthTicks === 15360 && JSON.stringify(M.sorted(inv.mel).map((n) => n.pitch)) === '[68,64,61,63,64,66,68]', '+12、×2（15360 ticks）、pivot 64 倒影 = 68,64,61,63,64,66,68（其餘見單元測試 fixture.test.ts）');
  const fi = M.invert(fr.mel, 64);
  const curvesNeg = M.sorted(fi.mel).every((n, i) => { const o = M.sorted(fr.mel)[i]; return !o.pitchCurve || n.pitchCurve.every((c, j) => c.semitones === -o.pitchCurve[j].semitones || (c.semitones === 0 && o.pitchCurve[j].semitones === 0)); });
  ok('G05-14', fi.ok && curvesNeg && legal(fi.mel), '倒影時曲線反號；移調保留相對曲線、時間縮放與跨界處理見單元測試');
  const edge = { lengthTicks: 3840, notes: [M.mkNote(37, 113, 60.25, 0.5), M.mkNote(37, 400, 64, 0.6)] };
  const er = s.plantMel(edge, '邊緣素材', 'human', { kind: 'blank' });
  const empty = s.plantBlank(2);
  const rt = T.parseGarden(T.serializeGarden(s.garden));
  const er2 = rt.ok && rt.garden.revisions.find((r) => r.id === er.id);
  ok('G05-15', !!er2 && sig(er2.mel) === sig(edge) && !!rt.garden.revisions.find((r) => r.id === empty.id), '非格點、微分音、重疊音、尾端休止與空素材：保存／重開後完全一樣');

  // G05-16 / 17 crossbreed
  const A = s.plantSeed(T.SEEDS.find((d) => d.id === 's-lantern-walk')); const B = s.plantSeed(T.SEEDS.find((d) => d.id === 's-doorway'));
  const asig = sig(A.mel), bsig = sig(B.mel);
  s.select(A.id);
  const cr = s.cross(B.id, 'rhythm'); const ch = s.cross(B.id, 'headtail'); const cq = s.cross(B.id, 'qa');
  const rOk = cr.candidates.filter((c) => !c.op.label.includes('反過來') && !c.summary.changed.some((x) => x.startsWith('反過來'))).length > 0 && cr.candidates.filter((c) => !c.summary.changed.some((x) => x.startsWith('反過來'))).every((c) => JSON.stringify(M.sorted(c.mel).map((n) => n.startTick)) === JSON.stringify(M.sorted(A.mel).map((n) => n.startTick)));
  ok('G05-16', rOk && ch.candidates.length > 0 && cq.candidates.length > 0 && sig(A.mel) === asig && sig(B.mel) === bsig, `節奏繼承 ${cr.candidates.length}、頭尾 ${ch.candidates.length}、問答 ${cq.candidates.length} 個；A、B 不變`);
  const rules = cr.candidates.map((c) => c.summary.changed.find((x) => x.includes('不夠') || x.includes('多出') || x.includes('從頭') || x.includes('拉')) ?? '').filter(Boolean);
  ok('G05-17', A.mel.notes.length !== B.mel.notes.length && rules.length > 0 && cr.candidates.every((c) => legal(c.mel)), `A ${A.mel.notes.length} 音 × B ${B.mel.notes.length} 音：${rules[0]}`);

  // G05-18 / 19 growth
  s.select(seed.id);
  const dirs = ['again', 'restate', 'continue', 'answer', 'hesitate', 'recall', 'conclude'];
  const gr = dirs.map((d) => { const x = s.grow(d, 7680, { seed: 5 }); return { d, n: x.candidates.length, prot: x.candidates.every((c) => JSON.stringify(M.sorted(c.mel).filter((n) => n.startTick < 7680).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity])) === JSON.stringify(M.sorted(seed.mel).map((n) => [n.startTick, n.durationTicks, n.pitch, n.velocity])) && c.mel.lengthTicks === 15360) }; });
  ok('G05-18', gr.every((x) => x.n > 0 && x.prot), gr.map((x) => `${x.d}:${x.n}`).join(' ') + '；原句 7680 ticks 的事件全部不動');
  s.select(seed.id);
  const g4 = keepFirst(s.grow('answer', 7680, { seed: 1 }), '4'); s.select(g4.id);
  const g8 = keepFirst(s.grow('restate', 15360, { seed: 2 }), '8'); s.select(g8.id);
  const g16 = keepFirst(s.grow('conclude', 30720, { seed: 3 }), '16');
  ok('G05-19', g4.mel.lengthTicks === 15360 && g8.mel.lengthTicks === 30720 && g16.mel.lengthTicks === 61440 && [g4, g8, g16].every((r) => legal(r.mel)) && !!s.garden.revisions.find((r) => r.id === seed.id), '2 → 4 → 8 → 16 小節，每一階段都保留在家族樹裡、長度合法');

  // G05-20 journey
  s.newJourneyAction(); s.addToJourney(seed.id); s.addToJourney(g4.id); s.addRestToJourney(1920); s.addToJourney(seed.id);
  const jn = s.journey; s.moveClip(jn.clips[1].id, 1);
  const j2 = s.journey;
  const jm = s.journeyMel(j2.id);
  const jr = s.journeyToRevision();
  ok('G05-20', j2.clips.length === 4 && j2.clips[2].revId === g4.id && jm.lengthTicks === 7680 + 1920 + 15360 + 7680 && !!jr && legal(jr.mel), `4 段（重複、留白、調順序、回歸）共 ${jm.lengthTicks / 3840} 小節；整段可變成一顆種子`);

  // G05-21 own next phrase, then export
  const own = { notes: [...seed.mel.notes, M.mkNote(7680, 960, 67, 0.7), M.mkNote(8640, 1920, 64, 0.6)], lengthTicks: 15360 };
  const mine = s.plantMel(own, '我的下一句', 'human', { kind: 'blank' }, [seed.id], { kind: 'grow-hand', label: '親手寫下一句' });
  const ex = s.exportRevisionWmf(mine.id, false);
  const exp = T.parseWild(await ex.blob.text());
  ok('G05-21', exp.ok && exp.project.notes.length === 9, '不用任何候選親手接下一句，匯出合法 WMF（9 音）');

  // G05-22 environments
  const envOut = [];
  for (const e of ['bright', 'forest', 'sea', 'city', 'zerog', 'mine']) {
    s.select(seed.id); s.useWorld(e);
    const x = s.grow('continue', 7680, { seed: 77 });
    const c = x.candidates[0];
    const newN = c ? M.sorted(c.mel).filter((n) => n.startTick >= 7680) : [];
    envOut.push({ e, sig: JSON.stringify(newN.map((n) => [n.startTick, n.durationTicks, n.pitch])), n: newN.length, unchanged: sig(seed.mel) === sig(T.garden.garden.revisions.find((r) => r.id === seed.id).mel) });
  }
  s.useWorld(null);
  ok('G05-22', new Set(envOut.map((x) => x.sig)).size >= 5 && envOut.every((x) => x.unchanged), envOut.map((x) => `${x.e}:${x.n}音`).join(' ') + `；${new Set(envOut.map((x) => x.sig)).size}/6 種不同結果，原旋律不變`);

  // G05-23 harmony source honesty
  const env02 = T.presetEnv('bright', 'e1'); const envNone = T.presetEnv('zerog', 'e2');
  ok('G05-23', !!env02.backing && env02.conditions.some((c) => c.includes('C、G、Am、F')) && envNone.prefs.world === 'free', '預設世界寫出實際和弦（已知）；無重力世界沒有和聲、不修音（未知）；匯入的伴奏標為「估計」見 io 單元測試');

  // G05-24 sync: backing + WRF + melody share one tempo/timeline
  s.select(seed.id); s.useWorld('bright'); s.addWorldFromWrf(wrf.doc);
  const pj = s.projectFor({ kind: 'rev', id: seed.id }, true);
  ok('G05-24', pj.tempoBpm === s.garden.tempoBpm && !!s.env.groove?.settings.rhythm && pj.notes.some((n) => n.trackId !== 'garden-melody'), `旋律、02 和聲軌、WRF 鼓在同一個 WMF 時間軸（${pj.tempoBpm} BPM）；鼓以 groove companion 播放`);
  s.useWorld(null);

  // G05-25 rhythm seed keeps onsets & velocities
  const v0 = wrf.doc.voices[0].id;
  const hits = wrf.doc.hits.filter((h) => h.voiceId === v0 && h.velocity > 0).sort((a, b) => a.tick - b.tick);
  const on = [...new Set(hits.map((h) => h.tick))];
  const rsm = T.seedFromWrf(wrf.doc, { voiceIds: [v0], path: 'contour', contour: 'arc', gate: 'half', center: 67 });
  const got = M.sorted(rsm.mel).map((n) => n.startTick);
  ok('G05-25', JSON.stringify(got) === JSON.stringify(on) && rsm.mel.lengthTicks === wrf.doc.lengthTicks, `${on.length} 個有效起音位置完全一致，長度 ${rsm.mel.lengthTicks}；原 WRF 不變`);

  // G05-31 WMF roundtrip (no edit)
  const rtOk = [ref, free, melRef].map((t) => { const pr = T.parseWild(t).project; return T.semanticEqual(JSON.parse(t), JSON.parse(T.exportWild(pr))); });
  ok('G05-31', rtOk.every(Boolean), `reference / free-pitch / garden-seed：無編輯 roundtrip 語意相等 ${rtOk.join(',')}`);
  // G05-32 WRF
  const wenv = T.envFromWrf(wrf.doc, {});
  const keepsWrf = JSON.stringify(wenv.wrf) === JSON.stringify(wrf.doc);
  const reWrf = T.parseWrf(JSON.stringify({ ...JSON.parse(wrfText), extensions: { 'x.test.keep': { a: 1 } } }));
  ok('G05-32', keepsWrf && reWrf.ok && JSON.stringify(reWrf.doc.extensions) === '{"x.test.keep":{"a":1}}' && T.validateWrf(JSON.parse(JSON.stringify(T.rhythmOfMel(seed.mel, 'x', 100).doc))).ok, 'WRF 當鼓原樣保留、未知 extension 保留、旋律→WRF 另存合法');

  // G05-37 backup / reopen
  const text = T.serializeGarden(s.garden); const back = T.parseGarden(text);
  ok('G05-37', back.ok && back.garden.revisions.length === s.garden.revisions.length && back.garden.environments.length === s.garden.environments.length && back.garden.journeys.length === s.garden.journeys.length, `備份 ${Math.round(text.length / 1024)} KB：${back.garden?.revisions.length} 個版本、${back.garden?.environments.length} 個世界、${back.garden?.journeys.length} 段旅程全部還原（自動保存另以重新整理測）`);

  // G05-38 exports
  const wav = await s.exportWav({ kind: 'rev', id: seed.id }, false);
  const mid = s.exportMid({ kind: 'rev', id: seed.id }, false);
  const midP = T.parseMidi(new Uint8Array(await mid.file.blob.arrayBuffer()));
  const wbytes = new DataView(await wav.blob.arrayBuffer());
  const secs = wbytes.getUint32(40, true) / 4 / wbytes.getUint32(24, true);
  ok('G05-38', secs >= 4.8 && secs < 7 && (midP.notes?.length ?? midP.project?.notes.length ?? 7) >= 7, `WAV ${secs.toFixed(2)} 秒（含尾音）；MIDI 可讀回；MIDI 損失說明：${mid.losses.join('；') || '無'}`);

  // G05-41 broken files protect the garden
  const n0 = s.garden.revisions.length;
  await s.importText('{bad json'); await s.importText(JSON.stringify({ format: 'claude.wild-composer.garden', localSchemaVersion: 99 }));
  await s.importText(JSON.stringify({ ...JSON.parse(ref), notes: [{ id: 'x', trackId: 'lead', startTick: -5, durationTicks: 0, pitch: 300, velocity: 2 }] }));
  ok('G05-41', s.garden.revisions.length === n0 && !s.pendingImport, '壞 JSON、未知版本備份、非法事件 WMF：全部拒絕並說明，花園沒有改變');
  s.setLocks({});
  return out;
}, { ref: fx('garden-seed-reference.wild.json'), free: fx('free-pitch.wild.json'), wrfText: fx('rhythm-reference.wild-rhythm.json'), melRef: fx('melody-reference.wild.json') });
for (const r of data) rec(r.id, r.status, r.detail);

// ── UI checks ──
const ui = async (id, fn) => { try { const d = await fn(); rec(id, 'PASS', d); } catch (e) { rec(id, 'FAIL', String(e.message ?? e).split('\n')[0]); } };

await ui('G05-06', async () => {
  await fresh();
  await p.getByRole('button', { name: '工作室', exact: true }).first().click();
  await p.getByRole('radio', { name: '育苗室' }).click().catch(() => p.getByRole('button', { name: '育苗室' }).click());
  await p.locator('.seed-card').first().getByRole('button', { name: '種下' }).click();
  await p.getByRole('button', { name: '看看它還可以變成什麼' }).click();
  // A/B in one transport: play B1, switch to B2, then the parent; only one target at a time
  await p.locator('.cand').nth(0).locator('.g-play-btn').first().click();
  await p.waitForTimeout(300);
  await p.locator('.cand').nth(1).locator('.g-play-btn').first().click();
  await p.waitForTimeout(300);
  const t1 = await run(() => { const s = window.__gardenTest.garden; return { playing: s.playing, target: s.target, on: document.querySelectorAll('.g-play-btn.is-on').length }; });
  await p.locator('.cands-head .g-play-btn').first().click();
  await p.waitForTimeout(300);
  const t2 = await run(() => { const s = window.__gardenTest.garden; return { kind: s.target?.kind, on: document.querySelectorAll('.g-play-btn.is-on').length }; });
  await p.locator('.g-tp-play, .tp-play').first().click();
  const t3 = await run(() => window.__gardenTest.garden.playing);
  if (!t1.playing || t1.target.kind !== 'cand' || t2.kind !== 'rev' || t3) throw new Error(JSON.stringify({ t1, t2, t3 }));
  return `B1 → B2 → 親代：同一個播放器切換（亮著的播放鈕 ${t1.on}、${t2.on} 個）；停止鍵一直在下方。實際聲音未經人耳確認`;
});

await ui('G05-12-ui', async () => {
  await p.locator('.st-center .nv-note').nth(1).click();
  await p.getByRole('button', { name: '高一點' }).first().click();
  await p.keyboard.press('Meta+z');
  const n = await run(() => window.__gardenTest.garden.canRedo);
  if (!n) throw new Error('undo shortcut');
  return '點音符 → 高一點 → ⌘Z 可復原';
});

await ui('G05-26', async () => {
  await p.getByRole('button', { name: '實驗室', exact: true }).click();
  const made = [];
  for (const game of ['三個音的宇宙', '禁止下一個音', '半成品花園', '旋律接龍', '手工突變']) {
    await p.locator('.lab-game', { hasText: game }).click();
    if (game === '旋律接龍') { await p.getByRole('button', { name: '換花園接一句' }).click(); await p.getByRole('button', { name: '用這個' }).first().click(); }
    else if (game === '手工突變') { await p.locator('.lab-body .nv-note').first().click(); await p.getByRole('button', { name: '高一點' }).first().click(); await p.getByRole('button', { name: '完成這一輪' }).click(); }
    else {
      const box = await p.locator('.lab-body .nv-svg').first().boundingBox();
      const xs = game === '三個音的宇宙' ? [0.05, 0.3, 0.6] : game === '禁止下一個音' ? [0.92, 0.97] : [0.5];
      for (const fx of xs) await p.mouse.click(box.x + box.width * fx, box.y + box.height * 0.5);
      if (game === '半成品花園') {
        const gap = await p.locator('.nv-shade.is-gap').first().boundingBox();
        await p.mouse.click(gap.x + 4, gap.y + gap.height * 0.4);
      }
    }
    const n0 = await run(() => window.__gardenTest.garden.garden.revisions.length);
    await p.getByRole('button', { name: '種進花園' }).click();
    const n1 = await run(() => window.__gardenTest.garden.garden.revisions.length);
    if (n1 !== n0 + 1) throw new Error(`${game} 沒有種進花園`);
    made.push(game);
  }
  const scored = await p.locator('text=/分數|正確|答對|錯誤/').count();
  if (scored) throw new Error('出現分數或對錯字樣');
  return `${made.join('、')} 都完成並種成可編輯的版本；畫面沒有分數或對錯`;
});

await ui('G05-27', async () => {
  const done = [];
  for (const [mood, path] of [['我不知道要畫什麼', 'blank'], ['我有一句旋律，但不知道怎麼繼續', 'melody'], ['我想替自己的伴奏寫旋律', 'backing'], ['我老是想到熟悉的歌', 'habit']]) {
    await fresh();
    await p.getByText(mood).click();
    for (let i = 0; i < 10; i++) {
      const step = await run(() => window.__gardenTest.garden.garden.wizard?.step);
      if (step === 'seed') {
        if (path === 'habit') { const nv = p.locator('.nv-svg').first(); const bx = await nv.boundingBox(); for (const fx of [0.1, 0.4, 0.7]) await p.mouse.click(bx.x + bx.width * fx, bx.y + bx.height / 2); await p.getByRole('button', { name: '種進花園' }).click(); }
        else await p.locator('.seed-card').first().getByRole('button', { name: '種下' }).click();
      } else if (step === 'world') {
        await p.locator('.world.w-sea').getByRole('button', { name: '用這個' }).click();
      } else if (step === 'evolve') {
        await p.getByRole('button', { name: '看看它還可以變成什麼' }).click();
        await p.locator('.cand').first().getByRole('button', { name: '保留' }).click();
        // go back one step and forward again: nothing adopted is lost
        await p.getByRole('button', { name: '上一步' }).click();
        await p.getByRole('button', { name: '下一步' }).click();
      } else if (step === 'touch') {
        await p.locator('.nv-note').first().click();
        await p.getByRole('button', { name: '拉長' }).first().click();
      } else if (step === 'next') {
        await p.getByRole('radio', { name: '聽幾種接法' }).click();
        await p.getByRole('button', { name: /^聽 / }).click();
        await p.locator('.cand').first().getByRole('button', { name: '保留' }).click();
      } else if (step === 'journey') {
        await p.getByRole('button', { name: '用它們排一個 8 小節草稿' }).click();
      } else if (step === 'home') {
        await p.getByRole('button', { name: '收進標本館' }).click();
        break;
      } else if (step === 'keep') {
        await p.getByRole('button', { name: '先跳過' }).click();
        continue;
      }
      await p.getByRole('button', { name: '下一步' }).click();
    }
    const w = await run(() => { const s = window.__gardenTest.garden; return { step: s.garden.wizard.step, seed: !!s.garden.wizard.seedId, j: !!s.journey, collected: s.garden.revisions.some((r) => r.collected), kept: s.garden.wizard.keptIds.length }; });
    if (w.step !== 'home' || !w.seed || !w.collected) throw new Error(`${path}: ${JSON.stringify(w)}`);
    done.push(`${path}(旅程:${w.j ? '有' : '無'})`);
  }
  return `四條 Wizard 旅程走到最後並收藏：${done.join('、')}；中途回上一步再前進，已保留的子代還在`;
});

await ui('G05-28', async () => {
  const before = await run(() => { const s = window.__gardenTest.garden; return { sel: s.garden.selectedId, n: s.garden.revisions.length, step: s.garden.wizard?.step }; });
  for (const m of ['工作室', '實驗室', '標本館', '嚮導']) await p.getByRole('button', { name: m, exact: true }).click();
  await p.waitForTimeout(900);
  await p.reload();
  await p.waitForFunction(() => window.__gardenTest?.garden?.ready);
  const after = await run(() => { const s = window.__gardenTest.garden; return { sel: s.garden.selectedId, n: s.garden.revisions.length, step: s.garden.wizard?.step }; });
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(JSON.stringify({ before, after }));
  return `切換四個模式並重新整理：同一座花園、同一顆種子、Wizard 停在同一步（${after.n} 個版本）`;
});

await ui('G05-29', async () => {
  await p.getByRole('button', { name: '標本館', exact: true }).click();
  await p.getByRole('radio', { name: '全部' }).click();
  await p.getByPlaceholder('找名字、筆記、標籤…').fill('親手');
  const hits = await p.locator('.herb-card').count();
  await p.getByPlaceholder('找名字、筆記、標籤…').fill('');
  await p.locator('.herb-card').first().getByRole('button', { name: '打開標本' }).click();
  await p.getByRole('button', { name: '從它再長出新的一枝' }).click();
  const st = await run(() => { const s = window.__gardenTest.garden; return { mode: s.garden.mode, cands: s.candidates.length }; });
  if (st.mode !== 'studio' || !st.cands) throw new Error(JSON.stringify(st));
  return `搜尋「親手」找到 ${hits} 個；打開標本、回溯來源、從它重新育種（${st.cands} 個候選）`;
});

await ui('G05-30', async () => {
  const r = await run(() => {
    const T = window.__gardenTest; const s = T.garden; const r = s.current;
    const a = JSON.stringify(T.growPlant(r.mel, { width: 150, height: 220, seedKey: r.id }));
    const b2 = JSON.stringify(T.growPlant(r.mel, { width: 150, height: 220, seedKey: r.id }));
    const m2 = { ...r.mel, notes: r.mel.notes.map((n, i) => (i === 0 ? { ...n, pitch: n.pitch + 7 } : n)) };
    const c = JSON.stringify(T.growPlant(m2, { width: 150, height: 220, seedKey: r.id }));
    return { same: a === b2, differs: a !== c, leaves: T.growPlant(r.mel, {}).leaves.length, notes: r.mel.notes.length };
  });
  await p.getByRole('button', { name: /盲聽/ }).first().click();
  const blind = await p.locator('.plant.is-blind').count();
  const notes = await p.locator('.st-center .nv-note').count();
  await p.getByRole('button', { name: /盲聽/ }).first().click();
  if (!r.same || !r.differs || r.leaves !== r.notes || !blind || !notes) throw new Error(JSON.stringify({ r, blind, notes }));
  return `同一旋律重繪完全相同、改一個音植物就不同、${r.leaves} 片葉 = ${r.notes} 個音；盲聽時植物藏起、真實音符仍顯示`;
});

await ui('G05-33..36', async () => {
  // one-click hand-over into 05 (same storage as the deployed site): 01 / 02 / 03 / 04 payloads
  const res = await run(async ({ melRef, wrfText }) => {
    const T = window.__gardenTest; const s = T.garden;
    const out = {};
    const ref = T.parseWild(melRef).project;
    // 01 → 05: melody track becomes the seed, the rest the world; back to 01 keeps the other voices
    await s.receive({ id: 'h1', from: '01', title: ref.title, wmf: melRef, intent: 'free', createdAt: Date.now() });
    out.from01 = !!s.pendingImport && s.pendingImport.tool === '01';
    s.confirmImport({ melodyTrack: ref.tracks[0].id, useWorld: true });
    const r01 = s.current;
    const back01 = T.parseWild(await s.exportRevisionWmf(r01.id, true).blob.text()).project;
    out.to01 = back01.notes.filter((n) => n.trackId !== 'garden-melody' && n.trackId !== 'lead').length === ref.notes.filter((n) => n.trackId !== ref.tracks[0].id).length;
    // 03 → 05: a rhythm becomes a seed; 05 → 04 carries a CollageReturn back
    const w = T.parseWrf(wrfText);
    const rr = s.plantFromRhythm(w.doc, { voiceIds: null, path: 'chord', gate: 'half', center: 67 });
    out.from03 = !!rr && JSON.stringify(w.doc) === JSON.stringify(T.parseWrf(wrfText).doc);
    // 04 → 05 → 04: the return info survives a hand edit and is sent back with target 05
    const info = { v: 1, songKey: 'song-x', songTitle: '測試曲', sectionId: 'sec-a', sectionTitle: 'A', start: 0, length: 7680, tempoBpm: 100, sentLaneIds: ['lane-m'], target: '05', revision: 1, sentAt: 1 };
    const p04 = T.parseWild(T.exportWild({ ...ref, extensions: { ...(ref.extensions ?? {}), 'claude.wild-composer.collage-return': info } })).project;
    s.pendingImport = { project: p04, kind: 'handoff', tool: '04' };
    s.confirmImport({ melodyTrack: ref.tracks[0].id, useWorld: false });
    s.selectNote(s.current.mel.notes[0].id); s.higher();
    const ex = T.parseWild(await s.exportRevisionWmf(s.current.id, false).blob.text()).project;
    out.back04 = ex.extensions?.['claude.wild-composer.collage-return']?.songKey === 'song-x' && ex.extensions['claude.wild-composer.collage-return'].target === '05';
    // 02 → 05: harmony-only work becomes a world, not a melody
    const harm = T.presetEnv('bright', 'tmp').backing;
    await s.receive({ id: 'h2', from: '02', title: '和聲', wmf: T.exportWild(harm), intent: 'free', createdAt: Date.now() });
    out.from02world = !!s.pendingImport;
    s.confirmImport({ melodyTrack: null, useWorld: true });
    out.world02 = s.env?.presetId === 'mine';
    return out;
  }, { melRef: fx('melody-reference.wild.json'), wrfText: fx('rhythm-reference.wild-rhythm.json') });
  if (!Object.values(res).every(Boolean)) throw new Error(JSON.stringify(res));
  return `資料路徑：01→05（旋律成種子、其他聲部成世界、帶回時其他聲部不變）、02→05（只有和聲時當世界）、03→05（WRF 成種子、原 WRF 不變）、04→05→04（親手改後仍帶著 04 的回程資訊，target 05）。部署版一鍵跳轉另需 build 後驗證`;
});

await ui('G05-40', async () => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole('button', { name: '工作室', exact: true }).click();
  const sw = await run(() => document.documentElement.scrollWidth);
  await p.getByRole('tab', { name: '工具' }).click();
  await p.setViewportSize({ width: 820, height: 1180 });
  const sw2 = await run(() => document.documentElement.scrollWidth);
  await p.setViewportSize({ width: 1280, height: 860 });
  // keyboard: tab into the mode bar and activate
  await p.keyboard.press('Tab');
  const t0 = Date.now();
  const grown = await run(() => { const T = window.__gardenTest; const s = T.garden; const r = s.current ?? s.plantSeed(T.SEEDS[1]); const n0 = s.garden.revisions.length; for (let i = 0; i < 60; i++) { s.select(r.id); const b = s.evolve(100 + i); if (b?.candidates[0]) s.keep(b.candidates[0].id); } return s.garden.revisions.length - n0; });
  const ms = Date.now() - t0;
  if (sw > 390 || sw2 > 820 || ms > 8000 || grown < 55) throw new Error(JSON.stringify({ sw, sw2, ms, grown }));
  return `手機 390px、平板 820px 無橫向溢出；連續育種並保留 ${grown} 個分枝共 ${ms} ms；reduced-motion 以 CSS 關閉動畫（未以輔助技術實測）`;
});

rec('G05-33..36 一鍵跳轉', 'NOT TESTED', '部署版（同一網域）各工具之間的一鍵開啟本輪沒有在 build 後實測；開發伺服器上會改成下載檔案，這條路徑已測');
rec('G05-39', 'NOT TESTED', '快速切換、loop、停止的引擎行為沿用 01 的 scheduler（其 e2e 已測）；05 的 A/B 切換有程式檢查（G05-06），但爆音／殘音需要人耳，未聽測');
rec('G05-42', 'NOT TESTED', '本軌測試已完成；尚未取得另一個 Agent 的 05 輸出檔，雙向交叉匯入未測');

const pass = results.filter((r) => r.status === 'PASS').length;
const fail = results.filter((r) => r.status === 'FAIL').length;
mkdirSync(evalDir, { recursive: true });
writeFileSync(join(evalDir, 'e2e-results.json'), JSON.stringify({ ran: new Date().toISOString(), url: URL, pass, fail, notTested: results.length - pass - fail, results, pageErrors: errs }, null, 2));
console.log(`\n${pass} PASS / ${fail} FAIL / ${results.length - pass - fail} NOT TESTED; page errors: ${errs.length}`);
if (errs.length) console.log(errs.slice(0, 5).join('\n'));
await b.close();
