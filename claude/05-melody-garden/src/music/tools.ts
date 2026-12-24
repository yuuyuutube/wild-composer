/** The bench of exact operations. Each says precisely what it does; nothing here listens to taste. Results are shoots like any other: heard first, kept only when you keep them. */
import { climb, type Ground } from './harmony';
import { broken, diff, lockCount, lockWords, type Locks } from './locks';
import { BAR, BEAT, centerOf, end, leafId, nameOf, phrase, problems, withFreshIds, type Leaf, type Phrase } from './model';
import { invert, reverse, sayAgain, stretch, transpose, type Result } from './transform';
import type { Shoot } from './evolve';

export type ToolId = 'move' | 'speed' | 'mirror' | 'back' | 'again' | 'step' | 'trim' | 'shift';
export const TOOLS: Array<{ id: ToolId; name: string; icon: string }> = [
  { id: 'move', name: '搬高搬低', icon: 'up' }, { id: 'speed', name: '拉長縮短', icon: 'stretch' }, { id: 'mirror', name: '倒影', icon: 'flipv' }, { id: 'back', name: '倒著走', icon: 'fliph' },
  { id: 'again', name: '再說一次', icon: 'copy' }, { id: 'step', name: '模進', icon: 'layers' }, { id: 'trim', name: '修剪留白', icon: 'erase' }, { id: 'shift', name: '前後挪', icon: 'right' },
];
export function toolShoots(id: ToolId, p: Phrase, g: Ground, locks: Locks): { shoots: Shoot[]; note?: string } {
  if (!p.notes.length) return { shoots: [], note: '這裡還沒有音。' };
  const out: Shoot[] = [], why = new Set<string>();
  const put = (idea: string, aim: string, r: Result | Leaf[] | Phrase) => {
    let q: Phrase, note = '';
    if (Array.isArray(r)) q = phrase(p.len, r); else if ('notes' in r) q = r; else if (r.ok) { q = r.phrase; note = r.note ?? ''; } else { why.add(r.why); return; }
    if (!q.notes.length || problems(q).length) { why.add('結果不合法'); return; }
    const bad = broken(p, q, locks);
    if (bad.length) { why.add(`「${bad.join('、')}」鎖住了`); return; }
    const bars = q.len / BAR;
    out.push({ id: leafId(), way: `tool-${id}`, idea, phrase: q, seed: 0, aim, said: [`${q.notes.length} 個音，${Number.isInteger(bars) ? bars : bars.toFixed(2)} 小節`, note].filter(Boolean).join('；'), share: diff(p, q).share });
  };
  const ns = p.notes;
  if (id === 'move') for (const [k, w] of [[12, '高八度'], [-12, '低八度'], [7, '高 7 個半音'], [5, '高 5 個半音'], [-5, '低 5 個半音'], [2, '高 2 個半音']] as const) put(`${k}`, `每個音都${w}，其他不變`, transpose(p, k));
  if (id === 'speed') for (const [k, w] of [[2, '慢一倍'], [0.5, '快一倍'], [1.5, '拉長一半'], [0.75, '縮成四分之三']] as const) put(`${k}`, `${w}：音、休止和總長都乘 ${k}，速度不變`, stretch(p, k));
  if (id === 'mirror') for (const [k, w] of [[ns[0].p, `以第一個音 ${nameOf(ns[0].p)}`], [ns[ns.length - 1].p, `以最後一個音 ${nameOf(ns[ns.length - 1].p)}`], [Math.round(centerOf(ns)), `以中間的 ${nameOf(centerOf(ns))}`]] as const) if (!out.some((s) => s.idea === `${k}`)) put(`${k}`, `${w}為鏡面，上變下、下變上`, invert(p, k));
  if (id === 'back') { put('time', '整段時間倒過來，尾巴的空白變成開頭的空白', reverse(p)); const ps = ns.map((n) => ({ p: n.p, c: n.c })).reverse(); if (!ns.some((n) => n.c)) put('pitch', '節奏不動，只把音的順序倒過來', ns.map((n, i) => ({ ...n, p: ps[i].p }))); }
  if (id === 'again') { put('whole', '一模一樣再說一次，留白也留著', sayAgain(p)); const w = sayAgain(p); if (w.ok) { put('oct', '第二次高八度', { len: w.phrase.len, notes: w.phrase.notes.map((n, i) => (i >= ns.length ? { ...n, p: n.p + 12 } : n)) }); put('soft', '第二次輕一點', { len: w.phrase.len, notes: w.phrase.notes.map((n, i) => (i >= ns.length ? { ...n, v: Math.max(0.2, n.v - 0.22) } : n)) }); } }
  if (id === 'step') for (const [k, exact] of [[1, false], [-1, false], [2, false], [-2, false], [2, true], [-2, true]] as const) { const half = withFreshIds(ns).map((n) => ({ ...n, s: n.s + p.len, p: exact ? n.p + k : climb(g, n.s + p.len, n.p, k) })); put(`${k}${exact ? 'x' : ''}`, exact ? `接著再說一次，整句${k > 0 ? '高' : '低'} ${Math.abs(k)} 個半音（音程不變）` : `接著再說一次，${k > 0 ? '往上' : '往下'} ${Math.abs(k)} 階（留在這裡的音裡）`, { len: p.len * 2, notes: [...ns, ...half] }); }
  if (id === 'trim') {
    if (ns.length > 1) { put('tail', '拿掉最後一個音，空白留著', ns.slice(0, -1)); put('head', '拿掉第一個音，空白留著', ns.slice(1)); }
    if (ns.length > 3) put('odd', '每隔一個音留一個', ns.filter((_, i) => i % 2 === 0));
    put('breath', '每個音都短一點，中間透氣', ns.map((n) => (n.c ? n : { ...n, d: Math.max(60, Math.round(n.d * 0.55)) })));
    put('bar', '後面多留一小節空白', { len: p.len + BAR, notes: ns });
  }
  if (id === 'shift') for (const [k, w] of [[480, '晚半拍'], [-480, '早半拍'], [BEAT, '晚一拍'], [-BEAT, '早一拍']] as const) if (ns[0].s + k >= 0 && Math.max(...ns.map(end)) + k <= p.len) put(`${k}`, `整句${w}開始`, ns.map((n) => ({ ...n, s: n.s + k })));
  const note = out.length ? undefined : lockCount(locks) ? `${[...why].join('；') || `「${lockWords(locks)}」擋住了`}。放開鎖定再試。` : [...why].join('；') || '這裡沒有空間可以做這個。';
  return { shoots: out, note };
}
