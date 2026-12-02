/**
 * Dev-only evaluation page (eval.html). Renders through the same audio code the
 * app uses (OfflineAudioContext) and writes real files into
 * ../evaluation/02-chord-palette via the dev server. Never part of the build.
 *
 *   ?task=all      → every listening file + manifest.json + manifest.md
 *   ?task=levels   → chord loudness per harmony timbre (calibration)
 */
import { bufferChannels, renderProject, safetyScale, EXPORT_MASTER, REVERB_TAIL } from '@core/audio/render';
import { HARMONY_TIMBRES, patchFromTimbre, recipeOf } from '@core/audio/patches';
import { DEFAULT_GROOVE } from '@core/domain/grooves';
import type { Project } from '@core/domain/types';
import { audioStats, decodeWav, encodeWav } from '@core/storage/wav';
import { exportWild, parseWild, semanticEqual } from '@core/storage/wmf';
import { harmonyOf, refTrackIds } from '@core/harmony/model';
import { harmonyOnly, regionsOf } from '../app/ops';
import { describe, freePitch, freePitchHarmony, originals, performanceSet, reference, story, STORIES, voicingSet, wizardSet } from './assets';
import { aSet, bSet, chordLine, cSet, dSet, eSet, fSet, nodeWork } from './phase21';
import { buildPiece, packMaterials, pieceDefs, type PackItem } from './library01';

const log = (s: string) => { const el = document.getElementById('log')!; el.textContent += s + '\n'; };

async function write(path: string, data: Uint8Array | string) {
  const body = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const r = await fetch(`/__eval/write?path=${encodeURIComponent(path)}`, { method: 'POST', body: body.slice().buffer as ArrayBuffer });
  if (!r.ok) throw new Error(`write ${path}: ${r.status}`);
}

interface WavInfo { sampleRate: number; channels: number; bits: number; seconds: number; peakDb: number; rmsDb: number; nonFinite: number; safetyScale: number }

async function renderWav(p: Project, opts: { portable?: boolean; trackIds?: string[]; drums?: boolean } = {}): Promise<{ bytes: Uint8Array; info: WavInfo }> {
  const buf = await renderProject(p, {
    portable: !!opts.portable,
    trackIds: new Set(opts.trackIds ?? p.tracks.map((t) => t.id)),
    groove: opts.drums ? { settings: { ...DEFAULT_GROOVE, preset: 'velvet' }, volume: 0.5 } : null,
  });
  const chs = bufferChannels(buf);
  const pre = audioStats(chs, buf.sampleRate);
  const scaled = safetyScale(chs);
  const bytes = encodeWav(chs, buf.sampleRate);
  const back = decodeWav(bytes);
  const db = (v: number) => +(20 * Math.log10(Math.max(1e-9, v))).toFixed(2);
  return { bytes, info: { sampleRate: back.sampleRate, channels: back.channels, bits: back.bits, seconds: +back.seconds.toFixed(3), peakDb: db(pre.peak), rmsDb: db(pre.rms), nonFinite: pre.nonFinite, safetyScale: scaled } };
}

function voices(p: Project) {
  return p.tracks.map((t) => {
    const patch = p.patches.find((x) => x.id === t.patchId);
    return { track: t.name, timbre: patch?.name ?? t.patchId, rich: !!(patch && recipeOf(patch)) };
  });
}

type Entry = Record<string, unknown>;
const manifest: Entry[] = [];

async function emit(file: string, p: Project, extra: Entry, opts: { portable?: boolean; trackIds?: string[]; drums?: boolean; wmf?: boolean; harmonyOnly?: boolean } = {}) {
  const { bytes, info } = await renderWav(p, opts);
  await write(`${file}.wav`, bytes);
  const entry: Entry = {
    file: `${file}.wav`, title: p.title, tempoBpm: p.tempoBpm, lengthTicks: p.lengthTicks, drums: !!opts.drums, metronome: false,
    voices: voices(p).filter((v) => !opts.trackIds || p.tracks.some((t) => t.name === v.track && opts.trackIds!.includes(t.id))),
    renderMode: opts.portable ? 'portable (WMF additive patches)' : 'rich (patch extension recipe; patches without one play their portable version)',
    audio: info, tested: 'rendered offline in Chrome and checked numerically (peak / RMS / non-finite); not listened to by the developer', ...extra,
  };
  if (opts.wmf) {
    await write(`${file}.wild.json`, exportWild(p));
    entry.wmf = `${file}.wild.json`;
  }
  if (opts.harmonyOnly) {
    const ho = harmonyOnly(p);
    if (ho) { await write(`${file}-harmony.wild.json`, exportWild(ho)); entry.harmonyOnly = `${file}-harmony.wild.json`; }
  }
  manifest.push(entry);
  log(`${file}.wav  ${info.seconds}s  peak ${info.peakDb} dBFS  rms ${info.rmsDb} dB${info.safetyScale < 1 ? `  (scaled ×${info.safetyScale.toFixed(3)})` : ''}`);
}

async function levels() {
  for (const t of HARMONY_TIMBRES) {
    const p = story('tender');
    const h = harmonyOf(p)!;
    const patch = patchFromTimbre(t, `lv-${t.id}`);
    const q: Project = { ...p, patches: [...p.patches, patch], tracks: p.tracks.map((x) => (x.id === h.harmonyTrackId || x.id === h.bassTrackId ? { ...x, patchId: patch.id } : x)) };
    const { info } = await renderWav(q, { trackIds: [h.harmonyTrackId] });
    log(`${t.id.padEnd(10)} chord rms ${info.rmsDb} dB  peak ${info.peakDb} dBFS`);
  }
}

async function all() {
  log('rendering… (this page writes into evaluation/02-chord-palette)');
  // 00 — the reference, untouched, portable patches
  const ref = reference();
  await emit('00-reference-original', ref, { source: 'starter kit fixtures/melody-reference.wild.json, unchanged', masterGain: EXPORT_MASTER, tail: `release tails up to ${REVERB_TAIL}s after the last note; lengthTicks unchanged` }, { portable: true });

  // 01–03 — same melody, three harmonies
  const names = { clear: '01-reference-clear', tender: '02-reference-tender', unresolved: '03-reference-unresolved' } as const;
  for (const k of ['clear', 'tender', 'unresolved'] as const) {
    const p = story(k);
    const melodySame = semanticEqual(
      JSON.parse(JSON.stringify(p.notes.filter((n) => refTrackIds(p).includes(n.trackId)))),
      JSON.parse(JSON.stringify(ref.notes)),
    );
    await emit(names[k], p, {
      source: 'melody-reference.wild.json + 02 harmony (chips placed bar by bar; roots set as listed)',
      story: STORIES[k].title, why: STORIES[k].why, regions: describe(p).regions, melodyUnchanged: melodySame,
      fixed: 'harmony timbre 氈毯琴, bass 圓木低音, performance 雨落, half-bar spans, same track gains',
    }, { wmf: true, harmonyOnly: true });
  }

  // 04–06 — voicing
  const v = voicingSet();
  const vr = (p: Project) => regionsOf(p).map((r) => ({ swatch: r.swatch.name, root: r.root, upper: r.upper, bass: r.bass }));
  await emit('04-voicing-close', v.close, { compare: 'baseline: close spread, bass on the root', regions: vr(v.close) });
  await emit('05-voicing-open', v.open, { compare: 'only the spread changed (drop-2 open): same pitch classes, same bass', regions: vr(v.open) });
  await emit('06-voicing-bass', v.bass, { compare: 'close as 04; only the bass changed (third in the bass)', regions: vr(v.bass) });

  // 07–09 — performance
  const pf = performanceSet();
  await emit('07-performance-held', pf.held, { compare: '平塗: chords held for the whole bar', regions: vr(pf.held) });
  await emit('08-performance-flow', pf.flow, { compare: '雨落: low → high arpeggio, same pitches', regions: vr(pf.flow) });
  await emit('09-performance-groove', pf.groove, { compare: '搖擺: bass on 1 and 3, chord answers on 2 and 4 (no drums)', regions: vr(pf.groove) });
  await emit('09-performance-groove-with-drums', pf.groove, { compare: 'same as 09 plus the Velvet Groove (for fun; not part of the controlled comparison)' }, { drums: true });

  // 10 — free pitch
  const fp = freePitchHarmony();
  await emit('10-free-pitch', fp, { source: 'fixtures/free-pitch.wild.json + zero-gravity suggestion per bar (fractional roots kept)', regions: describe(fp).regions }, { wmf: true, harmonyOnly: true });
  const rt = parseWild(exportWild(freePitch()));
  await write('10-free-pitch-roundtrip.wild.json', exportWild(rt.project!));
  manifest.push({ file: '10-free-pitch-roundtrip.wild.json', note: 'the unmodified fixture after import → export', semanticEqualToFixture: semanticEqual(JSON.parse(exportWild(freePitch())), JSON.parse(exportWild(rt.project!))) });

  // originals
  for (const o of originals()) {
    await emit(`originals/${o.name}`, o.project, { how: o.how, regions: describe(o.project).regions, madeBy: 'scripted tool operations (src/eval/assets.ts); not a human play session' }, { wmf: true });
  }

  // STEP 2: pieces made through the guided flow
  for (const w of wizardSet()) {
    await emit(`wizard/${w.name}`, w.project, { how: 'guided flow (src/wizard/flow.ts), one card per step', path: w.path, regions: describe(w.project).regions, madeBy: 'scripted walk through the wizard steps; not a human session' }, { wmf: true, drums: (w.project.extensions?.['claude.wild-composer'] as { groove?: { on?: boolean } } | undefined)?.groove?.on === true });
  }

  const doc = { generatedAt: new Date().toISOString(), browser: navigator.userAgent, format: 'WAV PCM 16-bit, 44.1 kHz, stereo', files: manifest };
  await write('manifest.json', JSON.stringify(doc, null, 2));
  await write('manifest.md', toMarkdown(doc));
  log('done');
  (window as unknown as { __evalDone: boolean }).__evalDone = true;
}

function toMarkdown(doc: { generatedAt: string; browser: string; format: string; files: Entry[] }): string {
  const lines = [
    '# 02 CHORD PALETTE · listening files (Claude track)',
    '',
    `Generated ${doc.generatedAt} in ${doc.browser}. ${doc.format}. No metronome in any file; drums only where the name says so.`,
    'Everything is rendered offline through the same scheduling code as live playback. **Nobody has listened to these yet** — the numbers below are measurements, not a judgement of how they sound.',
    '',
    '| file | what | tempo / ticks | voices (rich?) | peak dBFS | RMS dB |',
    '|---|---|---|---|---|---|',
  ];
  for (const f of doc.files) {
    const a = f.audio as WavInfo | undefined;
    if (!a) { lines.push(`| ${f.file} | ${f.note ?? ''} ${f.semanticEqualToFixture !== undefined ? `(semantic equal: ${f.semanticEqualToFixture})` : ''} | | | | |`); continue; }
    const vs = (f.voices as Array<{ track: string; timbre: string; rich: boolean }>).map((v) => `${v.track}: ${v.timbre}${v.rich ? '' : ' (portable)'}`).join('<br>');
    lines.push(`| ${f.file}${f.wmf ? `<br>${f.wmf}` : ''}${f.harmonyOnly ? `<br>${f.harmonyOnly}` : ''} | ${f.story ?? f.compare ?? f.source ?? f.how ?? f.what ?? f.world ?? (f.tendency ? `${f.tendency} · ${f.recipe}` : '')}${f.chords ? `<br>${(f.chords as string[]).join(' ')}` : ''}${f.why ? `<br>${f.why}` : ''}${f.path ? `<br>${(f.path as string[]).join(' → ')}` : ''}${f.drums ? '<br>（含鼓點：精靈選的律動）' : ''} | ${f.tempoBpm} / ${f.lengthTicks} | ${vs} | ${a.peakDb} | ${a.rmsDb} |`);
  }
  lines.push('', '## Chords', '');
  for (const f of doc.files) {
    const rs = f.regions as Array<{ swatch: string; root: number; upper: number[]; bass: number | null }> | undefined;
    if (!rs) continue;
    lines.push(`- **${f.file}**: ${rs.map((r) => `${r.swatch} (bass ${r.bass ?? '—'}; upper ${r.upper.join(' ') || 'rest'})`).join(' → ')}`);
  }
  lines.push('', 'Pitches are MIDI numbers (60 = middle C); decimals are between-semitone pitches kept as they are.', '');
  return lines.join('\n');
}

/** Phase 2.1 shared listening set → evaluation/02-chord-palette/phase-2.1/ */
async function phase21() {
  log('rendering phase 2.1 set…');
  manifest.length = 0;
  const D = 'phase-2.1';
  const ref = reference();
  const refPatch = ref.patches[0];
  const withRefPatch = (p: Project): Project => {
    const h = harmonyOf(p)!;
    const id = `ref-${refPatch.id}`;
    return { ...p, patches: [...p.patches, { ...structuredClone(refPatch), id }], tracks: p.tracks.map((t) => (t.id === h.harmonyTrackId || t.id === h.bassTrackId ? { ...t, patchId: id } : t)) };
  };
  const harm = (p: Project) => { const h = harmonyOf(p)!; return [h.harmonyTrackId, h.bassTrackId]; };
  const fixed = 'same tempo (84), 平塗 (held), harmony 氈毯琴 / bass 圓木低音, same track gains, no drums, no metronome';
  for (const a of aSet()) {
    const base = { recipe: a.id, chords: chordLine(a.project), passes: a.passes, fixed, alignment: 'recipe from bar 1; one cell = its written length; the last chord keeps its full value' };
    await emit(`${D}/${a.name}`, a.project, base, { portable: true, trackIds: harm(a.project), wmf: true });
    await emit(`${D}/${a.name}-refpatch`, withRefPatch(a.project), { ...base, fixed: `${fixed}; both voices use the starter kit reference patch (portable)` }, { portable: true, trackIds: harm(a.project) });
  }
  for (const b of bSet()) await emit(`${D}/${b.name}`, b.project, { what: b.what, chords: chordLine(b.project), fixed: `${fixed}; bass on every chord's root in all four` }, { portable: true, trackIds: harm(b.project), wmf: true });
  for (const c of cSet()) {
    const melodySame = semanticEqual(JSON.parse(JSON.stringify(c.project.notes.filter((n) => refTrackIds(c.project).includes(n.trackId)))), JSON.parse(JSON.stringify(ref.notes)));
    await emit(`${D}/${c.name}`, c.project, { tendency: c.card.tendency, recipe: c.card.recipeId, transpose: c.card.transpose, fit: c.card.fit, reason: c.card.reason, chords: chordLine(c.project), repeats: c.repeats, cutAtEnd: c.cut, melodyUnchanged: melodySame, fixed: 'reference melody untouched (its own patch, its own tempo of the fixture), harmony 氈毯琴/圓木低音 平塗, no drums', alignment: 'recipe looped from bar 1 to the fixture length; transposed (never the melody)' }, { wmf: true, harmonyOnly: true });
  }
  for (const d of dSet()) await emit(`${D}/${d.name}`, d.project, { world: d.world.name, changes: `${d.world.hint}`, chords: chordLine(d.project), controlled: 'chord pitches, strip boundaries and tempo (84) are identical in all four; timbre, playing pattern, bass strategy and drums change' }, { wmf: true, drums: d.world.groove.on });
  const e = eSet();
  await emit(`${D}/E01-journey`, e.journey, { sections: e.j.sections.map((x) => `${x.name} ×${x.repeats} (${x.bp?.name})`), junctions: e.j.sections.map((x) => x.junction), ending: e.j.ending, chords: chordLine(e.journey), seconds: +(e.journey.lengthTicks / 960 * 60 / 84).toFixed(1) }, { wmf: true, harmonyOnly: true });
  await emit(`${D}/E01-journey-with-melody`, e.withMelody, { how: 'my own contour, passed through 01\'s guide code (自由穿梭) the way 01 shapes a drawn stroke; scripted, not drawn by a person', chords: chordLine(e.withMelody) }, { wmf: true });
  const f = fSet();
  for (const [i, n] of f.picks.entries()) await emit(`${D}/F01-${['ancestor', 'gen1', 'gen2'][i]}`, nodeWork(n), { node: n.id, parents: n.parents, op: n.op, strength: n.strength, seed: n.seed, generator: n.generatorVersion, locks: n.locks, hint: n.hint ?? null, chords: chordLine(nodeWork(n)) }, { portable: true, trackIds: harm(nodeWork(n)), wmf: true });
  await write(`${D}/F01-tree.json`, JSON.stringify({ version: 1, nodes: f.nodes, current: f.picks[2].id }, null, 2));
  manifest.push({ file: `${D}/F01-tree.json`, note: 'breeding tree snapshot: every node with parents, op, seed, generator version, locks and exact events' });
  const doc = { generatedAt: new Date().toISOString(), browser: navigator.userAgent, format: 'WAV PCM 16-bit, 44.1 kHz, stereo', files: manifest };
  await write(`${D}/manifest.json`, JSON.stringify(doc, null, 2));
  await write(`${D}/manifest.md`, toMarkdown(doc).replace('# 02 CHORD PALETTE · listening files (Claude track)', '# 02 CHORD PALETTE · Phase 2.1 shared listening set (Claude track)'));
  log('done');
  (window as unknown as { __evalDone: boolean }).__evalDone = true;
}

/** LIBRARY EXPANSION VOL. 01 listening pack → evaluation/library-01/ (loudness-normalised; blind copies with neutral names). */
async function library01() {
  log('rendering library-01 pack…');
  const D = 'library-01';
  const TARGET = 0.1; // ≈ −20 dBFS RMS
  const CEIL = 0.89; // −1 dBFS
  const entries: Entry[] = [];
  const items: PackItem[] = [...packMaterials(), ...pieceDefs().map(buildPiece)];
  const counts: Record<string, number> = {};
  let blind = 0;
  for (const it of items) {
    counts[it.kind] = (counts[it.kind] ?? 0) + 1;
    const n = String(counts[it.kind]).padStart(2, '0');
    const safe = it.kind === 'piece' ? 'piece' : it.id.replace(/[^a-z0-9-]/gi, '_');
    const buf = await renderProject(it.project, { groove: it.groove, trackIds: new Set(it.project.tracks.map((t) => t.id)), maxTailSec: 1.5 });
    const chs = bufferChannels(buf);
    const pre = audioStats(chs, buf.sampleRate);
    const gain = pre.rms > 1e-5 ? Math.min(TARGET / pre.rms, CEIL / Math.max(1e-5, pre.peak)) : 1;
    for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= gain;
    const post = audioStats(chs, buf.sampleRate);
    const bytes = encodeWav(chs, buf.sampleRate);
    // one copy only, under a neutral name (blind listening); the manifest says what each file is
    const file = `${D}/${it.kind}-${n}-${safe}`;
    const blindFile = `${D}/S${String(++blind).padStart(3, '0')}.wav`;
    await write(blindFile, bytes);
    if (it.kind === 'piece') await write(`${D}/piece/${n}-${safe}.wild.json`, exportWild(it.project));
    const db = (v: number) => +(20 * Math.log10(Math.max(1e-9, v))).toFixed(2);
    entries.push({ file, blind: blindFile, kind: it.kind, id: it.id, title: it.title, what: it.what, family: it.meta?.family, styles: it.meta?.styles, added: it.meta?.added, tempoBpm: it.project.tempoBpm, lengthTicks: it.project.lengthTicks, drums: !!it.groove, seconds: +(chs[0].length / buf.sampleRate).toFixed(2), rawRmsDb: db(pre.rms), gainDb: db(gain), rmsDb: db(post.rms), peakDb: db(post.peak), nonFinite: post.nonFinite, tested: 'rendered offline and measured; not listened to by the developer' });
    log(`${file}  ${db(post.rms)} dB rms  ${db(post.peak)} dBFS peak`);
  }
  const doc = { generatedAt: new Date().toISOString(), browser: navigator.userAgent, format: 'WAV PCM 16-bit, 44.1 kHz, stereo; loudness-normalised to about −20 dBFS RMS (peak ceiling −1 dBFS); reverb tail capped at 1.5 s', blindNote: 'S###.wav are neutral names for blind listening; this manifest is the only place that says what each one is (field `file` is the descriptive name)', files: entries };
  await write(`${D}/manifest.json`, JSON.stringify(doc, null, 2));
  log('done');
  (window as unknown as { __evalDone: boolean }).__evalDone = true;
}

const task = new URLSearchParams(location.search).get('task') ?? 'all';
(task === 'levels' ? levels() : task === 'phase21' ? phase21() : task === 'library01' ? library01() : all()).catch((e) => { log(`ERROR ${e?.stack ?? e}`); (window as unknown as { __evalError: string }).__evalError = String(e); });
