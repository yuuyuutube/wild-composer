/** Two parents. Each method says exactly what it took from whom, what it repeated and what it left out. */
import { climb, type Ground } from './harmony';
import { signature } from './locks';
import { BAR, BEAT, barsIn, centerOf, leafId, phrase, problems, withFreshIds, type Leaf, type Phrase } from './model';
import { repitch, voiceRange, type Shoot } from './evolve';
import { slice } from './transform';
import type { Lean } from './worlds';

export type Mix = 'rhythm' | 'splice' | 'talk' | 'shape' | 'weave' | 'touch';
export const MIXES: Array<{ id: Mix; name: string; hint: string }> = [
  { id: 'rhythm', name: '借來的節奏', hint: '用第一株的節奏，唱第二株的音' },
  { id: 'splice', name: '頭尾交換', hint: '第一株的開頭，接第二株的結尾' },
  { id: 'talk', name: '一問一答', hint: '第一株說完，第二株回答' },
  { id: 'shape', name: '借來的輪廓', hint: '第一株的節奏與高度，照第二株的起伏走' },
  { id: 'weave', name: '交錯生長', hint: '一小節你，一小節我' },
  { id: 'touch', name: '借來的表情', hint: '第一株的音，用第二株的輕重說' },
];
const octave = (from: number, to: number) => Math.round((to - from) / 12) * 12;
const oct = (k: number) => (k ? `，${k > 0 ? '高' : '低'} ${Math.abs(k / 12)} 個八度` : '');
/** B's order of pitches laid on n places: once if it fits, stretched evenly, or gone round again. */
function lay(k: number, n: number, how: 'loop' | 'even'): number[] { return Array.from({ length: n }, (_, i) => (how === 'loop' ? i % k : k === 1 ? 0 : Math.round((i * (k - 1)) / Math.max(1, n - 1)))); }
const onTempo = (a: number, b: number) => (a !== b ? `兩株速度不同（${a}／${b}），以拍子對齊` : '');

export function cross(A: Phrase, B: Phrase, mix: Mix, g: Ground, lean: Lean, opt: { seed: number; cutA?: number; cutB?: number; bpmA?: number; bpmB?: number }): { shoots: Shoot[]; note?: string } {
  if (!A.notes.length || !B.notes.length) return { shoots: [], note: '兩株都要有音才能雜交。' };
  const out: Shoot[] = [], seen = new Set<string>(), tempo = onTempo(opt.bpmA ?? 0, opt.bpmB ?? 0);
  const put = (idea: string, aim: string, said: string, len: number, ns: Leaf[] | null) => {
    if (!ns?.length) return;
    const p = phrase(len, ns.filter((n) => n.s < len).map((n) => (n.s + n.d > len ? { ...n, d: len - n.s, ...(n.c ? { c: n.c.filter((x) => x.tickOffset <= len - n.s) } : {}) } : n)));
    const sig = signature(p) + p.notes[0].p + p.notes.map((n) => Math.round(n.v * 20)).join();
    if (problems(p).length || seen.has(sig)) return;
    seen.add(sig);
    out.push({ id: leafId(), way: `cross-${mix}`, idea, phrase: p, seed: opt.seed, aim, said: [said, tempo].filter(Boolean).join('；'), share: 1 });
  };
  const o = octave(centerOf(B.notes), centerOf(A.notes)), nA = A.notes.length, nB = B.notes.length;
  const bare = (n: Leaf): Leaf => { const { c: _c, ...r } = n; return r; };
  const { lo, hi } = voiceRange(A, lean);
  const env = { g, lean, lo: lo - 2, hi: hi + 2, seed: opt.seed };
  if (mix === 'rhythm') {
    for (const how of ['loop', 'even'] as const) {
      const map = lay(nB, nA, how), used = new Set(map).size;
      const fit = nA === nB ? '剛好一個對一個' : how === 'loop' && nA > nB ? `第二株的音不夠，從頭再走${nA >= nB * 2 ? '幾輪' : '一輪'}` : used < nB ? `第二株有 ${nB - used} 個音沒用到` : '第二株有些音重複了';
      const raw = A.notes.map((n, i) => ({ ...bare(n), p: B.notes[map[i]].p + o }));
      put(`exact-${how}`, how === 'loop' ? '音照順序一個一個放上去' : '把整條線拉開，頭尾都留住', `起音和長短全是第一株的，音高全是第二株的${oct(o)}；${fit}`, A.len, raw);
      put(`fit-${how}`, how === 'loop' ? '同上，落腳的地方跟著和弦' : '拉開之後，落腳的地方跟著和弦', `起音和長短全是第一株的；音高跟著第二株${oct(o)}，碰到和弦時靠過去；${fit}`, A.len, repitch(raw, (n, i) => ({ aim: n.p, pull: 0.8, ...(i ? { move: raw[i].p - raw[i - 1].p, keep: 0.4 } : {}) }), env, { step: 0.4 }));
    }
    const line = lay(nB, nA, 'even').map((i) => B.notes[i].p + o);
    put('turned', '第二株的音倒著走一遍', `起音和長短全是第一株的，第二株的音從最後一個往前${oct(o)}`, A.len, A.notes.map((n, i) => ({ ...bare(n), p: line[nA - 1 - i] })));
  } else if (mix === 'splice') {
    const ca = opt.cutA ?? Math.max(BEAT * 2, Math.round(A.len / 2 / (BEAT * 2)) * BEAT * 2), cb = opt.cutB ?? Math.max(0, Math.floor(B.len / 2 / (BEAT * 2)) * BEAT * 2);
    for (const [k, [a, b]] of ([[ca, cb], [ca, 0], [Math.max(BEAT, ca - BEAT * 2), cb]] as Array<[number, number]>).entries()) {
      const h = slice(A, 0, a), t = slice(B, b, B.len);
      if (!h.notes.length || !t.notes.length) continue;
      const len = Math.ceil((a + t.len) / BAR - 1e-9) * BAR;
      const words = `第一株的前 ${a / BEAT} 拍，接第二株第 ${b / BEAT + 1} 拍以後`;
      const j = h.notes[h.notes.length - 1].p, f = t.notes[0].p, up = octave(f, j);
      put(`join-${k}`, ['各取一半', '接上整株', '早一點接'][k], words + oct(up), len, [...h.notes, ...withFreshIds(t.notes).map((n) => ({ ...n, s: n.s + a, p: n.p + up }))]);
      const all = [...h.notes, ...withFreshIds(t.notes).map((n) => ({ ...bare(n), s: n.s + a, p: n.p + up }))], at = h.notes.length;
      if (k < 2) put(`graft-${k}`, '接縫的地方走順一點', `${words}${oct(up)}；接縫後兩個音移了位置`, len, repitch(all, (n, i) => (i >= at && i < at + 2 ? { aim: n.p, pull: 0.3 } : null), env, { step: 1.6 }));
    }
  } else if (mix === 'talk') {
    const base = barsIn(A.len) * BAR, reply = (ns: Leaf[], off: number) => [...A.notes, ...withFreshIds(ns).map((n) => ({ ...n, s: n.s + base + off }))], len = base + barsIn(B.len) * BAR;
    put('plain', '兩句都原封不動', '第一株說完，第二株一個音都沒改', len, reply(B.notes, 0));
    put('near', '用差不多的高度回答', `第二株移到第一株的高度${oct(o) || '（本來就差不多）'}`, len, reply(B.notes.map((n) => ({ ...n, p: n.p + o })), 0));
    const wait = B.notes[0].s < 480 ? BEAT : 0;
    if (wait) put('breath', '停一拍才開口', '第二株晚一拍進來', len + BAR, reply(B.notes, wait));
    const j = A.notes[A.notes.length - 1].p, sh = climb(g, base, j, 0) - B.notes[0].p;
    const moved = B.notes.map((n) => ({ ...bare(n), p: n.p + sh }));
    const said = repitch(moved, (n, i) => ({ aim: n.p, pull: 0.6, ...(i ? { move: moved[i].p - moved[i - 1].p, keep: 0.5 } : {}) }), env, { step: 0.5 });
    put('caught', '接住前一句最後的音再往下說', '第二株的節奏不變，從第一株停下的地方開始', len, said && reply(said, 0));
  } else if (mix === 'shape') {
    const cb = centerOf(B.notes), ca = centerOf(A.notes);
    for (const k of [1, 0.6, 1.4]) put(`shape-${k}`, k === 1 ? '照著走' : k < 1 ? '淡淡地照著走' : '誇張地照著走', '時間全是第一株的，起伏照第二株', A.len, repitch(A.notes.map(bare), (n) => { const x = (n.s / A.len) * B.len, b = [...B.notes].reverse().find((q) => q.s <= x) ?? B.notes[0]; return { aim: ca + (b.p - cb) * k, pull: 0.8 }; }, env, { step: 0.5 }));
  } else if (mix === 'weave') {
    for (const unit of [BAR, BEAT * 2]) for (const first of [0, 1]) {
      const len = Math.max(barsIn(A.len), barsIn(B.len)) * BAR, ns: Leaf[] = [];
      for (let k = 0, t = 0; t < len; k++, t += unit) { const S = (k + first) % 2 ? B : A, u = (S === B ? o : 0); ns.push(...withFreshIds(slice(S, t % S.len, Math.min(S.len, (t % S.len) + unit)).notes).map((n) => ({ ...n, s: n.s + t, p: n.p + u }))); }
      put(`weave-${unit}-${first}`, unit === BAR ? '一小節換一次' : '兩拍換一次', `${first ? '第二株' : '第一株'}先說，${unit === BAR ? '每小節' : '每兩拍'}換人${oct(o)}`, len, ns);
    }
  } else {
    const map = lay(nB, nA, 'even');
    put('loud', '只借輕重', `音和時間全是第一株的，輕重來自第二株${nA === nB ? '' : '（按比例對應）'}`, A.len, A.notes.map((n, i) => ({ ...n, v: B.notes[map[i]].v })));
    put('gate', '輕重和斷連都借', '音和起音是第一株的，輕重與斷連來自第二株', A.len, A.notes.map((n, i) => { const b = B.notes[map[i]], bi = map[i], gap = (B.notes[bi + 1]?.s ?? B.len) - b.s, mine = (A.notes[i + 1]?.s ?? A.len) - n.s; return n.c ? { ...n, v: b.v } : { ...n, v: b.v, d: Math.max(120, Math.round(mine * Math.min(1, b.d / Math.max(1, gap)))) }; }));
  }
  return { shoots: out.slice(0, 6), note: out.length ? undefined : '這兩株用這個方法接不起來，換一種試試。' };
}
