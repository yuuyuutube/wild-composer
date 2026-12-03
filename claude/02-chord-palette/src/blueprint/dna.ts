/**
 * 私人和聲基因 — analysis (P2, pure).
 *
 * Counts only what the user explicitly kept or did, on this device:
 *   - the collection (saved progressions),
 *   - the works saved in 02 (their harmony strips),
 *   - accepted actions (only when the user lets 02 keep that log; previews and
 *     suggestions are never counted as liking something).
 * Every list shows its count AND what it was counted from ("5 of 18 chords in 4 saved
 * progressions"). Below a minimum the list says 還在探索 instead of drawing bars. There is
 * no preference score, no percentage, no guessing of moods from notes: mood words come
 * only from the user's own tags.
 */
import { perfById } from '@core/harmony/performance';
import { m12, qualityOf, snapFor } from './chords';
import { recipeById, RECIPES, STYLE_NAMES, type Recipe, type Style } from './recipes';
import { worldById } from './worlds';
import { describeMix, cleanMix } from './worldmix';

/** One accepted action (the log is optional and local). */
export interface DnaEvent { id: string; at: number; kind: string; label: string; ref?: string }

export interface Chordish { root: number; intervals: number[]; bass: number | null; perf: string }
export interface DnaSaved {
  name: string; tags: string[]; createdAt: number;
  source: { kind: string; recipeId?: string };
  chords: Chordish[];
}
export interface DnaWork { title: string; updatedAt: number; chords: Chordish[]; world?: { id: string; mix?: unknown } | null }
export interface DnaInput { saved: DnaSaved[]; works: DnaWork[]; events: DnaEvent[] }

export interface DnaRow { key: string; label: string; count: number; theory?: string }
export interface DnaSection {
  id: string;
  title: string;
  /** What the counts are out of, in words ("18 個和弦，來自 4 組收藏"). */
  scope: string;
  /** The denominator. */
  total: number;
  rows: DnaRow[];
  /** Rows that could not be classified, kept apart (e.g. 未知音群). */
  unknown?: DnaRow;
  enough: boolean;
}
export interface DnaReport { sections: DnaSection[]; range: { from: number; to: number } | null; counts: { saved: number; works: number; events: number } }

/** Below this many items a section says 還在探索. */
export const DNA_MIN = 5;

function tally(keys: Array<{ key: string; label: string; theory?: string }>): DnaRow[] {
  const m = new Map<string, DnaRow>();
  for (const k of keys) { const r = m.get(k.key); if (r) r.count++; else m.set(k.key, { key: k.key, label: k.label, theory: k.theory, count: 1 }); }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function section(id: string, title: string, scope: string, keys: Array<{ key: string; label: string; theory?: string }>, unknownKey?: string): DnaSection {
  const all = tally(keys);
  const unknown = unknownKey ? all.find((r) => r.key === unknownKey) : undefined;
  const rows = all.filter((r) => r !== unknown);
  return { id, title, scope, total: keys.length, rows, unknown, enough: keys.length >= DNA_MIN };
}

const UNKNOWN = '?';

/** The colour family of a chord (its swatch name), or 未知音群. Theory name kept for the advanced view. */
function qualityKey(c: Chordish) {
  const q = qualityOf(c.intervals);
  if (!q) return { key: UNKNOWN, label: '未知音群' };
  const s = snapFor(c.intervals);
  return { key: `q:${q.suffix}`, label: s.name, theory: q.suffix || '大三和弦' };
}

/** 9th, 11th or 13th above a chord (written an octave up, or as 2 / 4-with-a-third / 6-with-a-seventh). */
function hasExtension(c: Chordish): boolean {
  if (c.intervals.some((i) => i >= 12)) return true;
  const pcs = new Set(c.intervals.map((i) => m12(i)));
  const third = pcs.has(3) || pcs.has(4);
  const seventh = pcs.has(10) || pcs.has(11);
  return pcs.has(2) || pcs.has(1) || (pcs.has(5) && third) || (pcs.has(9) && seventh);
}

function bassMoves(chords: Chordish[]) {
  const out: Array<{ key: string; label: string }> = [];
  for (let i = 1; i < chords.length; i++) {
    const a = chords[i - 1].bass ?? chords[i - 1].root;
    const b = chords[i].bass ?? chords[i].root;
    const d = m12(b - a);
    const key = d === 0 ? 'same' : d === 11 || d === 10 ? 'down-step' : d === 1 || d === 2 ? 'up-step' : d === 5 || d === 7 ? 'fourth-fifth' : 'leap';
    const label = { same: '停在原地', 'down-step': '一步一步往下', 'up-step': '一步一步往上', 'fourth-fifth': '跳四度或五度（最常見的「往前走」）', leap: '其他的跳躍' }[key];
    out.push({ key, label });
  }
  return out;
}

/** Where a progression ends, compared with where it began (no key is assumed). */
function endingOf(chords: Chordish[]) {
  if (chords.length < 2) return null;
  const first = chords[0];
  const last = chords[chords.length - 1];
  const prev = chords[chords.length - 2];
  if (m12(last.root - first.root) === 0) {
    const fall = m12((prev.bass ?? prev.root) - (last.bass ?? last.root));
    return fall === 7 ? { key: 'home-fifth', label: '回到開頭的和弦（從五度落下來）' } : { key: 'home', label: '回到開頭的和弦' };
  }
  return { key: 'away', label: '停在別的地方（沒有回到開頭）' };
}

const SOURCE_NAMES: Record<string, string> = { recipe: '配方', work: '自己的作品', alchemy: '煉金', breed: '育種', journey: '旅程', import: '匯入', surprise: '驚喜卡', world: '平行世界' };
const KIND_NAMES: Record<string, string> = { recipe: '用了一組配方', draw: '抽到的進行', alchemy: '煉金', surprise: '驚喜卡', world: '平行世界', breed: '育種', journey: '旅程', chip: '色票', context: '替一格找搭配', sketch: '底稿', mix: '混色', private: '私人色票', recolour: '整首換色', wizard: '精靈' };

const fmtDate = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function analyze(input: DnaInput): DnaReport {
  const { saved, works, events } = input;
  const savedChords = saved.flatMap((s) => s.chords);
  const workChords = works.flatMap((w) => w.chords);
  const allChords = [...savedChords, ...workChords];
  const sv = `${saved.length} 組收藏`;
  const wk = `${works.length} 首作品`;
  const ev = `${events.length} 次採用`;
  const sections: DnaSection[] = [];

  sections.push(section('quality', '最常出現的和弦顏色', `${allChords.length} 個和弦，來自 ${sv}和 ${wk}`, allChords.map(qualityKey), UNKNOWN));
  sections.push(section('extension', '有沒有加延伸音（更多層的顏色）', `${allChords.length} 個和弦，來自 ${sv}和 ${wk}`, allChords.map((c) => (qualityOf(c.intervals) === null ? { key: UNKNOWN, label: '未知音群' } : hasExtension(c) ? { key: 'ext', label: '有延伸音' } : { key: 'plain', label: '沒有延伸音' })), UNKNOWN));
  const moves = [...saved.map((s) => s.chords), ...works.map((w) => w.chords)].flatMap(bassMoves);
  sections.push(section('bass', '低音怎麼移動', `${moves.length} 次換和弦，來自 ${sv}和 ${wk}`, moves));
  const ends = saved.map((s) => endingOf(s.chords)).filter(Boolean) as Array<{ key: string; label: string }>;
  sections.push(section('ending', '收藏的結尾', `${ends.length} 組收藏（兩個和弦以上）`, ends));

  // recipe families: collected from a recipe, or accepted as a recipe
  const recipeRefs = [
    ...saved.filter((s) => s.source.recipeId).map((s) => s.source.recipeId!),
    ...events.filter((e) => e.ref && e.ref.startsWith('recipe:')).map((e) => e.ref!.slice(7)),
  ].map((id) => recipeById(id)).filter(Boolean) as Recipe[];
  sections.push(section('family', '喜歡的配方風格', `${recipeRefs.length} 次（收藏的配方＋採用的配方）`, recipeRefs.map((r) => ({ key: r.style, label: STYLE_NAMES[r.style] }))));

  const perfs = allChords.filter((c) => c.perf).map((c) => ({ key: c.perf, label: perfById(c.perf).name }));
  sections.push(section('perf', '常用的彈法', `${perfs.length} 個和弦，來自 ${sv}和 ${wk}`, perfs));

  const worlds = [
    ...works.filter((w) => w.world?.id).map((w) => (w.world!.id === 'mix' ? { key: 'mix', label: `自己配的：${describeMix(cleanMix(w.world!.mix))}` } : { key: w.world!.id, label: worldById(w.world!.id)?.name ?? '已經不在的世界' })),
  ];
  sections.push(section('world', '作品住在哪個世界', `${worlds.length} 首有選世界的作品（共 ${wk}）`, worlds));

  const origins = saved.map((s) => ({ key: s.source.kind, label: SOURCE_NAMES[s.source.kind] ?? s.source.kind }));
  sections.push(section('origin', '收藏從哪裡來', `${sv}`, origins));

  const acts = events.map((e) => ({ key: e.kind, label: KIND_NAMES[e.kind] ?? e.kind }));
  sections.push(section('actions', '採用過的操作', `${ev}（只算按了「採用」的，試聽不算）`, acts));

  const tags = saved.flatMap((s) => s.tags.map((t) => ({ key: `t:${t}`, label: t })));
  sections.push(section('tags', '你自己貼的標籤', `${tags.length} 個標籤，來自 ${sv}（情緒只看你寫的字，不從音符猜）`, tags));

  const times = [...saved.map((s) => s.createdAt), ...works.map((w) => w.updatedAt), ...events.map((e) => e.at)].filter((t) => t > 0);
  return { sections, range: times.length ? { from: Math.min(...times), to: Math.max(...times) } : null, counts: { saved: saved.length, works: works.length, events: events.length } };
}

export const rangeText = (r: DnaReport['range']) => (r ? (fmtDate(r.from) === fmtDate(r.to) ? fmtDate(r.from) : `${fmtDate(r.from)} 到 ${fmtDate(r.to)}`) : '還沒有紀錄');

/** How many times each recipe style was used (collection, accepted recipes, works' recipe strips). */
export function styleUse(input: DnaInput): Map<Style, number> {
  const m = new Map<Style, number>();
  const add = (id: string | undefined) => { const r = id ? recipeById(id) : undefined; if (r) m.set(r.style, (m.get(r.style) ?? 0) + 1); };
  for (const s of input.saved) add(s.source.recipeId);
  for (const e of input.events) if (e.ref?.startsWith('recipe:')) add(e.ref.slice(7));
  return m;
}

/**
 * 跳出舒適圈: three recipes from the styles used least (never-used first), three different
 * styles, seeded. Not a recommendation of "better" music — just the parts of the library
 * this person has visited least. `allowed` filters out what the user hid or disliked.
 */
export function comfortZone(input: DnaInput, seed: number, allowed: (r: Recipe) => boolean = () => true, count = 3): Array<{ recipeId: string; style: Style; uses: number }> {
  const use = styleUse(input);
  let s = (seed >>> 0) || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const pool = RECIPES.filter(allowed);
  const styles = [...new Set(pool.map((r) => r.style))].map((st) => ({ st, uses: use.get(st) ?? 0, tie: rnd() })).sort((a, b) => a.uses - b.uses || a.tie - b.tie);
  const out: Array<{ recipeId: string; style: Style; uses: number }> = [];
  for (const { st, uses } of styles) {
    if (out.length >= count) break;
    const of = pool.filter((r) => r.style === st);
    const r = of[Math.floor(rnd() * of.length)];
    if (r) out.push({ recipeId: r.id, style: st, uses });
  }
  return out;
}
