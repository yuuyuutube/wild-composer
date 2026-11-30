/**
 * The 02 guided flow (精靈), as pure data. Each step asks one question and offers
 * options that are *real results*: the work as it would be if you chose it. The
 * controller previews an option by playing that result and commits it on 「下一步」.
 * The UI only draws what is here, and the text lives in `ask` / `name` fields, so a
 * later story version (NPCs asking the questions) can swap the words and keep the flow.
 *
 * Flow:   起點 → 身體感 → 聲音 → 第一個顏色 → 下一個顏色 ×(n−2) → 調一格 → 演奏 → 結尾 → 完成
 * One colour per bar; the last bar is the ending.
 */
import { TICKS_PER_BAR, EXT, type Project } from '@core/domain/types';
import { GROOVES, grooveById } from '@core/domain/grooves';
import { swatchById, type SwatchDef } from '@core/harmony/swatches';
import { mixOptions } from '@core/harmony/mixer';
import { SKETCHES, buildSketch } from '@core/harmony/sketches';
import { CATEGORY_NAMES, type Category } from '@core/harmony/context';
import { harmonyOf, makeRegion, putRegion, snapOf, type HarmonyRegion } from '@core/harmony/model';
import type { PerfId } from '@core/harmony/performance';
import {
  applySketch, editRegion, melodyNotes, place, regionForSwatch, regionFromCandidate, regionsOf, setVoiceTimbre, suggestFor,
  type Span,
} from '../app/ops';

export type StepKind = 'start' | 'feel' | 'voice' | 'colour' | 'shape' | 'play' | 'ending' | 'done';

/** What an option's picture shows (drawn by the UI from real data). */
export type Art =
  | { kind: 'groove'; preset: string | null }
  | { kind: 'timbre'; timbre: string }
  | { kind: 'chord'; color: string; upper: number[]; bass: number | null; cat?: Category }
  | { kind: 'perf'; perf: PerfId }
  | { kind: 'sketch'; id: string; colors: string[] }
  | { kind: 'entry'; icon: string };

export interface WizOption {
  id: string;
  name: string;
  hint?: string;
  art: Art;
  /** The work after choosing this (null = nothing to apply, e.g. an entry that opens a dialog). */
  result: Project | null;
  /** What to play when tapped. */
  listen: { kind: 'loop' } | { kind: 'span'; span: Span } | { kind: 'groove' };
  /** Groove settings to switch on while previewing / after choosing. */
  groove?: { on: boolean; preset?: string; bpm?: number };
  /** Jump: e.g. a sketch fills every colour step at once. */
  jumpTo?: StepKind;
}

export interface StepDef {
  kind: StepKind;
  /** The question (one per step). */
  ask: string;
  /** Short name for the progress dots. */
  name: string;
  /** Pages of options available (換一批). */
  pages: number;
  /** The span this step works on, if any. */
  span?: Span;
  /** Index among colour steps (0 = first colour). */
  slot?: number;
}

export interface FlowCtx {
  seed: number;
  page: number;
  privates?: SwatchDef[];
}

const BAR = TICKS_PER_BAR;

/** The steps for a work of this length (one colour step per bar except the last). */
export function stepsFor(p: Project): StepDef[] {
  const bars = Math.max(1, Math.ceil(p.lengthTicks / BAR));
  const steps: StepDef[] = [
    { kind: 'feel', ask: '想要什麼樣的身體感？', name: '身體感', pages: 2 },
    { kind: 'voice', ask: '和聲用什麼聲音？', name: '聲音', pages: 2 },
  ];
  for (let i = 0; i < Math.max(1, bars - 1); i++) {
    const span = { start: i * BAR, end: Math.min(p.lengthTicks, (i + 1) * BAR) };
    steps.push({ kind: 'colour', ask: i === 0 ? (melodyNotes(p).length ? '你的旋律下面，第一個顏色？' : '第一個顏色？') : '接下來呢？', name: `第 ${i + 1} 格`, pages: 3, span, slot: i });
  }
  steps.push({ kind: 'shape', ask: '挑一格，讓它更像你想要的', name: '調一格', pages: 3 });
  steps.push({ kind: 'play', ask: '這些顏色怎麼演奏？', name: '演奏', pages: 3 });
  if (bars > 1) steps.push({ kind: 'ending', ask: '最後一格要怎麼結束？', name: '結尾', pages: 3, span: { start: (bars - 1) * BAR, end: p.lengthTicks } });
  steps.push({ kind: 'done', ask: '完成了。要怎麼留下它？', name: '完成', pages: 1 });
  return steps;
}

const ext = (p: Project) => (p.extensions?.[EXT] as Record<string, unknown> | undefined) ?? {};
const withGroove = (p: Project, g: Record<string, unknown>): Project => ({ ...p, extensions: { ...(p.extensions ?? {}), [EXT]: { ...ext(p), groove: { version: 1, volume: 0.5, preset: 'velvet', variant: 0, swing: null, density: 1, dynamics: 0.5, ...((ext(p).groove as object) ?? {}), ...g } } } });

// ── step option builders (pure) ──

const FEELS: string[][] = [['velvet', 'lazy', 'floating'], ['jazz', 'bossa', 'dream']];

function feelOptions(p: Project, c: FlowCtx): WizOption[] {
  const ids = (FEELS[c.page % FEELS.length] ?? FEELS[0]).filter((id) => grooveById(id));
  const fill = GROOVES.filter((g) => !ids.includes(g.id)).map((g) => g.id);
  while (ids.length < 3 && fill.length) ids.push(fill.shift()!);
  const out: WizOption[] = ids.slice(0, 3).map((id) => {
    const g = grooveById(id)!;
    const bpm = Math.min(110, Math.max(64, g.suggestedBpm));
    return { id: `g:${id}`, name: g.name, hint: g.feel, art: { kind: 'groove', preset: id }, result: withGroove({ ...p, tempoBpm: bpm }, { on: true, preset: id }), listen: { kind: 'groove' }, groove: { on: true, preset: id, bpm } };
  });
  out.push({ id: 'g:none', name: '不要鼓，慢一點', hint: '只有和聲，像在房間裡慢慢彈', art: { kind: 'groove', preset: null }, result: withGroove({ ...p, tempoBpm: 72 }, { on: false }), listen: { kind: 'loop' }, groove: { on: false, bpm: 72 } });
  return out;
}

const VOICES = [['felt', 'velvet', 'amber'], ['lantern', 'glass', 'mist']];
const VOICE_HINT: Record<string, string> = { felt: '柔軟的鋼琴', velvet: '一層溫暖的布', amber: '有彈性的電鋼琴', lantern: '像風琴，帶一點亮光', glass: '清透的鐘聲', mist: '慢慢浮現的長音' };

function voiceOptions(p: Project, c: FlowCtx): WizOption[] {
  return VOICES[c.page % VOICES.length].map((t) => ({
    id: `v:${t}`, name: '', hint: VOICE_HINT[t], art: { kind: 'timbre', timbre: t },
    result: setVoiceTimbre(p, 'harmony', t), listen: { kind: 'loop' },
  }));
}

const FIRST_SETS = [['photo', 'dawn', 'rain'], ['float', 'window', 'letter'], ['afternoon', 'dusk', 'water']];

function colourOptions(p: Project, step: StepDef, c: FlowCtx): WizOption[] {
  const span = step.span!;
  const hasMel = melodyNotes(p).some((n) => n.startTick < span.end && n.startTick + n.durationTicks > span.start);
  const opts: WizOption[] = [];
  if (step.slot === 0 && !hasMel && !regionsOf(p).some((r) => r.start < span.start)) {
    // nothing to lean on yet: three contrasting colours at the palette's home
    for (const id of FIRST_SETS[c.page % FIRST_SETS.length]) {
      const def = swatchById(id)!;
      const r = regionForSwatch(p, def, span, { seed: c.seed });
      const q = place(p, r).project;
      if (q) opts.push({ id: `c:${id}`, name: def.name, hint: def.hint, art: { kind: 'chord', color: def.color, upper: r.upper, bass: r.bass }, result: q, listen: { kind: 'span', span } });
    }
    return opts;
  }
  const items = suggestFor(p, span, c.seed + c.page * 7919, { privateDefs: c.privates, want: ['continue', 'turn', 'suspend'] });
  for (const it of items) {
    const r = regionFromCandidate(p, it, span);
    const q = place(p, r).project;
    if (q) opts.push({ id: `c:${it.swatch.id}:${it.root}`, name: it.swatch.name, hint: `${CATEGORY_NAMES[it.category]}：${it.reason}`, art: { kind: 'chord', color: it.swatch.color, upper: it.upper, bass: it.bass, cat: it.category }, result: q, listen: { kind: 'span', span: { start: Math.max(0, span.start - BAR), end: span.end } } });
  }
  return opts;
}

/** A shortcut offered on colour steps: fill all remaining colours from a sketch (then jump to 調一格). */
export function sketchShortcuts(p: Project, step: StepDef, c: FlowCtx): WizOption[] {
  const span = step.span!;
  const ids = [['qa', 'float', 'unsaid'], ['roundtrip', 'shadow', 'twocolor'], ['sink', 'swerve', 'qa']][c.page % 3];
  return ids.map((id) => {
    const def = SKETCHES.find((s) => s.id === id)!;
    const chords = buildSketch(def, { lengthTicks: p.lengthTicks, melody: melodyNotes(p), root: p.assistance.rootPitchClass, scale: p.assistance.scaleIntervals, mode: p.assistance.mode, seed: c.seed + c.page, voicing: undefined })
      .filter((ch) => ch.start >= span.start);
    const q = applySketch(p, chords, id);
    return { id: `s:${id}`, name: def.name, hint: def.hint, art: { kind: 'sketch', id, colors: chords.map((ch) => ch.swatch.color) }, result: q, listen: { kind: 'loop' }, jumpTo: 'shape' as StepKind };
  });
}

/** Which strip 「調一格」 works on: the one the user selected, else the one under the longest melody note, else the first. */
export function shapeTarget(p: Project, selected: string | null): HarmonyRegion | null {
  const rs = regionsOf(p).filter((r) => r.upper.length);
  if (!rs.length) return null;
  const sel = rs.find((r) => r.id === selected);
  if (sel) return sel;
  const mel = melodyNotes(p);
  let best = rs[0];
  let bestLen = -1;
  for (const r of rs) {
    const len = Math.max(0, ...mel.filter((n) => n.startTick >= r.start && n.startTick < r.start + r.dur).map((n) => n.durationTicks));
    if (len > bestLen) { bestLen = len; best = r; }
  }
  return best;
}

function shapeOptions(p: Project, c: FlowCtx, selected: string | null): WizOption[] {
  const r = shapeTarget(p, selected);
  if (!r) return [];
  const span = { start: r.start, end: r.start + r.dur };
  const listen = { kind: 'span' as const, span };
  const variants: Array<[string, string, string, Project]> = [];
  const add = (id: string, name: string, hint: string, q: Project) => { if (q !== p) variants.push([id, name, hint, q]); };
  if (c.page % 3 === 0) {
    add('open', '散開一點', '同樣的聲音，拉開距離', editRegion(p, r.id, { voicing: { spread: r.voicing.spread === 'close' ? 'open' : 'wide' } }));
    add('bass', '換一個底色', '上面不動，只換最低的音', editRegion(p, r.id, { voicing: { bass: r.voicing.bass === 'third' ? 'fifth' : 'third' } }));
    add('thick', '厚一點', '多幾個聲音一起響', editRegion(p, r.id, { voicing: { thickness: Math.min(2, r.voicing.thickness + 1) } }));
  } else {
    // mix in a contrasting colour: real pitch options, keep the most different two
    const others = c.page % 3 === 1 ? ['bluepane', 'moonedge', 'frosted'] : ['farhills', 'glow', 'unsaid'];
    for (const id of others) {
      const def = swatchById(id)!;
      const b = regionForSwatch(p, def, span, { exceptId: r.id });
      const { options } = mixOptions({ upper: r.upper, bass: r.bass }, { upper: b.upper, bass: b.bass });
      const o = options.find((x) => x.id.startsWith('add-')) ?? options.find((x) => x.id === 'keep-common') ?? options[0];
      if (!o) continue;
      add(`mix:${id}`, `染上${def.name}`, o.hint, putRegion(p, harmonyOf(p)!, { ...r, upper: o.chord.upper, bass: o.chord.bass, custom: true, source: { kind: 'mix', reason: `${o.name}（${def.name}）` } }));
    }
  }
  return variants.map(([id, name, hint, q]) => {
    const nr = regionsOf(q).find((x) => x.start === r.start)!;
    return { id: `sh:${id}`, name, hint, art: { kind: 'chord', color: nr.swatch.color, upper: nr.upper, bass: nr.bass }, result: q, listen };
  });
}

const PLAYS: PerfId[][] = [['held', 'rain', 'swing'], ['ripple', 'sparse', 'breath'], ['cut', 'rain', 'held']];
const PLAY_HINT: Record<PerfId, string> = { held: '一起響，撐滿整格', rain: '從低到高一個一個落下', ripple: '每拍輕輕重複', swing: '低音和上方輪流出現', sparse: '只在幾個點上發聲', breath: '慢慢進來，慢慢離開', cut: '短促、有切分' };
const PLAY_NAME: Record<PerfId, string> = { held: '平塗', rain: '雨落', ripple: '漣漪', swing: '搖擺', sparse: '留白', breath: '呼吸', cut: '切光' };

function playOptions(p: Project, c: FlowCtx): WizOption[] {
  return PLAYS[c.page % PLAYS.length].map((perf) => {
    let q = p;
    for (const r of regionsOf(p)) if (r.upper.length) q = editRegion(q, r.id, { perf });
    return { id: `p:${perf}`, name: PLAY_NAME[perf], hint: PLAY_HINT[perf], art: { kind: 'perf', perf }, result: q, listen: { kind: 'loop' } };
  });
}

function endingOptions(p: Project, step: StepDef, c: FlowCtx): WizOption[] {
  const span = step.span!;
  const opts: WizOption[] = [];
  const want: Category[][] = [['settle', 'suspend'], ['suspend', 'settle'], ['settle', 'turn']];
  const items = suggestFor(p, span, c.seed + 31 * c.page, { privateDefs: c.privates, want: want[c.page % 3] });
  const names: Record<string, string> = { settle: '回家', suspend: '懸著', turn: '轉個彎停下' };
  for (const it of items) {
    const r = regionFromCandidate(p, it, span, regionsOf(p).find((x) => x.upper.length)?.perf);
    const q = place(p, r).project;
    if (q) opts.push({ id: `e:${it.category}:${it.swatch.id}`, name: names[it.category] ?? it.swatch.name, hint: `${it.swatch.name}：${it.reason}`, art: { kind: 'chord', color: it.swatch.color, upper: it.upper, bass: it.bass, cat: it.category }, result: q, listen: { kind: 'span', span: { start: Math.max(0, span.start - BAR), end: span.end } } });
  }
  // a real silence as the ending
  const breath = swatchById('breath')!;
  const q = place(p, makeRegion({ start: span.start, dur: span.end - span.start, swatch: snapOf(breath), root: 0, source: { kind: 'swatch' } })).project;
  if (q) opts.push({ id: 'e:rest', name: '安靜', hint: '最後一格留白，讓聲音自己散掉', art: { kind: 'chord', color: breath.color, upper: [], bass: null }, result: q, listen: { kind: 'span', span: { start: Math.max(0, span.start - BAR), end: span.end } } });
  return opts;
}

/** Options for a step. Pure: the same work, step, seed and page give the same options. */
export function optionsFor(p: Project, step: StepDef, c: FlowCtx, selected: string | null = null): WizOption[] {
  switch (step.kind) {
    case 'feel': return feelOptions(p, c);
    case 'voice': return voiceOptions(p, c);
    case 'colour': return colourOptions(p, step, c);
    case 'shape': return shapeOptions(p, c, selected);
    case 'play': return playOptions(p, c);
    case 'ending': return endingOptions(p, step, c);
    default: return [];
  }
}

/** Is the step's span already coloured (e.g. the user placed a chip by hand)? */
export function spanFilled(p: Project, span: Span | undefined): boolean {
  if (!span) return false;
  return regionsOf(p).some((r) => r.start <= span.start && r.start + r.dur >= Math.min(span.end, span.start + 1));
}
