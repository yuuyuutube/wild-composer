/** Several basses for one song, one under the other. Press a row and it takes over in the same place; nothing changes until it is taken. */
import { useMemo, useRef, useState, useEffect } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Range } from '../model/types';
import { Act, useFrame } from '@kit/ui/parts';
import { hash } from '../model/core';
import { store, type Batch } from '../app/store';
import type { Idea } from '../app/work';
import { useStore } from './bits';
import { spanOf, Thread } from './Thread';

const SIGNS = '甲乙丙丁戊己庚辛壬癸子丑寅卯'.split('');
/** The moment in the music, drawn over every row at once. */
export function Now({ box, range }: { box: { current: HTMLElement | null }; range: Range }) {
  const i = useRef<HTMLElement>(null); useFrame(store.playing, () => { const el = box.current, t = el?.querySelector<HTMLElement>('.bw-thread'), p = store.getPos(); if (!el || !t || !i.current) return; const on = p !== null && p >= range.a && p <= range.b; i.current.style.opacity = on ? '1' : '0'; if (!on) return; const a = el.getBoundingClientRect(), b = t.getBoundingClientRect(); i.current.style.transform = `translateX(${b.left - a.left + el.scrollLeft + 3 + ((p - range.a) / (range.b - range.a)) * (b.width - 6)}px)`; });
  useEffect(() => { if (!store.playing && i.current) i.current.style.opacity = '0'; }, [store.playing]); return <i ref={i} class="bw-now" aria-hidden="true" />;
}
interface Row { id: string | null; who?: 'none' | 'orig'; name: string; why: string; line: Idea['notes'] }
export function Strands(p: { batch: Batch | null; range: Range; tune?: boolean; meter?: (line: Idea['notes']) => string; more?: () => void; blind?: boolean; children?: ComponentChildren; takeLabel?: string; onTake?: (x: Idea) => void }) {
  useStore(); const box = useRef<HTMLDivElement>(null), [blind, setBlind] = useState(false), w = store.w, b = p.batch; useEffect(() => setBlind(false), [b?.key]);
  const rows = useMemo<Row[]>(() => { const all: Row[] = [{ id: null, name: '你的', why: '現在織布台上的這一條。', line: w.line }, ...(w.ground.bass ? [{ id: null, who: 'orig' as const, name: '原本的', why: '跟著這首歌來的低音。', line: w.ground.bass.notes }] : []), ...(b?.items ?? []).map((x) => ({ id: x.id, name: x.name, why: x.why, line: x.notes }))]; return blind ? all.sort((x, y) => hash(store.seed, (x.id ?? x.name).length * 7 + (x.id ?? x.name).charCodeAt(2), 5) - hash(store.seed, (y.id ?? y.name).length * 7 + (y.id ?? y.name).charCodeAt(2), 5)) : all.some((x) => !x.who && x.id && !x.line.length) ? all : [...all, { id: null, who: 'none', name: '沒有低音', why: '聽少了它，歌剩下什麼。', line: [] }]; }, [b, w.line, w.ground.bass, blind]);
  const span = useMemo(() => spanOf(rows.map((r) => r.line.filter((n) => n.t >= p.range.a && n.t < p.range.b))), [rows]), on = (r: Row) => (r.who ? store.hear.who === r.who : r.id === null ? store.cur === null && store.hear.who === 'mine' : store.cur === r.id), cur = rows.find(on), idea = cur?.id ? b?.items.find((x) => x.id === cur.id) : undefined;
  const hear = (r: Row) => { if (r.who) { store.who(r.who); return; } if (b && store.batch !== b) store.batch = b; store.listen(r.id); };
  if (!b) return <p class="bw-note bw-wait" role="status">織幾條出來比…</p>;
  return <><div class="bw-strands" ref={box} role="group" aria-label="同一首歌，不同的低音">{rows.map((r, i) => <button type="button" key={`${r.id ?? r.who ?? 'mine'}`} data-row={r.id ?? r.who ?? 'mine'} class={on(r) ? 'is-on' : ''} aria-pressed={on(r)} onClick={() => hear(r)}><b>{blind ? SIGNS[i] : r.name}</b>{blind ? <span class="bw-thread bw-veil" style={{ height: '52px' }} /> : <Thread g={w.ground} line={r.line} range={p.range} on={on(r)} h={52} rich span={span} />}{p.meter && !blind && <em>{r.line.length ? p.meter(r.line) : ''}</em>}</button>)}<Now box={box} range={p.range} /></div>
    <div class="k-verdict bw-verdict"><p>{blind ? '先用聽的。同一個地方來回切，選好再揭曉。' : cur?.why ?? ''}</p>{p.children}<Act small id="blind" icon="ear" onClick={() => setBlind(!blind)}>{blind ? '揭曉' : '盲聽'}</Act>{p.more && <Act small icon="dice" id="more" onClick={() => { setBlind(false); p.more!(); }}>換一批</Act>}{idea && !blind && <Act small id="store" icon="heart" onClick={() => { store.batch = b; store.store(idea); }}>收著</Act>}<Act ink small id="take" disabled={!idea || blind} onClick={() => { if (idea) { store.batch = b; store.take(idea, null); p.onTake?.(idea); } }}>{p.takeLabel ?? '用這條'}</Act></div></>;
}
