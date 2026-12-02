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
import { GROOVE_META } from '@core/library/grooves-lib01';
import { TIMBRE_META } from '@core/library/timbres-lib01';
import { TIMBRES, HARMONY_TIMBRES, timbreById } from '@core/audio/patches';
import { swatchById, type SwatchDef } from '@core/harmony/swatches';
import { mixOptions } from '@core/harmony/mixer';
import { SKETCHES, buildSketch } from '@core/harmony/sketches';
import { CATEGORY_NAMES, type Category } from '@core/harmony/context';
import { harmonyOf, makeRegion, putRegion, snapOf, withHarmony, type HarmonyRegion } from '@core/harmony/model';
import { RECIPES, recipeById } from '../blueprint/recipes';
import { RECIPE_META } from '../blueprint/recipes-lib01';
import { explore, WHY_NAMES } from '@core/library/explore';
import { applyBlueprint, realize } from '../blueprint/blueprint';
import { drawForMelody, drawRandom, TENDENCY_NAMES } from '../blueprint/draw';
import { alchemy, TOOLS, type ToolId } from '../blueprint/alchemy';
import { captureBlueprint } from '../blueprint/blueprint';
import { breed, startNode, NO_LOCKS } from '../blueprint/breed';
import { drawCard, type CardId } from '../blueprint/surprise';
import { enterWorld, WORLDS } from '../blueprint/worlds';
import { ENDING_NAMES, JUNCTION_NAMES, journeyOf, materialize, newSection, type Ending, type Journey, type Junction } from '../blueprint/journey';
import type { PerfId } from '@core/harmony/performance';
import {
  applySketch, editRegion, melodyNotes, place, regionForSwatch, regionFromCandidate, regionsOf, setVoiceTimbre, suggestFor,
  type Span,
} from '../app/ops';

export type StepKind = 'start' | 'feel' | 'voice' | 'colour' | 'shape' | 'play' | 'ending' | 'done'
  // Phase 2.1 journeys
  | 'draw' | 'blind' | 'fit' | 'alchemy' | 'collect' | 'breed' | 'surprise' | 'world' | 'journey' | 'bridge' | 'finale' | 'mutate';

/** What an option's picture shows (drawn by the UI from real data). */
export type Art =
  | { kind: 'groove'; preset: string | null }
  | { kind: 'timbre'; timbre: string }
  | { kind: 'chord'; color: string; upper: number[]; bass: number | null; cat?: Category }
  | { kind: 'perf'; perf: PerfId }
  | { kind: 'sketch'; id: string; colors: string[] }
  | { kind: 'entry'; icon: string }
  | { kind: 'recipe'; cells: Array<{ start: number; dur: number; color: string; upper: number[]; bass: number | null }>; length: number; tag?: string }
  | { kind: 'blind'; n: number };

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
  /** Something to do on 「下一步」 besides committing the result. */
  action?: 'collect';
  /** Said after choosing (e.g. the name behind a blind pick). */
  reveal?: string;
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
  /** Keep the work's tempo when choosing drums (journeys that started from a recipe). */
  keepTempo?: boolean;
}

const BAR = TICKS_PER_BAR;

/** Phase 2.1 journeys: each is a route of steps; the words live here so a story version can swap them. */
export function journeySteps(entry: string): StepDef[] | null {
  const done: StepDef = { kind: 'done', ask: '完成了。要怎麼留下它？', name: '完成', pages: 1 };
  const feel: StepDef = { kind: 'feel', ask: '要不要加上鼓？', name: '鼓點', pages: 4 };
  const voice: StepDef = { kind: 'voice', ask: '和聲用什麼聲音？', name: '音色', pages: 4 };
  const alc: StepDef = { kind: 'alchemy', ask: '想讓它往哪裡變？', name: '改造', pages: 3 };
  switch (entry) {
    case 'noidea': return [{ kind: 'draw', ask: '先聽聽看，喜歡哪一組？', name: '抽和聲', pages: 4 }, alc, feel, voice, done];
    case 'mymelody': return [{ kind: 'fit', ask: '你的旋律下面，哪一組最像你想要的？', name: '找和聲', pages: 3 }, { ...alc, ask: '鎖住喜歡的格子，其他的再改一改', name: '鎖與改' }, voice, done];
    case 'taste': return [{ kind: 'blind', ask: '只用耳朵選：哪一個讓你想再聽一次？', name: '盲聽', pages: 4 }, { kind: 'collect', ask: '要把它收進你的收藏嗎？', name: '收藏', pages: 1 }, alc, { kind: 'breed', ask: '從它長出三個孩子，挑一個', name: '育種', pages: 3 }, done];
    case 'story': return [
      { kind: 'draw', ask: '先選一個開場', name: '開場', pages: 4 },
      { kind: 'journey', ask: '接下來的旅程往哪裡走？', name: '段落', pages: 3 },
      { kind: 'bridge', ask: '段落之間怎麼接？', name: '交界', pages: 1 },
      { kind: 'finale', ask: '最後怎麼結束？', name: '結尾', pages: 1 },
      done,
    ];
    case 'weird': return [
      { kind: 'draw', ask: '先抽一個骨架', name: '骨架', pages: 4 },
      { kind: 'surprise', ask: '翻一張驚喜卡', name: '驚喜', pages: 3 },
      { kind: 'mutate', ask: '再大膽一點？', name: '變異', pages: 3 },
      { kind: 'world', ask: '把它放到哪個世界？', name: '世界', pages: 3 },
      { kind: 'collect', ask: '要收藏這個實驗嗎？', name: '收藏', pages: 1 },
      done,
    ];
    default: return null;
  }
}

/** The steps for a work of this length (one colour step per bar except the last). */
export function stepsFor(p: Project): StepDef[] {
  const bars = Math.max(1, Math.ceil(p.lengthTicks / BAR));
  const steps: StepDef[] = [
    { kind: 'feel', ask: '想要什麼樣的身體感？', name: '身體感', pages: 4 },
    { kind: 'voice', ask: '和聲用什麼聲音？', name: '聲音', pages: 4 },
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
  // after the original pages: library rounds (a familiar, a refined/bold, an exploratory groove)
  const lib = c.page >= FEELS.length ? explore(GROOVES, (id) => GROOVE_META[id], 'groove', c.seed + c.page).map((x) => x.item.id) : null;
  const ids = (lib ?? FEELS[c.page % FEELS.length] ?? FEELS[0]).filter((id) => grooveById(id));
  const fill = GROOVES.filter((g) => !ids.includes(g.id)).map((g) => g.id);
  while (ids.length < 3 && fill.length) ids.push(fill.shift()!);
  const out: WizOption[] = ids.slice(0, 3).map((id) => {
    const g = grooveById(id)!;
    const bpm = c.keepTempo ? p.tempoBpm : Math.min(110, Math.max(64, g.suggestedBpm));
    return { id: `g:${id}`, name: g.name, hint: g.feel, art: { kind: 'groove', preset: id }, result: withGroove({ ...p, tempoBpm: bpm }, { on: true, preset: id }), listen: { kind: 'groove' }, groove: { on: true, preset: id, bpm } };
  });
  if (c.keepTempo) out.push({ id: 'g:none', name: '不要鼓', hint: '只有和聲', art: { kind: 'groove', preset: null }, result: withGroove(p, { on: false }), listen: { kind: 'loop' }, groove: { on: false } });
  else out.push({ id: 'g:none', name: '不要鼓，慢一點', hint: '只有和聲，像在房間裡慢慢彈', art: { kind: 'groove', preset: null }, result: withGroove({ ...p, tempoBpm: 72 }, { on: false }), listen: { kind: 'loop' }, groove: { on: false, bpm: 72 } });
  return out;
}

const VOICES = [['felt', 'velvet', 'amber'], ['lantern', 'glass', 'mist']];
const VOICE_HINT: Record<string, string> = { felt: '柔軟的鋼琴', velvet: '一層溫暖的布', amber: '有彈性的電鋼琴', lantern: '像風琴，帶一點亮光', glass: '清透的鐘聲', mist: '慢慢浮現的長音' };

/** Timbre families that can hold chords. */
const CHORD_FAMILIES = ['piano', 'epiano', 'organ', 'pad', 'strings', 'mallet', 'guitar', 'texture', 'brass', 'woodwind'];
function voiceOptions(p: Project, c: FlowCtx): WizOption[] {
  const lib = c.page >= VOICES.length
    ? explore([...TIMBRES, ...HARMONY_TIMBRES], (id) => TIMBRE_META[id], 'timbre', c.seed + c.page, { filter: (_, m) => !!m && CHORD_FAMILIES.includes(m.family) && m.role !== 'bass' }).map((x) => x.item.id)
    : null;
  return (lib ?? VOICES[c.page % VOICES.length]).map((t) => ({
    id: `v:${t}`, name: '', hint: VOICE_HINT[t] ?? timbreById(t)?.feel, art: { kind: 'timbre', timbre: t },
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

// ── Phase 2.1 journeys ──

const recipeArt = (p: Project, tag?: string): Art => ({ kind: 'recipe', cells: regionsOf(p).map((r) => ({ start: r.start, dur: r.dur, color: r.upper.length ? r.swatch.color : '#F6F2EA', upper: r.upper, bass: r.bass })), length: p.lengthTicks, tag });

/** The work with a recipe: on a blank canvas it sets length, tempo and timbre; under a melody it loops to the melody's length. */
export function recipeResult(p: Project, id: string, transpose = 0): Project {
  const bp = realize(recipeById(id)!, { transpose });
  if (melodyNotes(p).length) return applyBlueprint(p, bp, { at: 0, fill: p.lengthTicks, timbres: true }).project;
  const blank: Project = { ...p, title: p.title.startsWith('未命名') ? bp.name : p.title, lengthTicks: bp.lengthTicks, notes: [], extensions: { ...(p.extensions ?? {}) } };
  const cleared = harmonyOf(p) ? withHarmony(blank, { ...harmonyOf(p)!, regions: [] }) : blank;
  return applyBlueprint(cleared, bp, { at: 0, tempo: true, timbres: true, grow: true }).project;
}

function drawStepOptions(p: Project, c: FlowCtx, blind: boolean): WizOption[] {
  // a familiar, a refined/bold and an exploratory recipe each round (favourites sometimes; hidden / disliked never)
  const picks = explore(RECIPES, (id) => RECIPE_META[id], 'recipe', c.seed + c.page * 7919);
  const cards = picks.map((x) => ({ recipeId: x.item.id, transpose: 0, why: x.why }));
  return cards.map((card, i) => {
    const r = recipeById(card.recipeId)!;
    const q = recipeResult(p, r.id, card.transpose);
    return blind
      ? { id: `b:${r.id}`, name: ['一', '二', '三'][i], hint: '', art: { kind: 'blind', n: i + 1 }, result: q, listen: { kind: 'loop' }, reveal: `剛剛選的是「${r.name}」` }
      : { id: `d:${r.id}`, name: r.name, hint: [WHY_NAMES[card.why], `${r.lengthTicks / TICKS_PER_BAR} 小節`].filter(Boolean).join(' · '), art: recipeArt(q), result: q, listen: { kind: 'loop' } };
  });
}

function fitStepOptions(p: Project, c: FlowCtx): WizOption[] {
  const seen: string[] = [];
  let r = drawForMelody(p, { mode: 'melody', seed: c.seed });
  for (let k = 0; k < c.page; k++) { seen.push(...r.cards.map((x) => x.recipeId)); r = drawForMelody(p, { mode: 'melody', seed: c.seed + k + 1, exclude: seen }); }
  return r.cards.map((card) => {
    const rec = recipeById(card.recipeId)!;
    const q = recipeResult(p, rec.id, card.transpose);
    return { id: `f:${rec.id}:${card.transpose}`, name: rec.name, hint: card.reason, art: recipeArt(q, card.tendency ? TENDENCY_NAMES[card.tendency] : undefined), result: q, listen: { kind: 'loop' } };
  });
}

/** Three tools per page; each option is that tool's first real variant on the whole piece (locked strips stay). */
const ALCHEMY_PAGES: Array<Array<[ToolId, string]>> = [
  [['density', 'density:+1'], ['foreign', 'foreign:borrowed'], ['gravity', 'gravity:third']],
  [['clear', 'clear:air'], ['suspense', 'suspense:avoid'], ['detour', 'detour:dom']],
  [['wild', 'wild:2:0'], ['reverse', 'reverse:swap'], ['smooth', 'smooth:bold']],
];

function alchemyStepOptions(p: Project, c: FlowCtx): WizOption[] {
  const a = p.assistance;
  const opts: WizOption[] = [];
  for (const [tool, want] of ALCHEMY_PAGES[c.page % ALCHEMY_PAGES.length]) {
    const r = alchemy(p, { start: 0, end: p.lengthTicks }, tool, { seed: c.seed, home: a.rootPitchClass, minor: a.scaleIntervals.includes(3) && !a.scaleIntervals.includes(4) });
    const v = r.variants.find((x) => x.id === want) ?? r.variants[0];
    if (!v) continue;
    const t = TOOLS.find((x) => x.id === tool)!;
    opts.push({ id: `a:${v.id}`, name: `${t.name}：${v.name}`, hint: v.hint, art: recipeArt(v.project), result: v.project, listen: { kind: 'loop' } });
  }
  return opts;
}

function breedStepOptions(p: Project, c: FlowCtx): WizOption[] {
  const bp = captureBlueprint(p, { start: 0, end: p.lengthTicks }, p.title, { kind: 'work' });
  if (!bp || !bp.regions.some((r) => r.upper.length)) return [];
  const strength = ([1, 2, 3] as const)[c.page % 3];
  const { children } = breed(startNode(bp, p.title), strength, c.seed + c.page, NO_LOCKS, p.assistance.rootPitchClass);
  return children.map((n, i) => {
    const q = applyBlueprint(p, n.blueprint, { at: 0, fill: p.lengthTicks }).project;
    return { id: `br:${i}:${c.page}`, name: ['孩子一', '孩子二', '孩子三'][i], hint: `${['改一點點', '改幾格', '大幅改變'][strength - 1]}：${n.hint ?? ''}`, art: recipeArt(q), result: q, listen: { kind: 'loop' } };
  });
}

function surpriseStepOptions(p: Project, c: FlowCtx): WizOption[] {
  const out: WizOption[] = [];
  const tried: CardId[] = [];
  for (let k = 0; k < 6 && out.length < 3; k++) {
    const r = drawCard(p, c.seed + c.page * 31 + k, p.assistance.rootPitchClass, tried);
    tried.push(r.card.id);
    if (r.project) out.push({ id: `sp:${r.card.id}`, name: r.card.name, hint: r.card.hint, art: recipeArt(r.project), result: r.project, listen: { kind: 'loop' } });
  }
  return out;
}

function mutateStepOptions(p: Project, c: FlowCtx): WizOption[] {
  const a = p.assistance;
  const strength = ([2, 3, 3] as const)[c.page % 3];
  const r = alchemy(p, { start: 0, end: p.lengthTicks }, 'wild', { seed: c.seed + c.page * 97, home: a.rootPitchClass, minor: false, strength });
  return r.variants.map((v) => ({ id: `mu:${v.id}`, name: v.name, hint: v.hint, art: recipeArt(v.project), result: v.project, listen: { kind: 'loop' } }));
}

function worldStepOptions(p: Project, c: FlowCtx): WizOption[] {
  if (!harmonyOf(p)) return [];
  return WORLDS.slice((c.page % 3) * 3, (c.page % 3) * 3 + 3).map((w) => {
    const q = enterWorld(p, w).project;
    return { id: `w:${w.id}`, name: w.name, hint: w.hint, art: { kind: 'timbre', timbre: w.harmony }, result: q, listen: { kind: 'loop' }, groove: { on: w.groove.on, preset: w.groove.preset } };
  });
}

const STORY_SHAPES: Array<{ draft: string; names: string[]; pick: (seed: number) => number }> = [
  { draft: 'trip', names: ['開場', '發展', '回到最初'], pick: () => 0 },
  { draft: 'shadow', names: ['明亮', '曖昧', '異色的明亮'], pick: () => 1 },
  { draft: 'bloom', names: ['少少的', '加入色彩', '開闊'], pick: () => 2 },
];

function journeyStepOptions(p: Project, c: FlowCtx): WizOption[] {
  const open = captureBlueprint(p, { start: 0, end: p.lengthTicks }, '開場', { kind: 'work' });
  if (!open) return [];
  const used = new Set<string>();
  const src = open.source.id;
  if (src) used.add(src);
  return STORY_SHAPES.map((shape, k) => {
    const ideas = drawRandom({ mode: 'random', seed: c.seed + c.page * 131 + k * 17, exclude: [...used] }).map((x) => x.recipeId);
    ideas.forEach((x) => used.add(x));
    const mid = realize(recipeById(ideas[0])!, { tempo: p.tempoBpm });
    // A′: the opening again for a 「回到最初」 shape, otherwise a third colour
    const last = shape.draft === 'trip' ? open : realize(recipeById(ideas[1])!, { tempo: p.tempoBpm });
    const j: Journey = { version: 1, ending: 'keep', sections: [newSection(shape.names[0], open), newSection(shape.names[1], mid), newSection(shape.names[2], last)] };
    const q = materialize({ ...p, lengthTicks: TICKS_PER_BAR }, j);
    return { id: `j:${shape.draft}:${c.page}`, name: shape.names.join(' → '), hint: `${mid.name}${shape.draft === 'trip' ? '，再回到開場' : `、${last.name}`}`, art: recipeArt(q), result: q, listen: { kind: 'loop' } };
  });
}

function bridgeStepOptions(p: Project): WizOption[] {
  const j = journeyOf(p);
  if (!j) return [];
  return (['direct', 'smooth', 'space'] as Junction[]).map((k) => {
    const q = materialize(p, { ...j, sections: j.sections.map((x) => ({ ...x, junction: k })) });
    return { id: `jn:${k}`, name: JUNCTION_NAMES[k], hint: k === 'direct' ? '一段結束，下一段馬上開始' : k === 'smooth' ? '每段最後半小節，先往下一段靠過去' : '每段最後半小節安靜下來', art: recipeArt(q), result: q, listen: { kind: 'loop' } };
  });
}

function finaleStepOptions(p: Project): WizOption[] {
  const j = journeyOf(p);
  if (!j) return [];
  return (['home', 'space', 'hang', 'keep'] as Ending[]).map((k) => {
    const q = materialize(p, { ...j, ending: k });
    return { id: `fe:${k}`, name: ENDING_NAMES[k], hint: k === 'home' ? '最後一格回到家' : k === 'space' ? '最後半小節留白' : k === 'hang' ? '停在懸著的地方' : '最後一格不變', art: recipeArt(q), result: q, listen: { kind: 'loop' } };
  });
}

function collectStepOptions(): WizOption[] {
  return [
    { id: 'k:yes', name: '收藏它', hint: '放進「收藏」，以後隨時可以再用', art: { kind: 'entry', icon: 'heart' }, result: null, listen: { kind: 'loop' }, action: 'collect' },
    { id: 'k:no', name: '先不要', hint: '直接往下走', art: { kind: 'entry', icon: 'right' }, result: null, listen: { kind: 'loop' } },
  ];
}

/** Options for a step. Pure: the same work, step, seed and page give the same options. */
export function optionsFor(p: Project, step: StepDef, c: FlowCtx, selected: string | null = null): WizOption[] {
  switch (step.kind) {
    case 'draw': return drawStepOptions(p, c, false);
    case 'blind': return drawStepOptions(p, c, true);
    case 'fit': return fitStepOptions(p, c);
    case 'alchemy': return alchemyStepOptions(p, c);
    case 'collect': return collectStepOptions();
    case 'breed': return breedStepOptions(p, c);
    case 'surprise': return surpriseStepOptions(p, c);
    case 'mutate': return mutateStepOptions(p, c);
    case 'world': return worldStepOptions(p, c);
    case 'journey': return journeyStepOptions(p, c);
    case 'bridge': return bridgeStepOptions(p);
    case 'finale': return finaleStepOptions(p);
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
