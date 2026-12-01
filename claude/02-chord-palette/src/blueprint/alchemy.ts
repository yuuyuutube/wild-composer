/**
 * Harmony alchemy (pure): ten tools that reshape one strip, several strips or
 * the whole progression. Each tool returns 2–4 *real* variants (concrete
 * pitches, re-rendered notes) that are only previews until accepted.
 *
 *  - Locked strips are never changed (they stay as fixed neighbours for voice
 *    leading). A strip with a locked bass keeps its exact bass pitch.
 *  - The melody and every other note stay untouched; time is preserved unless a
 *    variant says otherwise (迂迴 / 懸念 split a strip inside its own span).
 *  - Unknown or microtonal strips are left as they are (no invented names).
 *
 * The same builder is used by the surprise cards (P1).
 */
import { newId } from '@core/domain/ids';
import { makeRng } from '@core/domain/rng';
import type { Project } from '@core/domain/types';
import { harmonyOf, putRegion, withHarmony, type HarmonyRegion, type RegionSource } from '@core/harmony/model';
import { facts, m12, nameChord, snapFor } from './chords';
import { lead, type LeadChord, type SpreadPref } from './lead';
import { regionIntervals, type BpHarmonyRegion, type BpVoicing } from './blueprint';

export interface Span { start: number; end: number }

export type ToolId = 'density' | 'clear' | 'smooth' | 'foreign' | 'gravity' | 'detour' | 'suspense' | 'reverse' | 'release' | 'wild';

export interface ToolDef { id: ToolId; name: string; hint: string }

export const TOOLS: ToolDef[] = [
  { id: 'density', name: '濃淡', hint: '多幾層顏色，或退回骨架' },
  { id: 'clear', name: '透明化', hint: '拿掉重複和不必要的聲音' },
  { id: 'smooth', name: '柔化', hint: '聲音之間走得更近' },
  { id: 'foreign', name: '異色', hint: '借一點別的世界的顏色' },
  { id: 'gravity', name: '重心移動', hint: '上面不動，只換最低的音' },
  { id: 'detour', name: '迂迴', hint: '在格子後半繞一小段路' },
  { id: 'suspense', name: '懸念', hint: '懸著、延長、不照預期結束' },
  { id: 'reverse', name: '反轉', hint: '換一個去向，或交換順序' },
  { id: 'release', name: '釋放', hint: '找一個落腳的地方' },
  { id: 'wild', name: '野生變異', hint: '大一點的改變，可以很奇怪' },
];

export interface Variant {
  id: string;
  name: string;
  hint: string;
  project: Project;
  /** Ids of the strips that differ from the work (new or changed). */
  changed: string[];
  /** Original strip spans that this variant touches (for 「只採用這一格」). */
  cells: Span[];
}

export interface AlchemyOpts {
  seed: number;
  /** Palette home (pitch class) for 釋放 / 異色. */
  home: number;
  /** Palette is minor-ish. */
  minor: boolean;
  /** 濃淡 slider level −2 … +2 (only that one variant is returned). */
  level?: number;
  /** 野生變異 strength 1 … 3. */
  strength?: 1 | 2 | 3;
}

interface Cell { r: HarmonyRegion; root: number; intervals: number[]; bassPc: number | null; locked: boolean; bassLock: boolean; micro: boolean }

interface Change {
  root?: number;
  intervals?: number[];
  /** New bass pitch class; undefined = keep the current one. */
  bassPc?: number | null;
  /** Voice only these intervals (the chord's meaning stays `intervals`). */
  voiceIntervals?: number[];
  /** Upper voices stay exactly as they are (bass-only change). */
  keepUpper?: boolean;
  spread?: SpreadPref;
  /** Split inside the strip: the first part keeps its chord, the second part becomes this. */
  split?: { at: number; root: number; intervals: number[]; bassPc: number | null; label?: string };
  /** First half becomes this, second half keeps / gets the main chord. */
  splitFirst?: { root: number; intervals: number[]; bassPc: number | null };
}

const isMicro = (r: HarmonyRegion) => [...r.upper, ...(r.bass === null ? [] : [r.bass])].some((p) => Math.abs(p - Math.round(p)) > 1e-6) || Math.abs(r.root - Math.round(r.root)) > 1e-6;

function cellOf(r: HarmonyRegion): Cell {
  const v = r.voicing as BpVoicing;
  const bassPc = v.bassPc ?? (r.bass !== null && m12(r.bass) !== m12(r.root) ? m12(r.bass) : null);
  return { r, root: m12(r.root), intervals: regionIntervals(r), bassPc, locked: !!r.locked, bassLock: !!(r as BpHarmonyRegion).bassLock, micro: isMicro(r) };
}

/** Strips inside a span that have sound (rests are kept as rests). */
export function cellsIn(p: Project, scope: Span): Cell[] {
  return (harmonyOf(p)?.regions ?? []).filter((r) => r.start >= scope.start && r.start < scope.end && r.upper.length).sort((a, b) => a.start - b.start).map(cellOf);
}
const editable = (c: Cell) => !c.locked && !c.micro;

function neighbourAround(p: Project, scope: Span) {
  const rs = (harmonyOf(p)?.regions ?? []).filter((r) => r.upper.length);
  const before = rs.filter((r) => r.start + r.dur <= scope.start).sort((a, b) => b.start - a.start)[0];
  const after = rs.filter((r) => r.start >= scope.end).sort((a, b) => a.start - b.start)[0];
  return { before: before ? { upper: before.upper, bass: before.bass } : null, after: after ? { upper: after.upper, bass: after.bass } : null, afterRoot: after ? m12(after.root) : null, firstRoot: rs[0] ? m12(rs[0].root) : null };
}

const centerOf = (cells: Cell[]) => {
  const all = cells.flatMap((c) => c.r.upper);
  if (!all.length) return 62;
  const lo = Math.min(...all); const hi = Math.max(...all);
  return Math.round((lo + hi) / 2);
};

interface BuildOpts { bold?: number; hold?: number; spread?: SpreadPref; label: string }

/** Turn changes into a new work: voice-led as one line (fixed cells are anchors), re-rendered, ids kept. */
export function build(p: Project, scope: Span, cells: Cell[], changes: Map<string, Change>, o: BuildOpts): { project: Project; changed: string[]; cells: Span[] } | null {
  if (!changes.size) return null;
  const nb = neighbourAround(p, scope);
  const loop = scope.start <= 0 && scope.end >= p.lengthTicks && !nb.before && !nb.after;
  type Slot = { cell: Cell; part: 'whole' | 'a' | 'b'; chord: LeadChord; root: number; intervals: number[]; bassPc: number | null; start: number; dur: number; keepSwatch: boolean; label?: string };
  const slots: Slot[] = [];
  for (const c of cells) {
    const ch = changes.get(c.r.id);
    const fixed: LeadChord = { root: c.root, intervals: c.intervals, bassPc: c.bassPc, fixedUpper: c.r.upper, fixedBass: c.r.bass };
    if (!ch) { slots.push({ cell: c, part: 'whole', chord: fixed, root: c.root, intervals: c.intervals, bassPc: c.bassPc, start: c.r.start, dur: c.r.dur, keepSwatch: true }); continue; }
    const root = ch.root ?? c.root;
    const intervals = ch.intervals ?? c.intervals;
    const bassPc = ch.bassPc === undefined ? c.bassPc : ch.bassPc;
    const bassFix = c.bassLock ? { fixedBass: c.r.bass } : ch.bassPc === undefined && !ch.root ? { fixedBass: c.r.bass } : {};
    const main: LeadChord = { root, intervals: ch.voiceIntervals ?? intervals, bassPc, ...(ch.keepUpper ? { fixedUpper: c.r.upper } : {}), ...bassFix, noBass: c.r.bass === null && !c.bassLock && ch.bassPc === undefined };
    if (ch.split) {
      const at = ch.split.at;
      slots.push({ cell: c, part: 'a', chord: { ...fixed, fixedUpper: c.r.upper }, root: c.root, intervals: c.intervals, bassPc: c.bassPc, start: c.r.start, dur: at - c.r.start, keepSwatch: true });
      slots.push({ cell: c, part: 'b', chord: { root: ch.split.root, intervals: ch.split.intervals, bassPc: ch.split.bassPc, ...(c.bassLock ? { fixedBass: c.r.bass } : {}) }, root: ch.split.root, intervals: ch.split.intervals, bassPc: ch.split.bassPc, start: at, dur: c.r.start + c.r.dur - at, keepSwatch: false, label: ch.split.label });
    } else if (ch.splitFirst) {
      const half = c.r.start + Math.round(c.r.dur / 2 / 480) * 480;
      slots.push({ cell: c, part: 'a', chord: { root: ch.splitFirst.root, intervals: ch.splitFirst.intervals, bassPc: ch.splitFirst.bassPc, ...(c.bassLock ? { fixedBass: c.r.bass } : {}) }, root: ch.splitFirst.root, intervals: ch.splitFirst.intervals, bassPc: ch.splitFirst.bassPc, start: c.r.start, dur: half - c.r.start, keepSwatch: false });
      slots.push({ cell: c, part: 'b', chord: main, root, intervals, bassPc, start: half, dur: c.r.start + c.r.dur - half, keepSwatch: !ch.root && !ch.intervals });
    } else {
      slots.push({ cell: c, part: 'whole', chord: main, root, intervals, bassPc, start: c.r.start, dur: c.r.dur, keepSwatch: !!ch.voiceIntervals || !!ch.keepUpper });
    }
  }
  const voiced = lead(slots.map((s) => s.chord), { center: centerOf(cells), loop, before: nb.before, after: nb.after, bold: o.bold, hold: o.hold, spread: o.spread });
  let q = p;
  let h = harmonyOf(q)!;
  const changed: string[] = [];
  const touched: Span[] = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const r = s.cell.r;
    if (!changes.has(r.id)) continue;
    const v = voiced[i];
    const ch = changes.get(r.id)!;
    const custom = !!ch.voiceIntervals || (s.part !== 'whole' && s.keepSwatch && !!ch.split);
    const voicing: BpVoicing = { ...(r.voicing as BpVoicing) };
    if (s.bassPc !== null && s.bassPc !== m12(s.root)) { voicing.bassPc = s.bassPc; voicing.bass = 'pedal'; } else { delete voicing.bassPc; if (voicing.bass === 'pedal') voicing.bass = 'root'; }
    if (v.bass === null) voicing.bass = 'none';
    const sym = nameChord(s.root, s.intervals, s.bassPc);
    // an unchanged chord keeps its name; a new set without a known name gets none (never the old one)
    const sameChord = s.root === m12(r.root) && s.intervals.join() === regionIntervals(r).join() && (s.bassPc ?? -1) === (cellOf(r).bassPc ?? -1);
    const next: BpHarmonyRegion = {
      ...r,
      id: s.part === 'b' ? newId('hr') : r.id,
      start: s.start, dur: s.dur, root: s.root,
      swatch: s.keepSwatch ? { ...r.swatch } : snapFor(s.intervals),
      upper: v.upper, bass: v.bass, voicing, custom: custom || undefined,
      noteIds: s.part === 'b' ? [] : r.noteIds, edited: undefined,
      source: { kind: 'alchemy' as RegionSource['kind'], reason: s.label ?? (sameChord ? r.source?.reason ?? sym ?? undefined : sym ?? undefined), sketch: o.label },
    };
    q = putRegion(q, h, next); h = harmonyOf(q)!;
    changed.push(next.id);
    if (s.part !== 'b' && !touched.some((t) => t.start === r.start)) touched.push({ start: r.start, end: r.start + r.dur });
  }
  return { project: q, changed, cells: touched };
}

// ── chord transforms (pure, on root + intervals) ──

const has = (iv: number[], x: number) => iv.some((i) => m12(i) === m12(x));
const add = (iv: number[], x: number) => (has(iv, x) ? iv : [...iv, x].sort((a, b) => a - b));

function richer(root: number, iv: number[], nextRoot: number | null, home: number): number[] {
  const f = facts(iv);
  if (f.quartal) return add(iv, 15);
  if (f.sus) return add(iv, 10);
  if (!f.seventh && !has(iv, 9)) {
    // a major chord that resolves a fourth up becomes a dominant seventh, otherwise a major seventh
    if (f.major) return add(iv, (nextRoot !== null && m12(nextRoot - root) === 5) || m12(root - home) === 7 ? 10 : 11);
    if (f.minor) return add(iv, 10);
    return add(iv, 14);
  }
  if (!iv.some((i) => i >= 12)) return add(iv, has(iv, 13) ? 21 : 14);
  if (f.dominant && !has(iv, 21)) return add(iv, 21);
  if (f.minor && !has(iv, 17)) return add(iv, 17);
  if (f.major && !has(iv, 18)) return add(iv, 18);
  return iv;
}
/** −1: drop the extensions (or, without any, the sixth / seventh). −2: back to a plain triad. */
function simpler(iv: number[], toTriad: boolean): number[] {
  const f = facts(iv);
  let out: number[];
  if (toTriad) {
    const third = f.third ?? (has(iv, 5) ? 5 : has(iv, 2) ? 2 : null);
    out = [0, ...(third !== null ? [third] : []), f.fifth ?? 7];
  } else {
    const core = iv.filter((i) => i < 12);
    out = core.length < iv.length ? core : core.filter((i) => i !== 9 && i !== 10 && i !== 11);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}
const flipThird = (iv: number[]) => {
  const f = facts(iv);
  if (f.major) return iv.map((i) => (m12(i) === 4 ? i - 1 : m12(i) === 11 ? i - 1 : i));
  if (f.minor) return iv.map((i) => (m12(i) === 3 ? i + 1 : i));
  return iv;
};
const calm = (iv: number[]) => {
  const f = facts(iv);
  let out = iv.filter((i) => i !== 13 && i !== 18 && i !== 15);
  if (f.dominant) out = out.filter((i) => i !== 10 && i !== 21);
  if (f.halfDim) out = out.map((i) => (i === 6 ? 7 : i));
  if (f.sus) out = out.map((i) => (i === 5 || i === 2 ? 4 : i));
  if (f.quartal) out = [0, 4, 7];
  return [...new Set(out)].sort((a, b) => a - b);
};
const susOf = (iv: number[]) => {
  const f = facts(iv);
  const base = iv.filter((i) => m12(i) !== 3 && m12(i) !== 4);
  return [...new Set([...base, 5, ...(f.seventh === 10 ? [10] : [])])].sort((a, b) => a - b);
};
const homeChord = (home: number, minor: boolean) => ({ root: home, intervals: minor ? [0, 3, 7] : [0, 4, 7], bassPc: null as number | null });

/** Chord tones that can sit in the bass (root, third, fifth, seventh), as pitch classes. */
const bassOptions = (c: { root: number; intervals: number[] }) => [0, 3, 4, 7, 6, 8, 10, 11].filter((i) => has(c.intervals, i)).map((i) => m12(c.root + i));

// ── tools ──

type Gen = { id: string; name: string; hint: string; changes: Map<string, Change>; o?: Partial<BuildOpts> };

function gens(tool: ToolId, cells: Cell[], p: Project, scope: Span, a: AlchemyOpts): Gen[] {
  const ed = cells.filter(editable);
  const all = (f: (c: Cell, i: number) => Change | null) => { const m = new Map<string, Change>(); ed.forEach((c, i) => { const ch = f(c, i); if (ch) m.set(c.r.id, ch); }); return m; };
  const nb = neighbourAround(p, scope);
  const nextRootOf = (c: Cell) => {
    const k = cells.indexOf(c);
    if (k < cells.length - 1) return cells[k + 1].root;
    return nb.afterRoot ?? (scope.end >= p.lengthTicks ? nb.firstRoot ?? cells[0]?.root ?? null : null);
  };
  const last = ed[ed.length - 1];
  switch (tool) {
    case 'density': {
      const lvl = (n: number) => all((c) => {
        let iv = c.intervals;
        if (n > 0) for (let k = 0; k < n; k++) iv = richer(c.root, iv, nextRootOf(c), a.home);
        if (n < 0) iv = simpler(iv, n <= -2);
        return iv.join() === c.intervals.join() ? null : { intervals: iv };
      });
      if (a.level !== undefined) return [{ id: `density:${a.level}`, name: a.level > 0 ? `濃 ${a.level}` : a.level < 0 ? `淡 ${-a.level}` : '原樣', hint: a.level > 0 ? '多加幾層延伸色' : '拿掉延伸色', changes: lvl(a.level) }];
      return [
        { id: 'density:+1', name: '濃一層', hint: '每格多一個色彩音（七度或九度）', changes: lvl(1) },
        { id: 'density:+2', name: '濃兩層', hint: '再多一層（九度、十一或十三度）', changes: lvl(2) },
        { id: 'density:-2', name: '退回骨架', hint: '只留最基本的三個音', changes: lvl(-2) },
      ];
    }
    case 'clear': {
      const shell = all((c) => {
        const f = facts(c.intervals);
        const keep = [f.third ?? (has(c.intervals, 5) ? 5 : 2), f.seventh ?? (has(c.intervals, 9) ? 9 : 7), ...f.ext.slice(-1)];
        return { voiceIntervals: [...new Set(keep)].sort((x, y) => x - y) };
      });
      const nofifth = all((c) => {
        const iv = c.intervals.filter((i) => !(m12(i) === 7 && c.intervals.length > 3));
        return { voiceIntervals: iv, spread: 'open' as SpreadPref };
      });
      const two = all((c) => {
        const f = facts(c.intervals);
        const pick = [f.third ?? 7, f.ext.length ? f.ext[f.ext.length - 1] : f.seventh ?? 12];
        return { voiceIntervals: [...new Set(pick)].sort((x, y) => x - y) };
      });
      return [
        { id: 'clear:shell', name: '只留骨架色', hint: '三度、七度和最高的色彩音', changes: shell },
        { id: 'clear:air', name: '拿掉五度、散開', hint: '少一個聲音，多一點空氣', changes: nofifth, o: { spread: 'open' } },
        { id: 'clear:two', name: '只剩兩個聲音', hint: '很淡，調性可能變得模糊', changes: two },
      ];
    }
    case 'smooth': {
      const same = all(() => ({}));
      const line = new Map<string, Change>();
      let prevBass: number | null = nb.before?.bass ?? null;
      for (const c of cells) {
        if (!editable(c) || c.bassLock) { prevBass = c.r.bass ?? prevBass; continue; }
        const opts = bassOptions(c);
        let best = c.bassPc ?? c.root; let bd = Infinity;
        for (const pc of opts) {
          const ref = prevBass ?? 43;
          let d = Math.abs(m12(pc - ref)); d = Math.min(d, 12 - d);
          const cost = d + (pc === c.root ? -0.5 : 0);
          if (cost < bd) { bd = cost; best = pc; }
        }
        line.set(c.r.id, { bassPc: best === c.root ? null : best });
        prevBass = best + 36;
      }
      return [
        { id: 'smooth:least', name: '最少移動', hint: '每個聲音走最近的路', changes: same, o: { bold: 0 } },
        { id: 'smooth:common', name: '共同音不動', hint: '兩格共有的音停在原地', changes: same, o: { hold: 2 } },
        { id: 'smooth:bass', name: '低音也走順', hint: '低音換成和弦裡最近的音，一步一步走', changes: line },
        { id: 'smooth:bold', name: '大膽展開', hint: '保留跳躍，聲音拉得很開', changes: same, o: { bold: 1, spread: 'wide' } },
      ];
    }
    case 'foreign': {
      const parallel = all((c) => { const iv = flipThird(c.intervals); return iv.join() === c.intervals.join() ? null : { intervals: iv }; });
      const secondary = all((c, i) => {
        if (ed.length > 1 && i % 2 === 0) return null;
        const nr = nextRootOf(c);
        if (nr === null) return null;
        return { root: m12(nr + 7), intervals: [0, 4, 7, 10], bassPc: null };
      });
      const borrowed = all((c) => {
        const d = m12(c.root - a.home);
        const map: Record<number, { d: number; iv: number[] }> = { 0: { d: 0, iv: [0, 3, 7, 14] }, 5: { d: 5, iv: [0, 3, 7, 9] }, 9: { d: 8, iv: [0, 4, 7, 11] }, 7: { d: 10, iv: [0, 4, 7] }, 2: { d: 2, iv: [0, 3, 6, 10] }, 4: { d: 3, iv: [0, 4, 7, 11] } };
        const m = map[d];
        if (!m) { const iv = flipThird(c.intervals); return iv.join() === c.intervals.join() ? null : { intervals: iv }; }
        return { root: m12(a.home + m.d), intervals: m.iv, bassPc: null };
      });
      const colour = all((c) => {
        const f = facts(c.intervals);
        if (f.dominant) return { intervals: add(c.intervals.filter((i) => i !== 14), 13) };
        if (f.major) return { intervals: add(c.intervals, 18) };
        if (f.minor) return { intervals: add(c.intervals.filter((i) => i !== 10), 11) };
        return { intervals: add(c.intervals, 13) };
      });
      return [
        { id: 'foreign:parallel', name: '明暗互換', hint: '亮的變暗、暗的變亮', changes: parallel },
        { id: 'foreign:secondary', name: '借一個推力', hint: '讓某一格強烈地推向下一格', changes: secondary },
        { id: 'foreign:borrowed', name: '平行世界借色', hint: '從同一個家的暗面借顏色', changes: borrowed },
        { id: 'foreign:colour', name: '加一個異色音', hint: '每格加一個不在原色票裡的音', changes: colour },
      ];
    }
    case 'gravity': {
      const to = (pick: (c: Cell) => number | null) => all((c) => { if (c.bassLock) return null; const pc = pick(c); return pc === null || pc === (c.bassPc ?? c.root) ? null : { bassPc: pc === c.root ? null : pc, keepUpper: true }; });
      const firstBass = cells[0] ? (cells[0].bassPc ?? cells[0].root) : a.home;
      return [
        { id: 'gravity:third', name: '踩在三度上', hint: '和弦本體不變，低音換成三度', changes: to((c) => { const t = facts(c.intervals).third; return t === null ? null : m12(c.root + t); }) },
        { id: 'gravity:fifth', name: '踩在五度上', hint: '和弦本體不變，低音換成五度', changes: to((c) => { const t = facts(c.intervals).fifth; return t === null ? null : m12(c.root + t); }) },
        { id: 'gravity:pedal', name: '不動的底', hint: '低音停在同一個音，上面照常走', changes: to(() => firstBass) },
      ];
    }
    case 'detour': {
      const approach = (fn: (next: number) => { root: number; intervals: number[]; label?: string }) => all((c) => {
        if (c.r.dur < 1920) return null;
        const nr = nextRootOf(c);
        if (nr === null) return null;
        const at = c.r.start + Math.round(c.r.dur / 2 / 960) * 960;
        const x = fn(nr);
        // already the same chord: a split would only repeat it
        if (m12(x.root) === c.root && x.intervals.join() === c.intervals.join()) return null;
        return { split: { at, root: m12(x.root), intervals: x.intervals, bassPc: null } };
      });
      return [
        { id: 'detour:dom', name: '推一下', hint: '後半格加一個推向下一格的和弦', changes: approach((n) => ({ root: n + 7, intervals: [0, 4, 7, 10] })) },
        { id: 'detour:tritone', name: '從半音上滑下來', hint: '後半格從下一格的半音上方滑進去', changes: approach((n) => ({ root: n + 1, intervals: [0, 4, 7, 10] })) },
        { id: 'detour:dim', name: '半音爬上去', hint: '後半格用一個不穩定的和弦爬上去', changes: approach((n) => ({ root: n - 1, intervals: [0, 3, 6, 9] })) },
        { id: 'detour:sus', name: '懸著推過去', hint: '後半格懸著，再進下一格', changes: approach((n) => ({ root: n + 7, intervals: [0, 5, 7, 10] })) },
      ];
    }
    case 'suspense': {
      const targets = ed.filter((c) => facts(c.intervals).dominant);
      const tset = new Set((targets.length ? targets : last ? [last] : []).map((c) => c.r.id));
      const sus = all((c) => (tset.has(c.r.id) ? { intervals: susOf(c.intervals) } : null));
      const susRes = all((c) => (tset.has(c.r.id) && c.r.dur >= 1920 ? { splitFirst: { root: c.root, intervals: susOf(c.intervals), bassPc: c.bassPc } } : null));
      const out: Gen[] = [
        { id: 'suspense:sus', name: '懸在半空', hint: '把三度換成四度，不急著落地', changes: sus },
        { id: 'suspense:resolve', name: '懸著再落下', hint: '前半格懸著，後半格才回來', changes: susRes },
      ];
      if (last) {
        const isHome = last.root === m12(a.home);
        out.push({ id: 'suspense:avoid', name: '不照預期結束', hint: isHome ? '最後一格不回家，換到旁邊' : '最後一格換成意外的顏色', changes: new Map([[last.r.id, isHome ? { root: m12(a.home + (a.minor ? 8 : 9)), intervals: a.minor ? [0, 4, 7, 11] : [0, 3, 7, 10], bassPc: null } : { root: m12(last.root + 8), intervals: [0, 4, 7, 11], bassPc: null }]]) });
        const k = cells.indexOf(last);
        if (k > 0) {
          const prev = cells[k - 1];
          out.push({ id: 'suspense:hold', name: '前一格延長', hint: '前一個顏色多停一格（取代原本的最後一格）', changes: new Map([[last.r.id, { root: prev.root, intervals: prev.intervals, bassPc: prev.bassPc }]]) });
        }
      }
      return out;
    }
    case 'reverse': {
      const goal = new Map<string, Change>();
      cells.forEach((c, k) => {
        if (k === 0 || !editable(c)) return;
        const p0 = cells[k - 1];
        if (facts(p0.intervals).dominant && m12(p0.root - c.root) === 7) goal.set(c.r.id, { root: m12(c.root + 9), intervals: [0, 3, 7, 10], bassPc: null });
      });
      if (!goal.size && last) goal.set(last.r.id, { root: m12(last.root - 3), intervals: flipThird(last.intervals), bassPc: null });
      const swap = new Map<string, Change>();
      const rev = [...ed].reverse();
      ed.forEach((c, i) => { const s = rev[i]; if (s !== c) swap.set(c.r.id, { root: s.root, intervals: s.intervals, bassPc: s.bassPc }); });
      const rot = new Map<string, Change>();
      if (ed.length > 1) ed.forEach((c, i) => { const s = ed[(i + 1) % ed.length]; rot.set(c.r.id, { root: s.root, intervals: s.intervals, bassPc: s.bassPc }); });
      return [
        { id: 'reverse:goal', name: '換一個去向', hint: '本來要到的地方，換成意外的旁邊（不是把音倒過來）', changes: goal },
        { id: 'reverse:swap', name: '順序倒過來', hint: '沒鎖的格子，和弦順序前後對調；時間不變', changes: swap },
        { id: 'reverse:rotate', name: '從第二格開始', hint: '整串往前轉一格', changes: rot },
      ];
    }
    case 'release': {
      const hc = homeChord(a.home, a.minor);
      const out: Gen[] = [];
      if (last) out.push({ id: 'release:home', name: '回到家', hint: '最後一格落在最安定的地方', changes: new Map([[last.r.id, { root: hc.root, intervals: hc.intervals, bassPc: null }]]) });
      out.push({ id: 'release:calm', name: '鬆開張力', hint: '拿掉推力和摩擦，留下柔和的音', changes: all((c) => { const iv = calm(c.intervals); return iv.join() === c.intervals.join() ? null : { intervals: iv }; }) });
      if (last && last.r.dur >= 1920) out.push({ id: 'release:plagal', name: '慢慢回家', hint: '最後一格先停在旁邊，再回家', changes: new Map([[last.r.id, { root: hc.root, intervals: hc.intervals, bassPc: null, splitFirst: { root: m12(a.home + 5), intervals: a.minor ? [0, 3, 7] : [0, 4, 7], bassPc: null } }]]) });
      return out;
    }
    case 'wild': {
      const strength = a.strength ?? 2;
      const one = (k: number) => {
        const r2 = makeRng(a.seed + k * 7919);
        const n = Math.max(1, Math.ceil(ed.length * [0.3, 0.55, 1][strength - 1]));
        const pick = [...ed].sort(() => r2.next() - 0.5).slice(0, n);
        const m = new Map<string, Change>();
        const odd: number[][] = [[0, 5, 10], [0, 4, 8], [0, 2, 7], [0, 3, 6, 9], [0, 4, 7, 11, 18], [0, 1, 7], [0, 4, 10, 15]];
        for (const c of pick) {
          const op = r2.int(0, strength >= 3 ? 3 : 2);
          if (op === 0) m.set(c.r.id, { root: m12(c.root + r2.pick([3, 4, -3, -4])), bassPc: null });
          else if (op === 1) m.set(c.r.id, { intervals: r2.pick(odd) });
          else if (op === 2) m.set(c.r.id, { root: m12(c.root + 6), intervals: r2.pick([c.intervals, [0, 4, 7, 10], [0, 3, 7, 10]]), bassPc: null });
          else m.set(c.r.id, { root: m12(c.root + r2.int(1, 11)), intervals: r2.pick(odd), bassPc: r2.next() < 0.5 ? null : m12(c.root) });
        }
        return m;
      };
      return [0, 1, 2].map((k) => ({ id: `wild:${strength}:${k}`, name: ['變異 一', '變異 二', '變異 三'][k], hint: strength === 1 ? '改一點點' : strength === 2 ? '改好幾格' : '幾乎每格都變', changes: one(k), o: { bold: 0.5 } }));
    }
  }
}

/** Variants of one tool on a span. Never returns a copy of the work; says why when it can't. */
export function alchemy(p: Project, scope: Span, tool: ToolId, a: AlchemyOpts): { variants: Variant[]; note?: string } {
  const cells = cellsIn(p, scope);
  if (!cells.length) return { variants: [], note: '這個範圍裡還沒有有聲音的格子' };
  if (!cells.some(editable)) return { variants: [], note: cells.some((c) => c.micro) ? '這些格子有半音之間的音，煉金不會猜它們是什麼和弦' : '這些格子都鎖住了' };
  const out: Variant[] = [];
  const seen = new Set<string>([sigOf(p)]);
  for (const g of gens(tool, cells, p, scope, a)) {
    const b = build(p, scope, cells, g.changes, { label: `${tool}`, ...(g.o ?? {}) });
    if (!b) continue;
    const s = sigOf(b.project);
    if (seen.has(s)) continue;
    seen.add(s);
    out.push({ id: g.id, name: g.name, hint: g.hint, project: b.project, changed: b.changed, cells: b.cells });
  }
  const note = out.length === 0
    ? tool === 'detour' ? '格子太短（不到半小節兩次），不能再繞路' : '這個工具在這裡做不出不同的聲音'
    : out.length === 1 && a.level === undefined ? '只找到一個不同的版本' : undefined;
  return { variants: out.slice(0, 4), note };
}

/** Signature of the harmony as it sounds. */
export function sigOf(p: Project): string {
  return (harmonyOf(p)?.regions ?? []).map((r) => `${r.start}+${r.dur}:${r.upper.join('.')}/${r.bass ?? '-'}`).sort().join(' ');
}

/** Copy one original strip span from a variant into the work (「只採用這一格」). */
export function takeCell(work: Project, variant: Project, span: Span): Project {
  const vh = harmonyOf(variant);
  if (!vh) return work;
  let q = work;
  const fresh = vh.regions.filter((r) => r.start >= span.start && r.start < span.end);
  const wh = harmonyOf(q)!;
  // drop the work's strips in this span, then put the variant's pieces (re-rendered, same pitches)
  let h = wh;
  for (const r of h.regions.filter((x) => x.start >= span.start && x.start < span.end)) {
    const drop = new Set(r.noteIds);
    q = { ...q, notes: q.notes.filter((n) => !drop.has(n.id)) };
  }
  h = { ...h, regions: h.regions.filter((x) => !(x.start >= span.start && x.start < span.end)) };
  q = withHarmony(q, h);
  for (const r of fresh) { q = putRegion(q, harmonyOf(q)!, { ...r, noteIds: [] }); }
  return q;
}
