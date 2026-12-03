/**
 * SCULPT suggestions: each one is a set of erasures (or restores) over the chosen
 * sections. They only ever touch the erase ranges of clips — no note is deleted,
 * locked players are never changed, and Undo / 「恢復」 bring everything back.
 */
import { BAR, BEAT, type Role, type Song } from './types';
import { layout, setErased } from './song';

export interface SculptDef {
  id: string;
  name: string;
  hint: string;
  apply: (s: Song, a: number, b: number) => Song;
}

const lanesOf = (s: Song, pred: (r: Role) => boolean) => s.lanes.filter((l) => !l.locked && pred(l.role)).map((l) => l.id);
const all = (s: Song) => lanesOf(s, () => true);

export const SCULPTS: SculptDef[] = [
  {
    id: 'everyone', name: '所有人上場', hint: '這一段每位樂手都出聲',
    apply: (s, a, b) => setErased(s, all(s), a, b, false),
  },
  {
    id: 'harmony-only', name: '只留下和聲', hint: '只剩和聲，其他人休息',
    apply: (s, a, b) => setErased(setErased(s, lanesOf(s, (r) => r === 'harmony'), a, b, false), lanesOf(s, (r) => r !== 'harmony'), a, b, true),
  },
  {
    id: 'drums-rest', name: '鼓手休息', hint: '鼓停下來，其他人照常',
    apply: (s, a, b) => setErased(s, lanesOf(s, (r) => r === 'drums'), a, b, true),
  },
  {
    id: 'lead-alone', name: '讓主角獨白', hint: '只剩主旋律',
    apply: (s, a, b) => setErased(setErased(s, lanesOf(s, (r) => r === 'melody'), a, b, false), lanesOf(s, (r) => r !== 'melody'), a, b, true),
  },
  {
    id: 'air', name: '增加空氣', hint: '伴奏每隔一小節後半休息，旋律不動',
    apply: (s, a, b) => {
      let out = s;
      const lanes = lanesOf(s, (r) => r !== 'melody');
      for (let bar = a, k = 0; bar < b; bar += BAR, k++) if (k % 2 === 1) out = setErased(out, lanes, bar + BAR / 2, Math.min(b, bar + BAR), true);
      return out;
    },
  },
  {
    id: 'bass-late', name: '低音晚點來', hint: '前半段沒有低音',
    apply: (s, a, b) => setErased(s, lanesOf(s, (r) => r === 'bass'), a, a + Math.max(BAR, Math.round((b - a) / 2 / BAR) * BAR), true),
  },
  {
    id: 'breath', name: '高潮前留一口氣', hint: '最後兩拍全部安靜',
    apply: (s, a, b) => setErased(s, all(s), Math.max(a, b - 2 * BEAT), b, true),
  },
  {
    id: 'fade-away', name: '逐漸退場', hint: '鼓先走、低音再走、最後剩旋律',
    apply: (s, a, b) => {
      const at = (f: number) => a + Math.round(((b - a) * f) / BEAT) * BEAT;
      let out = setErased(s, lanesOf(s, (r) => r === 'drums'), at(0.25), b, true);
      out = setErased(out, lanesOf(s, (r) => r === 'bass' || r === 'response'), at(0.5), b, true);
      out = setErased(out, lanesOf(s, (r) => r === 'harmony' || r === 'other' || r === 'unknown'), at(0.75), b, true);
      return out;
    },
  },
];

export const sculptById = (id: string) => SCULPTS.find((x) => x.id === id) ?? null;

/** Song-time range covered by these sections (in order, contiguous or not: min start … max end). */
export function rangeOf(s: Song, sectionIds: string[]): { a: number; b: number } | null {
  const lay = layout(s).filter((x) => sectionIds.includes(x.id));
  if (!lay.length) return null;
  return { a: Math.min(...lay.map((x) => x.start)), b: Math.max(...lay.map((x) => x.end)) };
}

export function applySculpt(s: Song, id: string, sectionIds: string[]): Song {
  const def = sculptById(id);
  const r = rangeOf(s, sectionIds);
  if (!def || !r) return s;
  return def.apply(s, r.a, r.b);
}

/** Toggle one cell (a lane over a bar range): erased ⇄ sounding. */
export function toggleCell(s: Song, laneId: string, a: number, b: number, erase: boolean): Song {
  return setErased(s, [laneId], a, b, erase);
}
