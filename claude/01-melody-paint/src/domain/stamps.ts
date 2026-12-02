/**
 * Melody stamps (pure). A stamp is relative material — rhythm + contour + role —
 * never a fixed recording. Realising it in the current pitch environment gives
 * concrete, fully editable notes.
 *
 * Contour units: `d` = scale-degree steps from the anchor (the palette decides
 * the real interval), or `s` = semitones from the anchor (snapped to the palette
 * in greenhouse, exact in wild / zero gravity). In every mode the palette is
 * the melodic map, so a stamp keeps its shape when you switch modes.
 */
import { clamp, roundPitch } from './music';
import { makeRng } from './rng';
import { scalePitches, snapToScale } from './scales';
import type { Assistance, CurvePoint, Note } from './types';
import type { PhraseEvent } from './phrase';
import { LIB01_STAMPS } from '../library/stamps-lib01';

export const STAMP_VERSION = 1;

export type StampRole = 'lead' | 'bg' | 'deco' | 'form';
export const ROLE_NAMES: Record<StampRole, string> = { lead: '主角', bg: '背景', deco: '裝飾', form: '結構' };
/** Which kind of voice a stamp lands on by default (form stamps are melodic). */
export const ROLE_TRACK: Record<StampRole, 'lead' | 'bg' | 'deco'> = { lead: 'lead', bg: 'bg', deco: 'deco', form: 'lead' };

/** [startTick, lengthTick, contour, velocity] with contour {d} or {s}. */
type Ev = [number, number, { d: number } | { s: number }, number];

export interface StampDef {
  id: string;
  name: string;
  role: StampRole;
  hint: string;
  lengthTicks: number;
  events: Ev[];
  /** Preferred register when the space magnet places it. */
  register: 'low' | 'mid' | 'high';
  /** Suggested house timbre for a new voice created for it. */
  timbre?: string;
  /** Slides between notes in zero gravity. */
  glide?: boolean;
  /** Builds from the selected phrase when there is one. */
  relative?: 'ripple' | 'petal' | 'tail' | 'ghost';
}

const D = (d: number) => ({ d });
const S = (s: number) => ({ s });

const BASE_STAMPS: StampDef[] = [
  // 主角
  { id: 'hill', name: '山丘', role: 'lead', register: 'mid', hint: '慢慢爬上去再下來，輪廓清楚', lengthTicks: 3840,
    events: [[0, 720, D(0), 0.75], [960, 480, D(1), 0.7], [1440, 720, D(3), 0.82], [2400, 480, D(1), 0.65], [2880, 480, D(0), 0.7]] },
  { id: 'stairs', name: '階梯', role: 'lead', register: 'mid', hint: '一階一階往上走，最後站穩', lengthTicks: 3840,
    events: [[0, 420, D(0), 0.66], [480, 420, D(1), 0.62], [960, 420, D(2), 0.7], [1440, 420, D(3), 0.66], [1920, 900, D(4), 0.78], [2880, 840, D(4), 0.6]] },
  { id: 'swing', name: '鞦韆', role: 'lead', register: 'mid', hint: '一高一低來回盪，附點的節奏', lengthTicks: 3840,
    events: [[0, 600, D(0), 0.72], [720, 220, D(3), 0.58], [960, 600, D(-1), 0.7], [1680, 220, D(3), 0.56], [1920, 600, D(0), 0.72], [2640, 220, D(4), 0.6], [2880, 900, D(1), 0.68]] },
  { id: 'question', name: '問句', role: 'lead', register: 'mid', hint: '往上揚，停在還沒說完的地方', lengthTicks: 3840,
    events: [[0, 480, D(0), 0.68], [480, 480, D(1), 0.64], [960, 720, D(2), 0.72], [1920, 480, D(1), 0.6], [2400, 1200, D(4), 0.74]] },
  { id: 'reply', name: '答句', role: 'lead', register: 'mid', hint: '往下走，回到穩穩的家', lengthTicks: 3840,
    events: [[0, 480, D(4), 0.68], [480, 480, D(3), 0.64], [960, 720, D(2), 0.7], [1920, 480, D(1), 0.62], [2400, 1200, D(0), 0.74]] },
  { id: 'whisper', name: '耳語', role: 'lead', register: 'mid', hint: '很輕的幾個音，好像貼在耳邊', lengthTicks: 3840,
    events: [[0, 360, D(0), 0.38], [720, 360, D(1), 0.34], [1440, 1200, D(0), 0.4]] },
  { id: 'declare', name: '宣言', role: 'lead', register: 'mid', hint: '強而清楚的短動機', lengthTicks: 3840,
    events: [[0, 220, D(0), 0.9], [240, 220, D(0), 0.74], [480, 720, D(4), 0.95], [1440, 480, D(3), 0.84], [1920, 1440, D(4), 0.9]] },
  { id: 'meteor', name: '流星', role: 'lead', register: 'mid', hint: '一口氣從高處掠過', lengthTicks: 1920, glide: true,
    events: [[0, 110, D(7), 0.82], [120, 110, D(6), 0.7], [240, 110, D(5), 0.72], [360, 110, D(4), 0.66], [480, 110, D(3), 0.68], [600, 110, D(2), 0.62], [720, 110, D(1), 0.64], [840, 110, D(0), 0.6], [960, 900, D(-1), 0.7]] },
  // 背景
  { id: 'horizon', name: '地平線', role: 'bg', register: 'low', timbre: 'deep', hint: '一個穩穩的低音，墊在主旋律下面', lengthTicks: 3840,
    events: [[0, 2880, D(0), 0.55]] },
  { id: 'heartbeat', name: '心跳', role: 'bg', register: 'low', timbre: 'deep', hint: '低音的怦、怦，有起音也有停頓', lengthTicks: 3840,
    events: [[0, 300, D(0), 0.62], [360, 240, D(0), 0.44], [1920, 300, D(0), 0.6], [2280, 240, D(0), 0.42]] },
  { id: 'cradle', name: '搖籃', role: 'bg', register: 'low', timbre: 'wood', hint: '規律地左右搖的伴奏', lengthTicks: 3840,
    events: [[0, 440, S(0), 0.5], [480, 440, S(7), 0.38], [960, 440, S(12), 0.42], [1440, 440, S(7), 0.36], [1920, 440, S(0), 0.5], [2400, 440, S(7), 0.38], [2880, 440, S(12), 0.42], [3360, 440, S(7), 0.36]] },
  { id: 'rain', name: '雨滴', role: 'bg', register: 'high', timbre: 'glass', hint: '稀疏而規律的高音', lengthTicks: 3840,
    events: [[480, 150, D(0), 0.4], [1440, 150, D(1), 0.36], [2400, 150, D(0), 0.4], [3360, 150, D(2), 0.34]] },
  { id: 'stars', name: '星空', role: 'bg', register: 'high', timbre: 'glass', hint: '零星散開的短音，留白很多', lengthTicks: 7680,
    events: [[240, 120, D(4), 0.3], [1320, 160, D(6), 0.26], [2040, 120, D(3), 0.32], [3600, 200, D(7), 0.25], [4560, 120, D(5), 0.3], [6000, 160, D(8), 0.24]] },
  { id: 'tide', name: '潮汐', role: 'bg', register: 'low', timbre: 'mist', glide: true, hint: '長音慢慢漲起又退去', lengthTicks: 7680,
    events: [[0, 1900, D(0), 0.3], [1920, 1900, D(1), 0.5], [3840, 1900, D(0), 0.62], [5760, 1900, D(-1), 0.42]] },
  { id: 'weave', name: '織布', role: 'bg', register: 'mid', timbre: 'wood', hint: '反覆的小音型，像織出來的底紋', lengthTicks: 3840,
    events: Array.from({ length: 16 }, (_, i) => [i * 240, 200, D([0, 2, 1, 2][i % 4]), i % 4 === 0 ? 0.42 : 0.32] as Ev) },
  { id: 'clouds', name: '雲層', role: 'bg', register: 'low', timbre: 'mist', hint: '幾個柔和的長音慢慢疊在一起', lengthTicks: 3840,
    events: [[0, 3600, S(0), 0.35], [960, 2640, S(7), 0.3], [1920, 1680, S(16), 0.26]] },
  // 裝飾
  { id: 'flash', name: '閃光', role: 'deco', register: 'high', timbre: 'glass', hint: '一兩個很短的高音點綴', lengthTicks: 1920,
    events: [[1440, 120, D(2), 0.48], [1680, 180, D(3), 0.35]] },
  { id: 'ripple', name: '漣漪', role: 'deco', register: 'high', timbre: 'glass', relative: 'ripple', hint: '一個音之後漸漸變弱的回聲（每個都能編輯）', lengthTicks: 960,
    events: [[0, 200, D(0), 0.5], [240, 200, D(0), 0.33], [480, 200, D(0), 0.22], [720, 200, D(0), 0.14]] },
  { id: 'petal', name: '花瓣', role: 'deco', register: 'high', timbre: 'glass', relative: 'petal', hint: '繞著一個音轉一圈的小花紋', lengthTicks: 600,
    events: [[0, 110, D(1), 0.42], [120, 110, D(0), 0.36], [240, 110, D(-1), 0.34], [360, 230, D(0), 0.4]] },
  { id: 'bounce', name: '彈跳', role: 'deco', register: 'high', timbre: 'glass', hint: '短促俏皮地跳兩下', lengthTicks: 960,
    events: [[0, 110, D(0), 0.6], [240, 110, D(4), 0.48], [360, 110, D(0), 0.54], [720, 110, D(4), 0.44]] },
  { id: 'tail', name: '拖尾', role: 'deco', register: 'mid', relative: 'tail', hint: '接在選取旋律的尾巴後面，慢慢淡出', lengthTicks: 1920,
    events: [[0, 360, D(-1), 0.5], [480, 360, D(-2), 0.4], [960, 900, D(-3), 0.3]] },
  { id: 'ghost', name: '殘影', role: 'deco', register: 'mid', relative: 'ghost', hint: '選取旋律淡淡的分身，晚一拍出現', lengthTicks: 1920,
    events: [[0, 360, D(0), 0.3], [480, 360, D(1), 0.26], [960, 720, D(0), 0.24]] },
  // 結構
  { id: 'opening', name: '開場', role: 'form', register: 'mid', hint: '一個留了空間的開頭', lengthTicks: 3840,
    events: [[0, 960, D(0), 0.6], [1440, 440, D(2), 0.55], [1920, 900, D(3), 0.6]] },
  { id: 'build', name: '鋪陳', role: 'form', register: 'mid', hint: '同一個小動機越來越密、越來越高', lengthTicks: 3840,
    events: [[0, 220, D(0), 0.5], [240, 220, D(1), 0.52], [480, 440, D(2), 0.55], [1280, 220, D(1), 0.6], [1520, 220, D(2), 0.62], [1760, 220, D(3), 0.64], [2000, 440, D(3), 0.66], [2560, 200, D(2), 0.7], [2800, 200, D(3), 0.72], [3040, 200, D(4), 0.76], [3280, 520, D(5), 0.8]] },
  { id: 'turn', name: '轉折', role: 'form', register: 'mid', hint: '換一個方向、換一種節奏，製造對比', lengthTicks: 3840,
    events: [[0, 240, D(4), 0.8], [360, 240, D(3), 0.7], [720, 480, D(1), 0.75], [1440, 240, D(-1), 0.7], [1800, 720, D(2), 0.8], [2880, 480, D(-2), 0.72]] },
  { id: 'suspense', name: '懸念', role: 'form', register: 'mid', hint: '停在有點不安定的地方', lengthTicks: 3840,
    events: [[0, 480, D(2), 0.6], [480, 480, D(3), 0.62], [960, 480, D(1), 0.64], [1440, 2300, D(1), 0.68]] },
  { id: 'release', name: '釋放', role: 'form', register: 'mid', hint: '慢慢放鬆，回到穩定，留一點空', lengthTicks: 3840,
    events: [[0, 720, D(3), 0.6], [960, 720, D(2), 0.55], [1920, 720, D(1), 0.5], [2880, 720, D(0), 0.45]] },
  { id: 'period', name: '句點', role: 'form', register: 'mid', hint: '清楚地停下來，後面是有意義的安靜', lengthTicks: 3840,
    events: [[0, 480, D(2), 0.68], [960, 1440, D(0), 0.76]] },
  { id: 'ellipsis', name: '省略號', role: 'form', register: 'mid', hint: '三個越來越輕的音，留下想像', lengthTicks: 3840,
    events: [[0, 240, D(1), 0.5], [960, 240, D(1), 0.38], [1920, 240, D(2), 0.28]] },
];

/** Base stamps (unchanged since 1.1) + Library Expansion Vol. 01 (see library/stamps-lib01.ts). */
export const STAMPS: StampDef[] = [...BASE_STAMPS, ...LIB01_STAMPS];
export { BASE_STAMPS };

export const stampById = (id: string) => STAMPS.find((x) => x.id === id);

export interface StampPlacement {
  anchorTick: number;
  /** Pitch the contour's 0 maps to (snapped to the palette in greenhouse). */
  anchorPitch: number;
  stretch: number;
  /** Extra transposition in palette steps. */
  steps: number;
  mirrorTime?: boolean;
  mirrorPitch?: boolean;
  /** Variant reroll seed (0 = as designed). */
  variant: number;
  assistance: Pick<Assistance, 'pitchSnap' | 'timeSnapTicks' | 'rootPitchClass' | 'scaleIntervals'>;
  lengthTicks: number;
  /** Selected phrase for relative stamps. */
  reference?: Note[];
}

export const MIN_STAMP_NOTE = 30;

/** Stamp → concrete events. Never returns events outside the clip or with zero length. */
export function realizeStamp(st: StampDef, pl: StampPlacement): PhraseEvent[] {
  const a = pl.assistance;
  const pool = scalePitches(a.rootPitchClass, a.scaleIntervals, 0, 127);
  const snapped = a.pitchSnap === 'scale' ? snapToScale(pl.anchorPitch, a.rootPitchClass, a.scaleIntervals) : a.pitchSnap === 'chromatic' ? Math.round(pl.anchorPitch) : pl.anchorPitch;
  // nearest palette pitch; in zero gravity the exact (possibly microtonal) offset from it is kept
  let baseIdx = 0;
  for (let i = 0; i < pool.length; i++) if (Math.abs(pool[i] - snapped) < Math.abs(pool[baseIdx] - snapped) - 1e-9) baseIdx = i;
  const free = a.pitchSnap === 'off';
  const frac = free ? snapped - pool[baseIdx] : a.pitchSnap === 'chromatic' ? Math.round(snapped) - pool[baseIdx] : 0;
  const anchorIdx = baseIdx + pl.steps;
  const rng = makeRng(pl.variant || 1);
  let evs = st.events.map(([t, d, c, v]) => ({ t, d, c, v }));

  // relative stamps grow from the selected phrase
  const ref = (pl.reference ?? []).slice().sort((x, y) => x.startTick - y.startTick);
  if (st.relative && ref.length) return relativeStamp(st, ref, pl, pool);

  if (pl.variant) {
    // a variant keeps the outline: first and last notes stay, inner notes move a step, onsets may trade places
    evs = evs.map((e, i) => (i > 0 && i < evs.length - 1 && rng.next() < 0.45 && 'd' in e.c ? { ...e, c: { d: e.c.d + rng.pick([-1, 1]) } } : e));
    if (st.id === 'stars') evs = evs.map((e) => ({ ...e, t: Math.round(rng.range(0, st.lengthTicks - e.d) / 120) * 120 }));
  }
  const len = st.lengthTicks;
  const out: PhraseEvent[] = [];
  const ordered = pl.mirrorTime ? evs.map((e) => ({ ...e, t: len - (e.t + e.d) })).sort((x, y) => x.t - y.t) : evs;
  let prev: number | null = null;
  let prevEnd = -Infinity;
  for (const e of ordered) {
    const sign = pl.mirrorPitch ? -1 : 1;
    let pitch: number;
    if ('d' in e.c) pitch = pool[clamp(anchorIdx + sign * e.c.d, 0, pool.length - 1)] + frac;
    else {
      const raw = pool[clamp(anchorIdx, 0, pool.length - 1)] + frac + sign * e.c.s;
      pitch = a.pitchSnap === 'scale' ? snapToScale(raw, a.rootPitchClass, a.scaleIntervals) : raw;
    }
    const tick = Math.round(pl.anchorTick + e.t * pl.stretch);
    const dur = Math.max(MIN_STAMP_NOTE, Math.round(e.d * pl.stretch));
    const ev: PhraseEvent = { tick, dur, pitch: roundPitch(clamp(pitch, 0, 127)), vel: e.v };
    if (free && st.glide && prev !== null && tick - prevEnd < 60 && Math.abs(prev - ev.pitch) > 0.3) {
      const g = Math.min(Math.round(dur * 0.5), 220);
      if (g > 20) ev.curve = clampCurve([{ tickOffset: 0, semitones: roundPitch(prev - ev.pitch) }, { tickOffset: g, semitones: 0 }], ev.pitch);
    }
    out.push(ev);
    prev = ev.pitch;
    prevEnd = tick + dur;
  }
  return clipEvents(out, pl.lengthTicks);
}

function clampCurve(c: CurvePoint[], base: number): CurvePoint[] {
  return c.map((p) => ({ ...p, semitones: roundPitch(clamp(base + p.semitones, 0, 127) - base) }));
}

function clipEvents(evs: PhraseEvent[], lengthTicks: number): PhraseEvent[] {
  const out: PhraseEvent[] = [];
  for (const e of evs) {
    if (e.tick < 0 || e.tick >= lengthTicks) continue;
    const dur = Math.min(e.dur, lengthTicks - e.tick);
    if (dur < 1) continue;
    const ev = { ...e, dur };
    if (ev.curve) {
      ev.curve = ev.curve.filter((p) => p.tickOffset <= dur);
      if (!ev.curve.length || ev.curve[0].tickOffset !== 0) delete ev.curve;
    }
    out.push(ev);
  }
  return out;
}

function relativeStamp(st: StampDef, ref: Note[], pl: StampPlacement, pool: number[]): PhraseEvent[] {
  const last = ref[ref.length - 1];
  const refEnd = Math.max(...ref.map((n) => n.startTick + n.durationTicks));
  const near = (p: number) => { let b = 0; for (let i = 0; i < pool.length; i++) if (Math.abs(pool[i] - p) < Math.abs(pool[b] - p)) b = i; return b; };
  const out: PhraseEvent[] = [];
  const s = pl.stretch;
  switch (st.relative) {
    case 'ripple': {
      // echoes of the longest note, up an octave, fading
      const n = [...ref].sort((x, y) => y.durationTicks - x.durationTicks)[0];
      const p = n.pitch + 12 * (pl.steps >= 0 ? 1 : 0);
      [0.5, 0.33, 0.22, 0.14].forEach((v, k) => out.push({ tick: Math.round(n.startTick + (240 + k * 240) * s), dur: Math.round(200 * s), pitch: roundPitch(clamp(p, 0, 127)), vel: v }));
      break;
    }
    case 'petal': {
      // a turn around each of the (up to two) longest notes, an octave up
      for (const n of [...ref].sort((x, y) => y.durationTicks - x.durationTicks).slice(0, 2)) {
        const i = near(n.pitch) + 7 + pl.steps;
        const at = n.startTick + Math.max(0, Math.round(n.durationTicks / 2 / 120) * 120);
        [[1, 0.42], [0, 0.36], [-1, 0.34], [0, 0.4]].forEach(([o, v], k) => out.push({ tick: Math.round(at + k * 120 * s), dur: Math.round((k === 3 ? 230 : 110) * s), pitch: pool[clamp(i + o, 0, pool.length - 1)], vel: v }));
      }
      break;
    }
    case 'tail': {
      const i = near(last.pitch) + pl.steps;
      [[0, 360, -1, 0.5], [480, 360, -2, 0.4], [960, 900, -3, 0.3]].forEach(([t, d, o, v]) => out.push({ tick: Math.round(refEnd + t * s), dur: Math.round(d * s), pitch: pool[clamp(i + o, 0, pool.length - 1)], vel: v }));
      break;
    }
    case 'ghost': {
      // every other note, one beat later, quiet
      ref.forEach((n, k) => { if (k % 2 === 0 || k === ref.length - 1) out.push({ tick: n.startTick + Math.round(480 * s), dur: n.durationTicks, pitch: roundPitch(clamp(n.pitch + pl.steps, 0, 127)), vel: Math.max(0.08, n.velocity * 0.38) }); });
      break;
    }
  }
  return clipEvents(out, pl.lengthTicks);
}
