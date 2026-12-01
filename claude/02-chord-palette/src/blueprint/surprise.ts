/**
 * Surprise cards (P1, pure). Not another way to draw recipes: each card is a
 * small artistic experiment on the work as it is, with a real, audible result.
 * Alchemy is "I want to control this feature"; a surprise is "give me an
 * unexpected experiment". Cards that don't apply (no bass, all locked…) say why
 * and are skipped by the draw.
 */
import { makeRng } from '@core/domain/rng';
import { newId } from '@core/domain/ids';
import type { Project } from '@core/domain/types';
import { harmonyOf, putRegion, withHarmony, type RegionSource } from '@core/harmony/model';
import { swatchById } from '@core/harmony/swatches';
import { facts, m12 } from './chords';
import { build, cellsIn, sigOf, type Span } from './alchemy';

export type CardId = 'bright-sad' | 'fake-home' | 'do-nothing' | 'stranger' | 'one-note' | 'no-ground' | 'shadow' | 'late' | 'window' | 'familiar';

export interface CardDef { id: CardId; name: string; hint: string }

export const CARDS: CardDef[] = [
  { id: 'bright-sad', name: '明亮的悲傷', hint: '旋律不動，和聲往亮一點、開一點的方向' },
  { id: 'fake-home', name: '假裝要回家', hint: '本來要回家的那一格，延後不回去' },
  { id: 'do-nothing', name: '什麼都不做', hint: '有一格不換和聲，讓前一格多停一下' },
  { id: 'stranger', name: '陌生的訪客', hint: '一格換成意想不到的聲音' },
  { id: 'one-note', name: '只換一個音', hint: '只動一個聲音，其他全部不變' },
  { id: 'no-ground', name: '地面消失了', hint: '拿掉一段低音，其他聲音留著' },
  { id: 'shadow', name: '影子跟著走', hint: '一個音一直留在上面，跨過好幾格' },
  { id: 'late', name: '故意慢半拍', hint: '伴奏晚一點才進來，總長和旋律不變' },
  { id: 'window', name: '留下一扇窗', hint: '在一格的後半留下真正的安靜' },
  { id: 'familiar', name: '熟悉的陌生人', hint: '根音順序一樣，換掉和弦的顏色' },
];

export interface SurpriseResult { card: CardDef; project?: Project; changed: string[]; cells: Span[]; note?: string }

/** Try one card on the work (whole piece, locked strips stay). */
export function playCard(p: Project, id: CardId, seed: number, home: number): SurpriseResult {
  const card = CARDS.find((c) => c.id === id)!;
  const scope = { start: 0, end: p.lengthTicks };
  const cells = cellsIn(p, scope);
  const ed = cells.filter((c) => !c.locked && !c.micro);
  const rng = makeRng(seed ^ 0x5eed);
  const fail = (note: string): SurpriseResult => ({ card, changed: [], cells: [], note });
  if (!cells.length) return fail('還沒有和聲：先放一組配方');
  if (!ed.length) return fail('格子都鎖住了');
  const pick = <T,>(a: T[]) => a[Math.floor(rng.next() * a.length) % a.length];
  const done = (r: ReturnType<typeof build>): SurpriseResult => r && sigOf(r.project) !== sigOf(p) ? { card, project: r.project, changed: r.changed, cells: r.cells } : fail('在這裡做不出不同的聲音');
  switch (id) {
    case 'bright-sad': {
      const m = new Map();
      for (const c of ed) {
        const f = facts(c.intervals);
        if (f.minor) m.set(c.r.id, { intervals: c.intervals.map((i) => (m12(i) === 3 ? i + 1 : i)).filter((i) => i !== 10).concat(14), spread: 'open' });
        else if (!c.intervals.some((i) => i >= 12)) m.set(c.r.id, { intervals: [...c.intervals, 14], spread: 'open' });
      }
      return done(build(p, scope, cells, m, { label: 'surprise', spread: 'open' }));
    }
    case 'fake-home': {
      const homes = ed.filter((c, k) => k > 0 && c.root === m12(home));
      const t = homes.length ? homes[homes.length - 1] : ed[ed.length - 1];
      const minor = facts(t.intervals).minor;
      const to = t.root === m12(home) ? { root: m12(home + (minor ? 8 : 9)), intervals: minor ? [0, 4, 7, 11] : [0, 3, 7, 10], bassPc: null } : { root: m12(t.root + 5), intervals: [0, 5, 7, 10], bassPc: null };
      return done(build(p, scope, cells, new Map([[t.r.id, to]]), { label: 'surprise' }));
    }
    case 'do-nothing': {
      const cand = ed.filter((c) => cells.indexOf(c) > 0);
      if (!cand.length) return fail('只有一格，沒有可以延長的');
      const t = pick(cand);
      const prev = cells[cells.indexOf(t) - 1];
      return done(build(p, scope, cells, new Map([[t.r.id, { root: prev.root, intervals: prev.intervals, bassPc: prev.bassPc }]]), { label: 'surprise' }));
    }
    case 'stranger': {
      const t = pick(ed);
      const odd = pick([[0, 1, 7], [0, 4, 8], [0, 5, 10], [0, 3, 6, 9], [0, 4, 10, 15]]);
      return done(build(p, scope, cells, new Map([[t.r.id, { root: m12(t.root + pick([1, 3, 6, 8, 11])), intervals: odd, bassPc: null }]]), { label: 'surprise', bold: 0.5 }));
    }
    case 'one-note': {
      const t = pick(ed);
      const h = harmonyOf(p)!;
      const r = t.r;
      const rootPc = m12(r.root);
      const choices = r.upper.map((x, i) => ({ x, i })).filter((v) => m12(v.x) !== rootPc);
      if (!choices.length) return fail('這一格沒有可以動的音');
      const v = pick(choices);
      const step = pick([-2, -1, 1, 2]);
      const upper = r.upper.map((x, i) => (i === v.i ? x + step : x));
      if (new Set(upper).size !== upper.length) return fail('換了會和別的音重疊');
      const q = putRegion(p, h, { ...r, upper: [...upper].sort((a, b) => a - b), custom: true, source: { kind: 'surprise' as RegionSource['kind'], reason: r.source?.reason, sketch: 'one-note' } });
      return { card, project: q, changed: [r.id], cells: [{ start: r.start, end: r.start + r.dur }] };
    }
    case 'no-ground': {
      const withBass = ed.filter((c) => c.r.bass !== null && !c.bassLock);
      if (!withBass.length) return fail('沒有可以拿掉的低音（或低音都鎖住了）');
      const k = Math.floor(rng.next() * withBass.length);
      const run = withBass.slice(k, k + 2);
      let q = p;
      for (const c of run) q = putRegion(q, harmonyOf(q)!, { ...c.r, bass: null, voicing: { ...c.r.voicing, bass: 'none' }, source: { kind: 'surprise' as RegionSource['kind'], reason: c.r.source?.reason, sketch: 'no-ground' } });
      return { card, project: q, changed: run.map((c) => c.r.id), cells: run.map((c) => ({ start: c.r.start, end: c.r.start + c.r.dur })) };
    }
    case 'shadow': {
      // the top voice of one strip stays as an exact pitch across the next ones
      const k = Math.floor(rng.next() * Math.max(1, ed.length - 1));
      const t = ed[k];
      const top = t.r.upper[t.r.upper.length - 1];
      const run = ed.slice(k + 1, k + 4);
      if (!run.length) return fail('後面沒有格子可以跟');
      let q = p;
      for (const c of run) {
        const upper = [...c.r.upper.filter((x) => Math.abs(x - top) >= 2), top].sort((a, b) => a - b);
        q = putRegion(q, harmonyOf(q)!, { ...c.r, upper, custom: true, source: { kind: 'surprise' as RegionSource['kind'], reason: c.r.source?.reason, sketch: 'shadow' } });
      }
      return { card, project: q, changed: run.map((c) => c.r.id), cells: run.map((c) => ({ start: c.r.start, end: c.r.start + c.r.dur })) };
    }
    case 'late': {
      // every accompaniment onset of a few strips comes an eighth later; notes stay inside their strip
      const run = ed.filter(() => rng.next() < 0.6);
      const use = run.length ? run : [ed[0]];
      const h = harmonyOf(p)!;
      const ids = new Set(use.flatMap((c) => c.r.noteIds));
      const end = new Map(use.flatMap((c) => c.r.noteIds.map((id) => [id, c.r.start + c.r.dur] as const)));
      const notes = p.notes.map((n) => {
        if (!ids.has(n.id)) return n;
        const s = n.startTick + 240;
        const e = Math.min(end.get(n.id)!, n.startTick + n.durationTicks);
        return e - s >= 60 ? { ...n, startTick: s, durationTicks: e - s } : n;
      });
      const regions = h.regions.map((r) => (use.some((c) => c.r.id === r.id) ? { ...r, edited: true, source: { kind: 'surprise' as RegionSource['kind'], reason: r.source?.reason, sketch: 'late' } } : r));
      return { card, project: withHarmony({ ...p, notes }, { ...h, regions }), changed: use.map((c) => c.r.id), cells: use.map((c) => ({ start: c.r.start, end: c.r.start + c.r.dur })) };
    }
    case 'window': {
      const long = ed.filter((c) => c.r.dur >= 1920);
      if (!long.length) return fail('格子都太短，留不出窗');
      const t = pick(long);
      const at = t.r.start + Math.round(t.r.dur / 2 / 960) * 960;
      let q = putRegion(p, harmonyOf(p)!, { ...t.r, dur: at - t.r.start });
      const breath = swatchById('breath')!;
      q = putRegion(q, harmonyOf(q)!, { ...t.r, id: newId('hr'), start: at, dur: t.r.start + t.r.dur - at, upper: [], bass: null, noteIds: [], swatch: { id: breath.id, name: breath.name, color: breath.color, intervals: [], kind: 'rest' }, source: { kind: 'surprise' as RegionSource['kind'], sketch: 'window' } });
      return { card, project: q, changed: [t.r.id], cells: [{ start: t.r.start, end: t.r.start + t.r.dur }] };
    }
    case 'familiar': {
      const swap: Record<string, number[][]> = {
        major: [[0, 3, 7, 10], [0, 2, 7], [0, 4, 7, 11, 18], [0, 5, 7, 10]],
        minor: [[0, 4, 7, 14], [0, 3, 7, 11], [0, 5, 10], [0, 4, 7, 10]],
        other: [[0, 4, 7], [0, 3, 7, 10], [0, 2, 7]],
      };
      const m = new Map();
      for (const c of ed) {
        const f = facts(c.intervals);
        const list = swap[f.major ? 'major' : f.minor ? 'minor' : 'other'];
        m.set(c.r.id, { intervals: pick(list) });
      }
      return done(build(p, scope, cells, m, { label: 'surprise' }));
    }
  }
}

/** Draw a card that really does something here (never a card that can't apply). */
export function drawCard(p: Project, seed: number, home: number, exclude: CardId[] = []): SurpriseResult {
  const rng = makeRng(seed);
  const order = [...CARDS].filter((c) => !exclude.includes(c.id)).sort(() => rng.next() - 0.5);
  let last: SurpriseResult | null = null;
  for (const c of order) {
    const r = playCard(p, c.id, seed, home);
    if (r.project) return r;
    last = r;
  }
  return last ?? { card: CARDS[0], changed: [], cells: [], note: '沒有可以試的卡' };
}

