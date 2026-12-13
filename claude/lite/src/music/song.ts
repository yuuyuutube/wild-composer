/**
 * Picks → concrete music → the whole 32-bar piece (pure, deterministic).
 *
 * A candidate is made concrete the moment it is drawn (chords, voicings, melody notes are
 * stored in the pick), so a kept card keeps its real music and a saved work never depends on
 * re-running a generator. `buildScore` only arranges stored picks; its result is stored too.
 */
import { BAR, chordAt, prog, type Chord, type Quality } from './theory';
import { renderComp, renderPad, voiceChord } from './comp';
import { genBass } from './bass';
import { level, parseSteps, withFill } from './drums';
import { feelSpan, feelTick } from './feel';
import { realize, fitStrong, landing, type MelodyCtx } from './melody';
import { develop, sparse } from './develop';
import type { ArrangeMat, DevMat, EndingKind, EndingMat, GenreDef, HarmonyMat, MelodyMat, RhythmMat } from './catalog';
import type { ArrangePick, EndingPick, GHit, GNote, HarmonyPick, MelodyPick, PartId, RhythmPick, Score, ScoreNote, SectionPlan } from './types';

export const ENGINE_VERSION = 'lite-engine/1';
export const SECTION = 4 * BAR;
export const SONG_BARS = 32;
export const SONG_TICKS = SONG_BARS * BAR;

export function makeHarmony(g: GenreDef, m: HarmonyMat, key: number, seed: number): HarmonyPick {
  const chords = prog(m.prog);
  const alt = prog(m.alt);
  return {
    materialId: m.id, seed, key, chords,
    comp: renderComp(chords, key, m.comp, seed),
    pad: renderPad(chords, key, g.pad.range),
    bassMode: m.bassMode,
    compTimbre: m.compTimbre ?? g.compTimbre,
    alt: { chords: alt, comp: renderComp(alt, key, m.comp, seed + 1), pad: renderPad(alt, key, g.pad.range) },
    home: m.home,
  };
}

export function makeRhythm(m: RhythmMat, seed: number): RhythmPick {
  return {
    materialId: m.id, seed, tempo: m.tempo, feel: { ...m.feel },
    main: parseSteps(m.steps, 2), fill: parseSteps(m.fill, 1),
    ...(m.bassMode ? { bassMode: m.bassMode } : {}), ...(m.half ? { half: true } : {}),
  };
}

export const melodyCtx = (g: GenreDef, h: HarmonyPick, chords: Chord[] = h.chords): MelodyCtx => ({ chords, key: h.key, lo: g.lead.lo, hi: g.lead.hi, home: h.home });

export function makeMelodyA(g: GenreDef, m: MelodyMat, h: HarmonyPick, seed: number): MelodyPick {
  return { materialId: m.id, seed, notes: realize(m.design, melodyCtx(g, h), seed) };
}

export function makeMelodyB(g: GenreDef, m: DevMat, h: HarmonyPick, a: MelodyPick, seed: number): MelodyPick {
  return { materialId: m.id, seed, notes: develop(a.notes, m.method, melodyCtx(g, h), seed) };
}

export const makeArrange = (m: ArrangeMat, seed: number): ArrangePick => ({ materialId: m.id, seed, sections: m.sections.map((s) => ({ ...s })) });
export const makeEnding = (m: EndingMat, seed: number): EndingPick => ({ materialId: m.id, seed, kind: m.kind });

// ── building ────────────────────────────────────────────────────────────

/** Section-relative grid content, per part. */
export interface SectionData { lead: GNote[]; double: GNote[]; comp: GNote[]; pad: GNote[]; bass: GNote[]; hits: GHit[] }

export interface BuildInput {
  genre: GenreDef;
  harmony: HarmonyPick;
  rhythm: RhythmPick;
  melA: MelodyPick;
  melB: MelodyPick;
  arrange: ArrangePick;
  ending: EndingPick;
}

const scaleV = (ns: GNote[], k: number): GNote[] => ns.map((n) => ({ ...n, v: Math.max(0.02, Math.min(1, n.v * k)) }));

/** Comping, sparse: the first hit of each chord, held to the chord's end (a soft "pad" from the comp voice). */
function sparseComp(comp: GNote[], chords: Chord[]): GNote[] {
  const out: GNote[] = [];
  for (const c of chords) {
    const first = comp.filter((n) => n.t >= c.at && n.t < c.at + c.dur);
    if (!first.length) continue;
    const t0 = first[0].t;
    for (const n of first.filter((x) => x.t === t0)) out.push({ ...n, t: c.at, d: c.dur - 40, v: n.v * 0.7 });
  }
  return out;
}

function halfTime(hits: GHit[]): GHit[] {
  const out = hits.filter((h) => !['snare', 'snareSoft', 'clap', 'brush', 'rim'].includes(h.voice) && !(['kick', 'kickSoft'].includes(h.voice) && h.t % BAR !== 0 && h.t % BAR !== 2880));
  for (const bar of [0, BAR]) out.push({ t: bar + 1920, voice: 'snare', v: 0.86 });
  return out.sort((a, b) => a.t - b.t);
}

export function sectionData(input: BuildInput, plan: SectionPlan, index: number, cache: { C?: GNote[]; Calt?: GNote[] } = {}): SectionData {
  const { genre: g, harmony: h, rhythm: r } = input;
  const alt = !!plan.alt && !!h.alt;
  const chords = alt ? h.alt!.chords : h.chords;
  const comp = alt ? h.alt!.comp : h.comp;
  const pad = alt ? h.alt!.pad : h.pad;
  const k = 0.62 + 0.38 * plan.level;
  const d: SectionData = { lead: [], double: [], comp: [], pad: [], bass: [], hits: [] };
  if (plan.comp === 2) d.comp = scaleV(comp, k);
  else if (plan.comp === 1) d.comp = scaleV(sparseComp(comp, chords), k);
  if (plan.pad) d.pad = scaleV(pad, k);
  if (plan.bass) d.bass = scaleV(genBass(chords, h.key, plan.bassMode ?? r.bassMode ?? h.bassMode, r.main, h.seed + index * 7, g.bass.center), k);
  if (plan.drums) {
    let cyc = level(r.main, plan.drums, !!r.half);
    if (plan.half) cyc = halfTime(cyc);
    const second = plan.fill ? withFill(cyc, r.fill, 4) : cyc;
    d.hits = [...cyc, ...second.map((x) => ({ ...x, t: x.t + 2 * BAR }))].map((x) => ({ ...x, v: Math.min(1, x.v * k) }));
  }
  // melody
  const ctx = melodyCtx(g, h, chords);
  let mel: GNote[] = [];
  const want = alt && plan.mel !== '-' ? 'C' : plan.mel;
  if (want === 'A') mel = input.melA.notes;
  else if (want === 'B') mel = input.melB.notes;
  else if (want === 'A8') mel = input.melA.notes.map((n) => ({ ...n, p: n.p + 12 }));
  else if (want === 'B8') mel = input.melB.notes.map((n) => ({ ...n, p: n.p + 12 }));
  else if (want === 'C') {
    if (alt) mel = cache.Calt ??= sparse(input.melA.notes, ctx);
    else mel = cache.C ??= sparse(input.melA.notes, melodyCtx(g, h));
  }
  if (plan.enterBeats) mel = mel.filter((n) => n.t >= plan.enterBeats! * 960);
  mel = scaleV(mel, k);
  if (plan.voice === 'double') d.double = mel.map((n) => ({ ...n, p: n.p + (g.id === 'isekai' ? 0 : 12) }));
  else d.lead = mel;
  if (plan.double && plan.voice !== 'double') d.double = mel.map((n) => ({ ...n, p: n.p + doubleInterval(g), v: n.v * 0.8 }));
  return d;
}

export const doubleInterval = (g: GenreDef): number => (g.id === 'isekai' ? 12 : -12);

/** The home chord of an ending (I or vi, in the genre's final colour). */
export function finalChord(g: GenreDef, home: 0 | 9): Chord {
  const q: Quality = home === 9 ? g.finalMinor : g.finalMajor;
  return { at: 0, dur: 4 * BAR, deg: home, q, rn: home === 9 ? 'vi' : 'I' };
}

const before = (ns: GNote[], t: number): GNote[] => ns.filter((n) => n.t < t).map((n) => ({ ...n, d: Math.min(n.d, t - n.t - 20) })).filter((n) => n.d >= 40);
const hitsBefore = (hs: GHit[], t: number): GHit[] => hs.filter((x) => x.t < t);

export interface EndingResult { data: SectionData; fade?: { from: number; to: number }; tailSec: number }

/**
 * The nine endings. They only ever touch the last section; everything before it is left exactly
 * as the arrangement made it.
 */
export function applyEnding(kind: EndingKind, base: SectionData, input: BuildInput): EndingResult {
  const g = input.genre;
  const h = input.harmony;
  const home = h.home;
  const fc = finalChord(g, home);
  const fctx: MelodyCtx = { ...melodyCtx(g, h, [fc]) };
  const compStyleRange = { lo: 50, hi: 72, center: 61 };
  const fv = voiceChord(fc, h.key, g.id === 'fest' ? 'power' : g.id === 'jazz' || g.id === 'citypop' ? 'rootless' : 'add9', g.id === 'fest' ? { lo: 40, hi: 64, center: 50 } : compStyleRange, null);
  const fpad = voiceChord(fc, h.key, 'triad', g.pad.range, null);
  const root = (() => { let best = 36; for (let p = 31; p <= 55; p++) if ((((p - h.key - home) % 12) + 12) % 12 === 0 && Math.abs(p - g.bass.center) < Math.abs(best - g.bass.center)) best = p; return best; })();
  const lastLead = [...base.lead].reverse()[0]?.p ?? Math.round((g.lead.lo + g.lead.hi) / 2);
  const homeLead = (t: number, near = lastLead) => landing(fctx, 'full', near, t);
  const chordAtT = (t: number, d: number, v: number) => fv.map((p) => ({ t, d, p, v }));
  const padAt = (t: number, d: number, v: number) => fpad.map((p) => ({ t, d, p, v }));
  const kickCrash = (t: number, v = 0.9): GHit[] => g.id === 'jazz' ? [{ t, voice: 'kickSoft', v: v * 0.8 }, { t, voice: 'ride', v: v * 0.7 }] : [{ t, voice: 'kick', v }, { t, voice: 'crash', v: v * 0.85 }];
  const B3 = 3 * BAR;
  const out: SectionData = { lead: [], double: [], comp: [], pad: [], bass: [], hits: [] };
  const keep = (t: number) => {
    out.lead = before(base.lead, t); out.double = before(base.double, t); out.comp = before(base.comp, t);
    out.pad = before(base.pad, t); out.bass = before(base.bass, t); out.hits = hitsBefore(base.hits, t);
  };
  let tailSec = 2.2;
  let fade: EndingResult['fade'];
  switch (kind) {
    case 'resolve': {
      keep(B3);
      out.comp.push(...chordAtT(B3, BAR - 60, 0.72));
      out.pad.push(...padAt(B3, BAR - 60, base.pad.length ? 0.5 : 0.32));
      out.bass.push({ t: B3, d: BAR - 60, p: root, v: 0.82 });
      out.lead.push({ t: B3, d: BAR - 60, p: homeLead(B3), v: 0.74 });
      out.hits.push(...kickCrash(B3));
      tailSec = 3;
      break;
    }
    case 'fade': {
      Object.assign(out, base);
      fade = { from: 0, to: 4 * BAR };
      tailSec = 1.2;
      break;
    }
    case 'stop': {
      keep(B3);
      out.comp.push(...chordAtT(B3, 300, 0.86));
      out.bass.push({ t: B3, d: 300, p: root, v: 0.9 });
      out.lead.push({ t: B3, d: 300, p: homeLead(B3), v: 0.86 });
      out.hits.push({ t: B3, voice: g.id === 'jazz' ? 'kickSoft' : 'kick', v: 0.95 }, { t: B3, voice: g.id === 'jazz' ? 'snareSoft' : 'snare', v: 0.85 });
      tailSec = 1.4;
      break;
    }
    case 'echo': {
      keep(2 * BAR);
      // the last little gesture of the melody, said three more times, softer each time
      const src = base.lead.filter((n) => n.t >= BAR && n.t < 2 * BAR);
      const tail = src.filter((n) => n.t >= (src.length > 3 ? src[src.length - 3].t : BAR));
      const t0 = tail.length ? tail[0].t : BAR;
      [2 * BAR, 2 * BAR + 1920, B3].forEach((at, k) => {
        for (const n of tail) {
          const t = at + (n.t - t0);
          if (t >= 4 * BAR - 240) continue;
          out.lead.push({ t, d: Math.min(n.d, 1800), p: fitStrong(fctx, n.p, t), v: n.v * [0.78, 0.58, 0.42][k] });
        }
      });
      const lt = B3 + 1920;
      out.lead.push({ t: lt, d: 1800, p: homeLead(lt), v: 0.4 });
      out.comp.push(...chordAtT(2 * BAR, 2 * BAR - 60, 0.5));
      out.pad.push(...padAt(2 * BAR, 2 * BAR - 60, 0.34));
      out.bass.push({ t: 2 * BAR, d: 2 * BAR - 60, p: root, v: 0.66 });
      const cym = g.id === 'jazz' ? 'ride' : 'hatC';
      for (let t = 2 * BAR; t < 4 * BAR; t += 960) out.hits.push({ t, voice: cym, v: Math.max(0.12, 0.5 - (t - 2 * BAR) / (2 * BAR) * 0.38) });
      tailSec = 3;
      break;
    }
    case 'long': {
      keep(2 * BAR);
      out.lead.push(...before(base.lead.filter((n) => n.t >= 2 * BAR), 2 * BAR + 1920));
      out.lead.push({ t: 2 * BAR + 1920, d: 4 * BAR - (2 * BAR + 1920) - 40, p: homeLead(2 * BAR + 1920), v: 0.72 });
      out.comp.push(...chordAtT(2 * BAR, 2 * BAR - 40, 0.62));
      out.pad.push(...padAt(2 * BAR, 2 * BAR - 40, 0.5));
      out.bass.push({ t: 2 * BAR, d: 2 * BAR - 40, p: root, v: 0.78 });
      // a cymbal swell into the last bar, one hit, then everything rings
      for (let i = 0; i < 8; i++) out.hits.push({ t: 2 * BAR + i * 480, voice: g.id === 'jazz' ? 'ride' : 'ride', v: 0.18 + i * 0.07 });
      out.hits.push(...kickCrash(B3, 0.8));
      tailSec = 4.5;
      break;
    }
    case 'solo': {
      keep(2 * BAR);
      // the band stops; the melody finishes alone with B's last two bars
      const tail = input.melB.notes.filter((n) => n.t >= 2 * BAR);
      out.lead.push(...tail.map((n) => ({ ...n, v: Math.min(1, n.v * 0.92) })));
      if (!tail.length || tail[tail.length - 1].t < B3) out.lead.push({ t: B3 + 960, d: BAR - 1000, p: homeLead(B3 + 960), v: 0.66 });
      tailSec = 2.4;
      break;
    }
    case 'reprise': {
      // the opening melody returns, quietly, over a thinner band; then the home chord
      keep(0);
      const opening = input.melA.notes.filter((n) => n.t < B3).map((n) => ({ ...n, v: n.v * 0.82 }));
      out.lead = before(opening, B3);
      out.comp = before(base.comp.length ? sparseComp(base.comp, input.harmony.chords) : [], B3);
      out.bass = before(base.bass, B3);
      out.pad = before(base.pad, B3);
      out.hits = hitsBefore(level(input.rhythm.main, 1).concat(level(input.rhythm.main, 1).map((x) => ({ ...x, t: x.t + 2 * BAR }))), B3);
      out.comp.push(...chordAtT(B3, BAR - 60, 0.6));
      out.pad.push(...padAt(B3, BAR - 60, 0.36));
      out.bass.push({ t: B3, d: BAR - 60, p: root, v: 0.72 });
      out.lead.push({ t: B3, d: BAR - 60, p: homeLead(B3, out.lead[out.lead.length - 1]?.p), v: 0.66 });
      out.hits.push({ t: B3, voice: g.id === 'jazz' ? 'ride' : 'crash', v: 0.45 });
      tailSec = 3;
      break;
    }
    case 'pause': {
      const cut = 2 * BAR + 1920;
      keep(cut);
      out.comp.push(...chordAtT(B3, BAR - 60, 0.82));
      out.pad.push(...padAt(B3, BAR - 60, 0.44));
      out.bass.push({ t: B3, d: BAR - 60, p: root, v: 0.88 });
      out.lead.push({ t: B3, d: BAR - 60, p: homeLead(B3), v: 0.82 });
      out.hits.push(...kickCrash(B3, 1));
      tailSec = 3;
      break;
    }
    case 'tag': {
      keep(2 * BAR);
      if (g.id === 'fest') {
        // a big rock ending: bar 3 as written, bar 4 a tom roll that swells into one last hit
        out.lead.push(...before(base.lead.filter((n) => n.t >= 2 * BAR), B3));
        out.comp.push(...before(base.comp.filter((n) => n.t >= 2 * BAR), B3));
        out.bass.push(...before(base.bass.filter((n) => n.t >= 2 * BAR), B3));
        out.hits.push(...base.hits.filter((x) => x.t >= 2 * BAR && x.t < B3));
        out.comp.push(...chordAtT(B3, BAR - 60, 0.8));
        out.bass.push({ t: B3, d: BAR - 60, p: root, v: 0.86 });
        out.lead.push({ t: B3, d: BAR - 60, p: homeLead(B3), v: 0.84 });
        for (let i = 0; i < 12; i++) out.hits.push({ t: B3 + i * 240, voice: i < 6 ? 'tomHigh' : i < 9 ? 'tomMid' : 'tomLow', v: 0.4 + i * 0.045 });
        out.hits.push({ t: B3, voice: 'crash', v: 0.9 }, { t: B3, voice: 'kick', v: 0.95 }, { t: B3 + 2880, voice: 'crash', v: 0.95 }, { t: B3 + 2880, voice: 'kick', v: 1 });
      } else {
        // the last two bars are said again (a tag), and the second time they stop on the home chord
        const again = (ns: GNote[]) => ns.filter((n) => n.t < 2 * BAR).map((n) => ({ ...n, t: n.t + 2 * BAR }));
        out.lead.push(...before(again(base.lead), B3 + 1920));
        out.double.push(...before(again(base.double), B3 + 1920));
        out.comp.push(...before(again(base.comp), B3 + 1920));
        out.pad.push(...before(again(base.pad), B3 + 1920));
        out.bass.push(...before(again(base.bass), B3 + 1920));
        out.hits.push(...base.hits.filter((x) => x.t < 2 * BAR).map((x) => ({ ...x, t: x.t + 2 * BAR })).filter((x) => x.t < B3 + 1920));
        const t = B3 + 1920;
        out.comp.push(...chordAtT(t, 1860, 0.74));
        out.bass.push({ t, d: 1860, p: root, v: 0.8 });
        out.lead.push({ t, d: 1860, p: homeLead(t), v: 0.76 });
        out.hits.push(...kickCrash(t, 0.8));
      }
      tailSec = 2.6;
      break;
    }
  }
  return { data: out, fade, tailSec };
}

/** Arrangement + ending → the whole piece, with the feel applied once to every part. */
export function buildScore(input: BuildInput, endingKind: EndingKind): Score {
  const g = input.genre;
  const notes: ScoreNote[] = [];
  const hits: Score['hits'] = [];
  const cache: { C?: GNote[]; Calt?: GNote[] } = {};
  const plans = input.arrange.sections;
  let fade: Score['fade'];
  let tailSec = 2;
  const feel = input.rhythm.feel;
  plans.forEach((plan, i) => {
    let data = sectionData(input, plan, i, cache);
    if (i === plans.length - 1) {
      const r = applyEnding(endingKind, data, input);
      data = r.data;
      tailSec = r.tailSec;
      if (r.fade) fade = { from: i * SECTION + r.fade.from, to: i * SECTION + r.fade.to };
    }
    const base = i * SECTION;
    for (const part of ['lead', 'double', 'comp', 'pad', 'bass'] as PartId[]) {
      for (const n of data[part]) {
        const sp = feelSpan(base + n.t, n.d, feel);
        const end = Math.min(sp.t + sp.d, SONG_TICKS);
        if (sp.t >= SONG_TICKS || end - sp.t < 30) continue;
        notes.push({ part, t: sp.t, d: end - sp.t, p: Math.round(n.p), v: Math.round(n.v * 1000) / 1000 });
      }
    }
    for (const x of data.hits) {
      const t = feelTick(base + x.t, feel);
      if (t < SONG_TICKS) hits.push({ t, voice: x.voice, v: Math.round(x.v * 1000) / 1000 });
    }
  });
  notes.sort((a, b) => a.t - b.t || a.p - b.p);
  hits.sort((a, b) => a.t - b.t);
  return {
    tempo: input.rhythm.tempo,
    key: input.harmony.key,
    lengthTicks: SONG_TICKS,
    notes, hits,
    mix: mixOf(g, input.harmony.compTimbre),
    drumGain: g.mix.drums,
    sections: plans.map((p, i) => ({ at: i * SECTION, len: SECTION, label: p.label, level: p.level })),
    ...(fade ? { fade } : {}),
    tailSec,
  };
}

export function mixOf(g: GenreDef, compTimbre: string): Score['mix'] {
  return {
    lead: { timbre: g.lead.timbre, gain: g.mix.lead, pan: g.pan.lead },
    double: { timbre: g.double.timbre, gain: g.mix.double, pan: g.pan.double },
    comp: { timbre: compTimbre, gain: g.mix.comp, pan: g.pan.comp },
    pad: { timbre: g.pad.timbre, gain: g.mix.pad, pan: g.pan.pad },
    bass: { timbre: g.bass.timbre, gain: g.mix.bass, pan: g.pan.bass },
  };
}

/** A loop-length piece from parts already on the grid (for previews): feel applied, mix of the genre. */
export function loopScore(g: GenreDef, parts: Partial<Record<PartId, GNote[]>>, hits: GHit[], tempo: number, feel: RhythmPick['feel'], key: number, bars: number, compTimbre: string): Score {
  const notes: ScoreNote[] = [];
  const len = bars * BAR;
  for (const [part, ns] of Object.entries(parts) as Array<[PartId, GNote[]]>) {
    for (const n of ns ?? []) {
      const sp = feelSpan(n.t, n.d, feel);
      if (sp.t >= len) continue;
      notes.push({ part, t: sp.t, d: Math.min(sp.d, len - sp.t), p: Math.round(n.p), v: n.v });
    }
  }
  return {
    tempo, key, lengthTicks: len,
    notes: notes.sort((a, b) => a.t - b.t),
    hits: hits.filter((x) => x.t < len).map((x) => ({ ...x, t: feelTick(x.t, feel) })).sort((a, b) => a.t - b.t),
    mix: mixOf(g, compTimbre), drumGain: g.mix.drums,
    sections: [{ at: 0, len, label: '', level: 1 }], tailSec: 1.5,
  };
}

/** A window [from, to) of a piece, shifted to 0 (previews of arrangement / ending). */
export function sliceScore(s: Score, from: number, to: number, keepTail = false): Score {
  return {
    ...s,
    lengthTicks: to - from,
    notes: s.notes.filter((n) => n.t >= from && n.t < to).map((n) => ({ ...n, t: n.t - from, d: Math.min(n.d, to - n.t) })),
    hits: s.hits.filter((x) => x.t >= from && x.t < to).map((x) => ({ ...x, t: x.t - from })),
    sections: s.sections.filter((x) => x.at + x.len > from && x.at < to).map((x) => ({ ...x, at: Math.max(0, x.at - from) })),
    fade: s.fade && s.fade.to > from ? { from: Math.max(0, s.fade.from - from), to: s.fade.to - from } : undefined,
    tailSec: keepTail ? s.tailSec : 1.2,
  };
}

export { chordAt };
