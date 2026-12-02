/**
 * Curator shelves for the shared materials (stamps, grooves, timbres, swatches,
 * harmony playing styles, sketches). Every item builds a small, ordinary WMF
 * project to hear — never touching the open work — in one of a few fixed
 * comparison contexts, so items of a shelf are always compared fairly:
 *
 *   stamp   alone · 同一組伴奏 (the same four chords under every melody, guided)
 *   groove  只有鼓 · 配上音樂 (the same chords and the same phrase)
 *   timbre  同一句旋律 · 加上和聲
 *   swatch  單獨 · 在同一串和聲裡 (the chord between two fixed neighbours)
 *   perf    同一組和弦 (four chords, only the playing changes)
 *   sketch  its own demo
 *
 * 02-only shelves (recipes, worlds, alchemy) are added by 02.
 */
import { newProject, addTrack, ensureTimbrePatch, updateTrack } from '../../domain/project';
import type { Note, Project } from '../../domain/types';
import { TICKS_PER_BAR } from '../../domain/types';
import { STAMPS, realizeStamp, type StampDef } from '../../domain/stamps';
import { GROOVES, DEFAULT_GROOVE } from '../../domain/grooves';
import { TIMBRES, HARMONY_TIMBRES } from '../../audio/patches';
import { SWATCHES } from '../../harmony/swatches';
import { PERFORMANCES } from '../../harmony/performance';
import { SKETCHES } from '../../domain/sketch';
import { SKETCHES as HSKETCHES, buildSketch } from '../../harmony/sketches';
import { BACKINGS, applyBacking } from '../../harmony/backings';
import { buildGuide, guideEvents } from '../../harmony/guide';
import { ensureHarmony, makeRegion, placeRegion, harmonyOf, snapOf, DEFAULT_REGION_VOICING } from '../../harmony/model';
import { voice } from '../../harmony/voicing';
import { generatePhrase, DEFAULT_PHRASE_OPTIONS, PERSONALITIES, type PhraseEvent } from '../../domain/phrase';
import { STRATEGIES } from '../../domain/strategies';
import { DICE_META } from '../../library/dice-meta';
import { sectionTicks } from '../../domain/sketch';
import type { MaterialKind, MaterialMeta } from '../../library/meta';
import { STAMP_META } from '../../library/stamps-lib01';
import { GROOVE_META } from '../../library/grooves-lib01';
import { TIMBRE_META } from '../../library/timbres-lib01';
import { SKETCH_META } from '../../library/sketches-lib01';
import { SWATCH_META } from '../../harmony/swatches-lib01';
import { HSKETCH_META } from '../../harmony/sketches-lib01';
import { PERF_META } from '../../harmony/patterns-lib01';
import type { PreviewSpec } from './preview';

export interface CuratorMode { id: string; name: string }
export interface CuratorItem {
  key: string;
  kind: MaterialKind;
  id: string;
  name: string;
  hint?: string;
  color?: string;
  meta?: MaterialMeta;
  /** Engineering detail, shown only on request. */
  detail?: string;
  build: (mode: string) => PreviewSpec;
  /** Put this material into the open work (host decides how), if the host supports it. */
  use?: () => void;
}
export interface Shelf { kind: MaterialKind; name: string; items: CuratorItem[]; modes: CuratorMode[] }

const C_MAJOR = [0, 2, 4, 5, 7, 9, 11];
const ASSIST = { pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: C_MAJOR };
const SHARED_BACKING = BACKINGS[0]; // 開窗: four plain, familiar chords — the fixed stage for comparisons

function base(title: string, bars: number, bpm: number): Project {
  const p = newProject(title);
  return { ...p, tempoBpm: bpm, lengthTicks: bars * TICKS_PER_BAR, assistance: { ...p.assistance, ...ASSIST, mode: 'greenhouse' as never } };
}

/** Put phrase events on a voice with a timbre. */
function withPhrase(p: Project, evs: PhraseEvent[], timbre: string, gain = 0.8, track?: string): Project {
  let q = p;
  let tid = track;
  if (!tid) { const r = addTrack(q, timbre); q = updateTrack(r.project, r.trackId, { gain }); tid = r.trackId; }
  else { const r = ensureTimbrePatch(q, timbre); q = updateTrack(r.project, tid, { patchId: r.patchId, gain }); }
  const notes: Note[] = evs.filter((e) => e.tick < q.lengthTicks).map((e, i) => ({
    id: `cur-${tid}-${i}`, trackId: tid!, startTick: Math.round(e.tick), durationTicks: Math.max(30, Math.round(Math.min(e.dur, q.lengthTicks - e.tick))),
    pitch: e.pitch, velocity: Math.max(0.05, Math.min(1, e.vel)), ...(e.curve ? { pitchCurve: e.curve } : {}),
  }));
  return { ...q, notes: [...q.notes, ...notes] };
}

const backingUnder = (p: Project, perf: 'held' | string = 'held', level = 0.55): Project => {
  const q = applyBacking(p, SHARED_BACKING, { perf: perf as never });
  const h = harmonyOf(q)!;
  return updateTrack(updateTrack(q, h.harmonyTrackId, { gain: 0.42 * level / 0.55 }), h.bassTrackId, { gain: 0.45 * level / 0.55 });
};

/** My own two-bar reference phrase (for timbres and grooves): a rise, a held note, an answer. */
const REF_PHRASE: PhraseEvent[] = [
  [0, 360, 67], [480, 240, 69], [720, 720, 72], [1680, 240, 71], [1920, 480, 69], [2400, 960, 67], [3360, 480, 64],
  [3840, 360, 65], [4320, 240, 67], [4560, 960, 69], [5760, 480, 67], [6240, 1440, 64],
].map(([tick, dur, pitch], i) => ({ tick, dur, pitch, vel: [0.7, 0.55, 0.8, 0.5, 0.65, 0.72, 0.55, 0.68, 0.55, 0.78, 0.6, 0.66][i] }));

const ROLE_TIMBRE: Record<string, string> = { lead: 'amber', bg: 'deep', deco: 'glass', form: 'amber' };
const ROLE_ANCHOR: Record<string, number> = { lead: 67, bg: 43, deco: 76, form: 67 };

function stampEvents(st: StampDef, bars: number): PhraseEvent[] {
  return realizeStamp(st, { anchorTick: 0, anchorPitch: st.register === 'low' ? 43 : st.register === 'high' ? 76 : ROLE_ANCHOR[st.role], stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, assistance: ASSIST, lengthTicks: bars * TICKS_PER_BAR });
}

function stampShelf(): Shelf {
  return {
    kind: 'stamp', name: '旋律印章',
    modes: [{ id: 'alone', name: '單獨' }, { id: 'context', name: '同一組伴奏' }],
    items: STAMPS.filter((s) => !s.relative).map((st) => ({
      key: `stamp:${st.id}`, kind: 'stamp', id: st.id, name: st.name, hint: st.hint, meta: STAMP_META[st.id], detail: STAMP_META[st.id]?.note,
      build: (mode) => {
        const bars = Math.max(2, Math.ceil(st.lengthTicks / TICKS_PER_BAR) * (st.lengthTicks < TICKS_PER_BAR * 2 ? 2 : 1));
        let p = base(st.name, mode === 'context' ? 4 : bars, 92);
        let evs = stampEvents(st, mode === 'context' ? 4 : bars);
        // a short stamp repeats to fill the bars, like stamping it twice
        if (st.lengthTicks <= p.lengthTicks / 2) evs = [...evs, ...evs.map((e) => ({ ...e, tick: e.tick + Math.ceil(st.lengthTicks / 960) * 960 }))];
        if (mode === 'context') { p = backingUnder(p); evs = guideEvents(evs, buildGuide(p), 'flow'); }
        return { project: withPhrase(p, evs, st.timbre ?? ROLE_TIMBRE[st.role], 0.8, 'lead') };
      },
    })),
  };
}

function grooveShelf(): Shelf {
  return {
    kind: 'groove', name: '律動',
    modes: [{ id: 'music', name: '配上音樂' }, { id: 'alone', name: '只有鼓' }],
    items: GROOVES.map((g) => ({
      key: `groove:${g.id}`, kind: 'groove', id: g.id, name: g.name, hint: g.feel, meta: GROOVE_META[g.id], detail: GROOVE_META[g.id]?.note,
      build: (mode) => {
        let p = base(g.name, 4, g.suggestedBpm);
        if (mode === 'music') { p = backingUnder(p, 'held', 0.45); p = withPhrase(p, [...REF_PHRASE, ...REF_PHRASE.map((e) => ({ ...e, tick: e.tick + 2 * TICKS_PER_BAR }))], 'amber', 0.6, 'lead'); }
        return { project: p, groove: { settings: { ...DEFAULT_GROOVE, preset: g.id }, volume: 0.6 } };
      },
    })),
  };
}

function timbreShelf(): Shelf {
  return {
    kind: 'timbre', name: '音色',
    modes: [{ id: 'phrase', name: '同一句旋律' }, { id: 'chords', name: '加上和聲' }],
    items: [...TIMBRES, ...HARMONY_TIMBRES].map((t) => ({
      key: `timbre:${t.id}`, kind: 'timbre', id: t.id, name: t.name, hint: t.feel, meta: TIMBRE_META[t.id], detail: TIMBRE_META[t.id]?.note,
      build: (mode) => {
        const m = TIMBRE_META[t.id];
        let p = base(t.name, 2, 88);
        const low = m?.role === 'bass' || (m?.register && m.register[1] < 60);
        const shift = low ? -24 : m?.register && m.register[0] > 70 ? 12 : 0;
        if (mode === 'chords') p = backingUnder({ ...p, lengthTicks: 2 * TICKS_PER_BAR }, 'held', 0.4);
        return { project: withPhrase(p, REF_PHRASE.map((e) => ({ ...e, pitch: e.pitch + shift })), t.id, 0.8, 'lead') };
      },
    })),
  };
}

function chordProject(title: string, intervals: number[], root: number, bars: number, neighbours: boolean): Project {
  let { project: p, h } = ensureHarmony(base(title, bars, 76));
  const v = (iv: number[], r: number, prev?: number[]) => voice(iv, r, { spread: 'close', thickness: 0, bass: 'root', center: 62, bassCenter: 43, prev });
  const chords: Array<{ iv: number[]; r: number }> = neighbours ? [{ iv: [0, 4, 7], r: 5 }, { iv: intervals, r: root }, { iv: [0, 4, 7], r: 0 }] : [{ iv: intervals, r: root }];
  const span = (bars * TICKS_PER_BAR) / chords.length;
  let prev: number[] | undefined;
  chords.forEach((c, i) => {
    const vv = v(c.iv, c.r, prev);
    prev = vv.upper;
    const r = makeRegion({ start: i * span, dur: span, swatch: snapOf({ id: 'x', name: '', family: 'soft', intervals: c.iv, color: '#ccc', hint: '', theory: '' }), root: c.r, voicing: DEFAULT_REGION_VOICING, upper: vv.upper, bass: vv.bass, perf: 'held' });
    const res = placeRegion(p, h, r, 'replace');
    if (res.project) { p = res.project; h = harmonyOf(p)!; }
  });
  return p;
}

function swatchShelf(): Shelf {
  return {
    kind: 'swatch', name: '和聲色票',
    modes: [{ id: 'alone', name: '單獨' }, { id: 'between', name: '在同一串和聲裡' }],
    items: SWATCHES.filter((s) => s.intervals.length).map((s) => ({
      key: `swatch:${s.id}`, kind: 'swatch', id: s.id, name: s.name, hint: s.hint, color: s.color, meta: SWATCH_META[s.id], detail: `${s.theory}${SWATCH_META[s.id]?.note ? ` · ${SWATCH_META[s.id]!.note}` : ''}`,
      build: (mode) => ({ project: chordProject(s.name, s.intervals, 0, mode === 'between' ? 3 : 2, mode === 'between'), once: mode === 'between' }),
    })),
  };
}

function perfShelf(): Shelf {
  return {
    kind: 'perf', name: '演奏方式',
    modes: [{ id: 'same', name: '同一組和弦' }],
    items: PERFORMANCES.map((pf) => ({
      key: `perf:${pf.id}`, kind: 'perf', id: pf.id, name: pf.name, hint: pf.hint, meta: PERF_META[pf.id], detail: PERF_META[pf.id]?.note,
      build: () => ({ project: backingUnder(base(pf.name, 4, 84), pf.id, 0.7) }),
    })),
  };
}

function sketchShelf(which: 'melody' | 'harmony'): Shelf {
  const melody = SKETCHES.map((s): CuratorItem => ({
    key: `sketch:${s.id}`, kind: 'sketch', id: s.id, name: s.name, hint: s.hint, meta: SKETCH_META[s.id], detail: s.sections.map((x) => x.label).join(' → '),
    build: () => {
      let p = base(s.name, 4, 88);
      const evs: PhraseEvent[] = [];
      for (const sec of s.sections) {
        if (!sec.demo) continue;
        const [a, b] = sectionTicks(sec, p.lengthTicks);
        const ph = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: sec.demo.personality, density: sec.demo.density, bars: Math.max(1, Math.round((b - a) / TICKS_PER_BAR)) }, { assistance: ASSIST, start: a, low: sec.demo.role === 'answer' ? 55 : 60, high: sec.demo.role === 'answer' ? 72 : 79, center: sec.demo.role === 'answer' ? 64 : 69 } as never, 11);
        evs.push(...ph.events.filter((e) => e.tick < b));
      }
      p = backingUnder(p, 'held', 0.4);
      return { project: withPhrase(p, evs, 'amber', 0.8, 'lead') };
    },
  }));
  const harmony = HSKETCHES.map((s): CuratorItem => ({
    key: `sketch:${s.id}`, kind: 'sketch', id: s.id, name: s.name, hint: s.hint, meta: HSKETCH_META[s.id],
    build: () => {
      let { project: p, h } = ensureHarmony(base(s.name, 4, 80));
      for (const c of buildSketch(s, { lengthTicks: p.lengthTicks, melody: [], root: 0, scale: C_MAJOR, mode: 'greenhouse', seed: 5 })) {
        const r = makeRegion({ start: c.start, dur: c.dur, swatch: snapOf(c.swatch, c.intervals), root: c.root, voicing: c.voicing, upper: c.upper, bass: c.bass, perf: c.perf });
        const res = placeRegion(p, h, r, 'replace');
        if (res.project) { p = res.project; h = harmonyOf(p)!; }
      }
      return { project: p };
    },
  }));
  return { kind: 'sketch', name: '底稿', modes: [{ id: 'demo', name: '示範' }], items: which === 'melody' ? melody : harmony };
}

function diceShelf(): Shelf {
  const strat = STRATEGIES.filter((x) => x.refUse !== 'required').map((x): CuratorItem => ({
    key: `dice:${x.id}`, kind: 'dice', id: x.id, name: x.name, hint: x.hint, meta: DICE_META[x.id], detail: DICE_META[x.id]?.note,
    build: (mode) => {
      let p = base(x.name, 4, 92);
      if (mode === 'context') p = backingUnder(p);
      const evs = x.generate({ start: 0, bars: 4, low: x.register === 'low' ? 36 : 60, high: x.register === 'low' ? 55 : 79, anchorPitch: x.register === 'low' ? 43 : 67, assistance: ASSIST, guide: mode === 'context' ? buildGuide(p) : null }, 7);
      return { project: withPhrase(p, mode === 'context' && !x.selfGuided ? guideEvents(evs, buildGuide(p), 'flow') : evs, x.register === 'low' ? 'deep' : 'amber', 0.8, 'lead') };
    },
  }));
  const pers = PERSONALITIES.map((x): CuratorItem => ({
    key: `dice:p-${x.id}`, kind: 'dice', id: `p-${x.id}`, name: x.name, hint: x.hint, meta: DICE_META[`p-${x.id}`],
    build: (mode) => {
      let p = base(x.name, 4, 92);
      if (mode === 'context') p = backingUnder(p);
      const ph = generatePhrase({ ...DEFAULT_PHRASE_OPTIONS, personality: x.id, bars: 4 }, { assistance: ASSIST, start: 0, low: 60, high: 79, anchorPitch: 67 } as never, 7);
      return { project: withPhrase(p, mode === 'context' ? guideEvents(ph.events, buildGuide(p), 'flow') : ph.events, 'amber', 0.8, 'lead') };
    },
  }));
  return { kind: 'dice', name: '骰子', modes: [{ id: 'alone', name: '單獨' }, { id: 'context', name: '同一組伴奏' }], items: [...strat, ...pers] };
}

/** The shared shelves, built on demand (lists can be long). */
export function coreShelves(which: MaterialKind[], opts: { sketches: 'melody' | 'harmony' } = { sketches: 'melody' }): Shelf[] {
  const make: Partial<Record<MaterialKind, () => Shelf>> = { dice: diceShelf, stamp: stampShelf, groove: grooveShelf, timbre: timbreShelf, swatch: swatchShelf, perf: perfShelf, sketch: () => sketchShelf(opts.sketches) };
  return which.map((k) => make[k]?.()).filter((s): s is Shelf => !!s);
}

export { base as curatorBase, withPhrase as curatorPhrase, REF_PHRASE, SHARED_BACKING };
