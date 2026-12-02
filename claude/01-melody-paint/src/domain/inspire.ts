/**
 * Candidate builder (pure). Turns a dice / stamp / sketch spec into concrete,
 * editable notes plus any voice that has to be created for them. Nothing here
 * modifies the project; `applyCandidate` produces the merged project that the
 * UI previews and that "accept" commits as ONE history step.
 */
import { DEFAULT_TIMBRE } from '../audio/patches';
import { noteEnd } from './music';
import { addTrack } from './project';
import * as ops from './ops';
import { generateFromReference, generatePhrase, PHRASE_VERSION, type DiceUse, type PhraseEvent, type PhraseOptions } from './phrase';
import { generateStrategy, strategyById, STRATEGY_VERSION } from './strategies';
import { guideEvents, type GuideProvider, type GuideStrength } from '../harmony/guide';
import { backingOf } from '../harmony/backings';
import { harmonyOf } from '../harmony/model';
import { alignStart, anchorAt, fitRegister, harmonize, nearbyNotes, placePhrase, registerFor, ROLE_VELOCITY, roleOf, thinAgainst, type MagnetSettings, type VoiceRole } from './magnet';
import { stepPitch } from './scales';
import { realizeStamp, ROLE_TRACK, STAMP_VERSION, type StampDef } from './stamps';
import { EXT, type Note, type Patch, type Project, type Track, type TrackExt } from './types';

export type Overlap = 'layer' | 'replace';

export interface DiceSpec {
  kind: 'dice';
  group: string;
  use: DiceUse;
  options: PhraseOptions;
  seed: number;
  refIds: string[];
  /** User moved it: explicit start tick. */
  start?: number;
  steps: number;
  overlap: Overlap;
  /** Sketch section this candidate was made for (P1), if any. */
  sketch?: string;
  /** Restrict to a region (sketch demos). */
  region?: [number, number];
  /** Put it on the answer voice (sketch "答" sections). */
  voice?: 'answer';
  /** Library Expansion Vol. 01: generate with this strategy (domain/strategies.ts) instead of a personality. */
  strategy?: string;
}

export interface StampSpec {
  kind: 'stamp';
  group: string;
  stamp: StampDef;
  /** 'exact' keeps a private stamp's semitones, 'context' maps it to the current palette. */
  adapt: 'exact' | 'context';
  anchorTick?: number;
  anchorPitch?: number;
  explicitHeight: boolean;
  stretch: number;
  steps: number;
  mirrorTime: boolean;
  mirrorPitch: boolean;
  variant: number;
  refIds: string[];
  overlap: Overlap;
  /** Private stamps carry their own exact events. */
  exact?: Array<{ t: number; d: number; p: number; v: number; curve?: Note['pitchCurve'] }>;
  sourceId?: string;
}

export type CandidateSpec = DiceSpec | StampSpec;

export interface BuildCtx {
  view: { low: number; high: number };
  magnet: MagnetSettings;
  activeTrackId: string;
  cursorTick: number;
  previousSignature?: string;
  /** Phase 1.2: the backing's harmony; new material leans on it (only when the harmony magnet is on). */
  guide?: { provider: GuideProvider; strength: GuideStrength } | null;
}

export interface Built {
  notes: Note[];
  newTracks: Track[];
  newPatches: Patch[];
  targetTrackId: string;
  start: number;
  end: number;
  /** Notes already on the target track that the candidate overlaps. */
  overlapCount: number;
  label: string;
  message?: string;
  signature: string;
  /** Effective phrase options after shortening. */
  bars?: number;
}

const ROLE_NAME: Record<VoiceRole, string> = { lead: '主角', bg: '背景', deco: '裝飾', answer: '回應' };
const ROLE_TIMBRE: Record<VoiceRole, string> = { lead: DEFAULT_TIMBRE, bg: 'deep', deco: 'glass', answer: 'breath' };

/** Find a voice with this role, or describe the one that would be created (not added yet). */
export function resolveTrack(p: Project, role: VoiceRole, activeTrackId: string, timbre?: string): { project: Project; trackId: string; created: boolean } {
  if (role === 'lead') {
    const active = p.tracks.find((t) => t.id === activeTrackId);
    if (active && roleOf(p, active.id) === 'lead') return { project: p, trackId: active.id, created: false };
    const lead = p.tracks.find((t) => roleOf(p, t.id) === 'lead');
    return { project: p, trackId: (lead ?? p.tracks[0]).id, created: false };
  }
  const existing = p.tracks.find((t) => (t.extensions?.[EXT] as (TrackExt & { role?: string }) | undefined)?.role === role);
  if (existing) return { project: p, trackId: existing.id, created: false };
  const r = addTrack(p, timbre ?? ROLE_TIMBRE[role]);
  const project: Project = {
    ...r.project,
    tracks: r.project.tracks.map((t) => (t.id === r.trackId ? { ...t, name: ROLE_NAME[role], gain: role === 'bg' ? 0.62 : role === 'deco' ? 0.55 : 0.68, extensions: { ...(t.extensions ?? {}), [EXT]: { role } } } : t)),
  };
  return { project, trackId: r.trackId, created: true };
}

const shiftSteps = (evs: PhraseEvent[], steps: number, a: Project['assistance']): PhraseEvent[] => {
  if (!steps) return evs;
  return evs.map((e) => {
    let p = e.pitch;
    for (let i = 0; i < Math.abs(steps); i++) p = stepPitch(p, steps > 0 ? 1 : -1, a.pitchSnap === 'off' ? { ...a, pitchSnap: 'scale' } : a);
    if (a.pitchSnap === 'off') p += e.pitch - Math.round(e.pitch);
    return { ...e, pitch: Math.max(0, Math.min(127, Math.round(p * 10000) / 10000)) };
  });
};

function toNotes(evs: PhraseEvent[], trackId: string, group: string, prov: Record<string, unknown>, lengthTicks: number, velScale = 1): Note[] {
  const out: Note[] = [];
  evs.forEach((e, i) => {
    const start = Math.max(0, Math.round(e.tick));
    if (start >= lengthTicks) return;
    const dur = Math.min(Math.max(1, Math.round(e.dur)), lengthTicks - start);
    if (dur < 1) return;
    const n: Note = {
      id: `${group}.${i.toString(36)}`,
      trackId,
      startTick: start,
      durationTicks: dur,
      pitch: Math.max(0, Math.min(127, e.pitch)),
      velocity: Math.max(0.02, Math.min(1, Math.round(e.vel * velScale * 1000) / 1000)),
      extensions: { [EXT]: { insp: { ...prov, g: group } } },
    };
    if (e.curve) {
      const c = e.curve.filter((x) => x.tickOffset <= dur);
      if (c.length && c[0].tickOffset === 0 && c.some((x) => x.semitones !== 0)) n.pitchCurve = c;
    }
    out.push(n);
  });
  return out;
}

function diffNew(before: Project, after: Project) {
  const tIds = new Set(before.tracks.map((t) => t.id));
  const pIds = new Set(before.patches.map((t) => t.id));
  return { newTracks: after.tracks.filter((t) => !tIds.has(t.id)), newPatches: after.patches.filter((x) => !pIds.has(x.id)) };
}

export function buildCandidate(p: Project, spec: CandidateSpec, ctx: BuildCtx): Built | { error: string } {
  const ref = p.notes.filter((n) => spec.refIds.includes(n.id)).sort((a, b) => a.startTick - b.startTick);
  return spec.kind === 'dice' ? buildDice(p, spec, ctx, ref) : buildStamp(p, spec, ctx, ref);
}

function buildDice(p: Project, spec: DiceSpec, ctx: BuildCtx, ref: Note[]): Built | { error: string } {
  const a = p.assistance;
  const m = ctx.magnet;
  const strat = spec.strategy ? strategyById(spec.strategy) : undefined;
  const usesRef = strat ? strat.refUse === 'required' : spec.use === 'continue' || spec.use === 'answer' || spec.use === 'ornament' || spec.use === 'vary';
  if (usesRef && !ref.length) return { error: '先選一段旋律（選取工具框起來），或改用「靈感」。' };
  const opts: PhraseOptions = { ...spec.options };
  if (m.on && m.flavor === 'surprise') opts.surprise = Math.min(1, opts.surprise + 0.25);
  if (spec.use === 'wild') { opts.surprise = Math.max(opts.surprise, 0.8); }
  let role: VoiceRole = spec.use === 'ornament' ? 'deco' : 'lead';
  let work = p;
  let target: string;
  let message: string | undefined;
  const refEnd = ref.length ? Math.max(...ref.map(noteEnd)) : 0;
  const refStart = ref.length ? ref[0].startTick : 0;
  const refLen = Math.max(960, Math.ceil((refEnd - refStart) / 960) * 960);

  // which voice
  if (spec.use === 'answer') {
    const leadTrack = ref[0].trackId;
    const gapStart = Math.ceil(refEnd / 960) * 960;
    const room = placePhrase(p, leadTrack, gapStart, Math.round(refLen * 0.75), m);
    if (m.on && m.answer && room.fit === 'ok' && room.start <= gapStart + 3840) {
      target = leadTrack;
    } else {
      role = 'answer';
      const r = resolveTrack(p, 'answer', ctx.activeTrackId);
      work = r.project; target = r.trackId;
      message = r.created ? '主旋律後面沒有空位，回應放在新的「回應」聲部。' : '回應放在「回應」聲部。';
    }
  } else if (spec.use === 'ornament') {
    const r = resolveTrack(p, 'deco', ctx.activeTrackId);
    work = r.project; target = r.trackId;
    if (r.created) message = '裝飾放在新的「裝飾」聲部。';
  } else if (spec.voice === 'answer') {
    role = 'answer';
    const r = resolveTrack(p, 'answer', ctx.activeTrackId);
    work = r.project; target = r.trackId;
    if (r.created) message = '放在新的「回應」聲部。';
  } else {
    target = p.tracks.some((t) => t.id === ctx.activeTrackId) ? ctx.activeTrackId : p.tracks[0].id;
    role = roleOf(p, target);
  }

  // where
  let length = Math.round(Math.max(0.5, opts.bars) * 3840);
  let start: number;
  if (spec.start !== undefined) start = spec.start;
  else if (spec.use === 'ornament') start = refStart;
  else if (spec.use === 'answer' && target === ref[0].trackId) start = placePhrase(p, target, Math.ceil(refEnd / 960) * 960, Math.round(refLen * 0.75), m).start;
  else if (spec.use === 'answer') start = refStart + Math.max(960, Math.round(refLen / 2 / 960) * 960);
  else if (spec.region) start = spec.region[0];
  else {
    const from = usesRef ? Math.ceil(refEnd / 960) * 960 : ctx.cursorTick;
    if (usesRef) length = refLen;
    const pl = placePhrase(work, target, from, length, m);
    start = pl.start;
    if (pl.fit === 'shortened' && pl.bars && !usesRef) {
      opts.bars = pl.bars; length = Math.round(pl.bars * 3840);
      message = `空位不夠 ${spec.options.bars} 小節，先縮短成 ${pl.bars} 小節。也可以延長片段。`;
    } else if (pl.fit === 'overlap') {
      message = '這個聲部沒有足夠的空位：它會和原本的音重疊。可以選「疊加／取代」、移動它，或延長片段。';
    }
  }
  if (spec.region) { length = Math.min(length, spec.region[1] - start); opts.bars = Math.max(0.5, Math.floor((length / 3840) * 2) / 2); }
  start = Math.max(0, Math.min(start, p.lengthTicks - 240));
  if (start + length > p.lengthTicks) {
    const fitBars = Math.floor(((p.lengthTicks - start) / 3840) * 2) / 2;
    if (fitBars >= 0.5 && !usesRef) { opts.bars = fitBars; length = Math.round(fitBars * 3840); message = message ?? `片段結尾只剩 ${fitBars} 小節，先縮短。`; }
  }

  // register
  const reg = registerFor(work, role, start, start + length, ctx.view, m, target);
  const avoid = work.notes.filter((n) => n.trackId === target && n.startTick < start + length && noteEnd(n) > start);
  let evs: PhraseEvent[];
  let personality = opts.personality === 'any' ? undefined : opts.personality;
  let signature: string;
  if (strat) {
    const r = generateStrategy(strat.id, { start, bars: Math.max(0.5, opts.bars), low: reg.low, high: reg.high, anchorPitch: reg.anchor, assistance: a, density: opts.density, surprise: opts.surprise, reference: strat.refUse !== 'none' && ref.length ? ref : undefined, guide: ctx.guide?.provider ?? null }, spec.seed, ctx.previousSignature);
    evs = r.events; signature = r.signature;
  } else if (usesRef) {
    const ph = generateFromReference({ use: spec.use as 'continue', reference: ref, start, low: reg.low, high: reg.high, assistance: a, surprise: opts.surprise, personality: opts.personality }, spec.seed);
    evs = ph.events; signature = ph.signature;
  } else {
    const ph = generatePhrase({ ...opts, allowOutside: spec.use === 'wild' && opts.allowOutside }, { assistance: a, start, anchorPitch: reg.anchor, low: reg.low, high: reg.high, avoid, previous: ctx.previousSignature }, spec.seed);
    evs = ph.events; personality = ph.personality; signature = ph.signature;
  }
  evs = shiftSteps(evs, spec.steps, a);
  const others = nearbyNotes(work, start, start + length, target);
  evs = harmonize(evs, others, a, m);
  // strategies that place their own tension on chord tones are not snapped again (that would erase it)
  if (ctx.guide && m.on && m.harmony && a.pitchSnap !== 'off' && !strat?.selfGuided) evs = guideEvents(evs, ctx.guide.provider, ctx.guide.strength);
  evs = thinAgainst(evs, others, role, m);
  const velScale = m.on && m.space ? ROLE_VELOCITY[role] : 1;
  const notes = toNotes(evs, target, spec.group, strat ? { src: 'dice', use: 'strategy' as never, t: strat.id, seed: spec.seed, v: STRATEGY_VERSION } : { src: 'dice', use: spec.use, t: personality ?? 'any', seed: spec.seed, v: PHRASE_VERSION }, p.lengthTicks, velScale);
  if (!notes.length) return { error: '這裡放不下任何音，換個位置或延長片段試試。' };
  const { newTracks, newPatches } = diffNew(p, work);
  const s = Math.min(...notes.map((n) => n.startTick));
  const e = Math.max(...notes.map(noteEnd));
  const overlapCount = p.notes.filter((n) => n.trackId === target && n.startTick < e && noteEnd(n) > s).length;
  return { notes, newTracks, newPatches, targetTrackId: target, start: s, end: e, overlapCount, label: strat?.name ?? personality ?? '', message, signature, bars: opts.bars };
}

function buildStamp(p: Project, spec: StampSpec, ctx: BuildCtx, ref: Note[]): Built | { error: string } {
  const st = spec.stamp;
  const m = ctx.magnet;
  const a = p.assistance;
  const role: VoiceRole = ROLE_TRACK[st.role];
  const r = resolveTrack(p, role, ctx.activeTrackId, st.timbre);
  const work = r.project;
  const target = r.trackId;
  const len = Math.round(st.lengthTicks * spec.stretch);
  let anchorTick: number;
  if (spec.anchorTick !== undefined) anchorTick = alignStart(spec.anchorTick, st.role === 'form' ? 3840 : 960, m, a.timeSnapTicks);
  else if (st.relative && ref.length) anchorTick = ref[0].startTick;
  else {
    // melodic stamps continue after the selection; background/decoration accompany it (same start)
    const from = ref.length ? (role === 'lead' ? Math.ceil(Math.max(...ref.map(noteEnd)) / 960) * 960 : Math.floor(ref[0].startTick / 960) * 960) : ctx.cursorTick;
    anchorTick = role === 'lead' ? placePhrase(work, target, from, len, m).start : alignStart(from, 3840, { ...m, on: true, rhythm: true }, a.timeSnapTicks);
    // a default spot that would run off the clip is pulled back inside it (an explicit spot is respected and clipped)
    if (anchorTick + Math.min(len, p.lengthTicks) > p.lengthTicks) anchorTick = Math.max(0, Math.floor((p.lengthTicks - len) / 960) * 960);
  }
  anchorTick = Math.max(0, Math.min(anchorTick, p.lengthTicks - 120));
  const reg = registerFor(work, role, anchorTick, anchorTick + len, ctx.view, m, target);
  const anchorPitch = spec.anchorPitch !== undefined ? anchorAt(spec.anchorPitch, a) : reg.anchor;
  let evs: PhraseEvent[];
  if (spec.exact && spec.adapt === 'exact') {
    // private stamp, as recorded: exact semitones, fractional pitch and curves kept
    const p0 = spec.exact[0]?.p ?? 0;
    const order = spec.mirrorTime ? [...spec.exact].map((x) => ({ ...x, t: (st.lengthTicks - (x.t + x.d)) })).sort((x, y) => x.t - y.t) : spec.exact;
    evs = order.map((x) => ({ tick: anchorTick + Math.round(x.t * spec.stretch), dur: Math.max(30, Math.round(x.d * spec.stretch)), pitch: anchorPitch + (spec.mirrorPitch ? -1 : 1) * (x.p - p0), vel: x.v, curve: x.curve }));
    evs = evs.filter((e) => e.tick < p.lengthTicks).map((e) => ({ ...e, dur: Math.min(e.dur, p.lengthTicks - e.tick) }));
  } else {
    evs = realizeStamp(st, { anchorTick, anchorPitch, stretch: spec.stretch, steps: spec.steps, mirrorTime: spec.mirrorTime, mirrorPitch: spec.mirrorPitch, variant: spec.variant, assistance: a, lengthTicks: p.lengthTicks, reference: st.relative ? ref : undefined });
    if (spec.exact && !spec.mirrorTime && !spec.mirrorPitch) {
      // "follow the music": contour follows the palette, but microtones and slides survive
      evs = evs.map((e, i) => {
        const x = spec.exact![i];
        if (!x) return e;
        const frac = x.p - Math.round(x.p);
        return { ...e, pitch: Math.max(0, Math.min(127, Math.round((e.pitch + frac) * 10000) / 10000)), ...(x.curve ? { curve: x.curve } : {}) };
      });
    }
  }
  if (spec.adapt === 'exact' && spec.steps) evs = shiftSteps(evs, spec.steps, a);
  if (!spec.explicitHeight && m.on && m.space && !(st.relative && ref.length)) evs = fitRegister(evs, reg);
  const others = nearbyNotes(work, anchorTick, anchorTick + len, target);
  if (spec.adapt !== 'exact') evs = harmonize(evs, others, a, m);
  if (spec.adapt !== 'exact' && ctx.guide && m.on && m.harmony && a.pitchSnap !== 'off') evs = guideEvents(evs, ctx.guide.provider, ctx.guide.strength);
  evs = thinAgainst(evs, others, role, m);
  const velScale = m.on && m.space ? ROLE_VELOCITY[role] : 1;
  const notes = toNotes(evs, target, spec.group, { src: spec.sourceId ? 'private-stamp' : 'stamp', t: st.id, variant: spec.variant, v: STAMP_VERSION, ...(spec.sourceId ? { from: spec.sourceId } : {}) }, p.lengthTicks, velScale);
  if (!notes.length) return { error: '印章放在這裡會超出片段，換個位置或延長片段。' };
  const { newTracks, newPatches } = diffNew(p, work);
  const s = Math.min(...notes.map((n) => n.startTick));
  const e = Math.max(...notes.map(noteEnd));
  const overlapCount = p.notes.filter((n) => n.trackId === target && n.startTick < e && noteEnd(n) > s).length;
  const message = r.created ? `放在新的「${ROLE_NAME[role]}」聲部。` : undefined;
  return { notes, newTracks, newPatches, targetTrackId: target, start: s, end: e, overlapCount, label: st.name, message, signature: notes.map((n) => `${n.startTick}:${n.pitch}`).join(',') };
}

/** Project as it would be after accepting: one atomic change (new voice + patch + notes). */
export function applyCandidate(p: Project, b: Built, overlap: Overlap): Project {
  const tracks = [...p.tracks, ...b.newTracks.filter((t) => !p.tracks.some((x) => x.id === t.id))];
  const patches = [...p.patches, ...b.newPatches.filter((x) => !p.patches.some((y) => y.id === x.id))];
  let notes = p.notes;
  if (overlap === 'replace' && b.overlapCount) notes = ops.cutNotes(notes, new Set([b.targetTrackId]), b.start, b.end);
  return { ...p, tracks, patches, notes: [...notes, ...b.notes] };
}

/** Everything a candidate depends on; when it changes the candidate is stale. */
export function envKey(p: Project, m: MagnetSettings): string {
  // the backing is part of the environment: changing it makes an open candidate stale (Phase 1.2)
  const h = harmonyOf(p);
  return JSON.stringify([p.tempoBpm, p.lengthTicks, p.assistance, m, backingOf(p)?.card ?? backingOf(p)?.title ?? null, h ? h.regions.map((r) => `${r.start}:${r.upper.join(',')}`) : null]);
}
