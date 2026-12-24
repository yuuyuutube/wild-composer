/** The seed bed under the stage: five things you can do to the melody above. Shoots grow here as drafts; only the one you plant joins the family. */
import { useState } from 'preact/hooks';
import { Segmented } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { store, useStore, type Batch, type Bed as BedId } from '../app/store';
import { SIZES, WAYS } from '../music/evolve';
import { DIRS, FORMS } from '../music/grow';
import { MIXES } from '../music/cross';
import { diff, type Locks } from '../music/locks';
import { BAR, barsIn, BEAT, nameOf, phrase, rangeOf } from '../music/model';
import { slice } from '../music/transform';
import { TOOLS } from '../music/tools';
import { restClip, clipOf, type Clip } from '../music/garden';
import { Act, Chips, Plant } from './bits';

const VERBS: Array<{ id: BedId; name: string; icon: string }> = [
  { id: 'vary', name: '變一變', icon: 'vine' }, { id: 'grow', name: '接下去', icon: 'extend' }, { id: 'cross', name: '雜交', icon: 'twin' }, { id: 'strip', name: '排成曲', icon: 'layers' }, { id: 'tool', name: '工具', icon: 'sliders' },
];
export function Bed() {
  const s = useStore();
  return (
    <section class="vg-bed" aria-label="苗床">
      <nav class="vg-verbs" role="tablist" data-tour="verbs">
        {VERBS.map((v) => <button type="button" role="tab" id={`verb-${v.id}`} aria-selected={s.bed === v.id} class={s.bed === v.id ? 'is-on' : ''} onClick={() => { if (s.bed === v.id) return; const keep = s.batch && ((s.batch.kind === 'vary' && v.id === 'vary') || s.batch.kind === v.id); store.bed = v.id; if (!keep) store.dropBatch(); if (v.id !== 'strip') store.playStrip = false; store.resync(); store.emit(); }}><Icon name={v.icon} size={20} /><span>{v.name}</span></button>)}
      </nav>
      <div class="vg-pane">
        {s.bed === 'vary' && <VaryPane />}
        {s.bed === 'grow' && <GrowPane />}
        {s.bed === 'cross' && <CrossPane />}
        {s.bed === 'tool' && <ToolPane />}
        {s.bed === 'strip' && <StripPane />}
      </div>
    </section>
  );
}

export function LockRow() {
  const s = useStore(), k = s.locks, r = s.rev;
  if (!r) return null;
  const set = (p: Partial<Locks>) => store.setLocks({ ...k, ...p });
  const [lo, hi] = rangeOf(r.phrase.notes);
  const L = ({ on, label, go, title }: { on: boolean; label: string; go: () => void; title?: string }) => <button type="button" class={`vg-lock${on ? ' is-on' : ''}`} aria-pressed={on} title={title} onClick={go}><Tie on={on} />{label}</button>;
  return (
    <div class="vg-locks" role="group" aria-label="保留" data-tour="locks">
      <L on={!!k.pitch} label="音高" go={() => set({ pitch: !k.pitch })} />
      <L on={!!k.time} label="起音" go={() => set({ time: !k.time })} />
      <L on={!!k.hold} label="長短" go={() => set({ hold: !k.hold })} />
      <L on={!!k.touch} label="力度" go={() => set({ touch: !k.touch })} />
      <L on={!!k.tail} label="結尾" go={() => set({ tail: k.tail ? undefined : Math.min(2, r.phrase.notes.length) })} />
      <L on={!!k.range} label={k.range ? `${nameOf(k.range.lo)}–${nameOf(k.range.hi)}` : '音域'} go={() => set({ range: k.range ? null : { lo: Math.floor(lo), hi: Math.ceil(hi) } })} />
      {!!k.keep?.length && <L on label={`綁住 ${k.keep.length} 音`} go={() => set({ keep: undefined })} />}
    </div>
  );
}
const Tie = ({ on }: { on: boolean }) => <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d={on ? 'M4 6V4.4a3 3 0 0 1 6 0V6' : 'M4 6V4.4a3 3 0 0 1 5.8-1.1'} fill="none" stroke="currentColor" stroke-width="1.5" /><path d="M2.6 6h8.8v6.4H2.6z" fill="currentColor" /></svg>;

export function VaryPane({ few }: { few?: boolean }) {
  const s = useStore();
  return (
    <>
      <div class="vg-row" data-tour="ways"><Chips label="往哪裡變" again value={s.batch?.kind === 'vary' ? s.way ?? ('all' as const) : null} onChange={(w) => store.vary(w === 'all' ? null : w)} options={[{ id: 'all' as const, name: '都試試', icon: 'sparkle' }, ...WAYS]} /></div>
      {!few && <div class="vg-row is-second"><Segmented label="變多少" value={s.size} onChange={(v) => { store.set({ size: v }); if (s.batch?.kind === 'vary') store.vary(s.way, v); }} options={SIZES.map((z) => ({ value: z.id, label: z.name, hint: z.hint }))} /><LockRow /></div>}
      <Shoots kind="vary" few={few} again={() => store.vary()} />
    </>
  );
}
export function GrowPane({ few }: { few?: boolean }) {
  const s = useStore(), r = s.rev, [wait, setWait] = useState(0);
  if (!r) return null;
  const mine = Math.max(1, barsIn(r.phrase.len)), opts = [...new Set([1, 2, 4, mine])].sort((a, b) => a - b), z = s.zone?.rev === r.id ? s.zone : null;
  if (z) return <div class="vg-own"><p>{r.phrase.notes.some((n) => n.s >= z.a) ? '前面的句子鎖著，後面隨你改。' : '在空白的小節裡畫下一句。'}</p><Act icon="play" onClick={() => void store.play(Math.max(0, z.a - BAR * 2))}>從前面聽</Act><Act onClick={() => { store.zone = null; store.resync(); store.emit(); }}>前面也想改</Act><Act ink icon="check" onClick={() => { store.zone = null; store.resync(); store.emit(); }}>好了</Act></div>;
  return (
    <>
      <div class="vg-row"><Act icon="pencil" ink id="own-line" onClick={() => store.extend(s.bars)}>我自己接</Act><Chips label="怎麼接" again value={s.batch?.kind === 'grow' ? s.dir ?? ('all' as const) : null} onChange={(d) => store.growOn(d === 'all' ? null : d, s.bars, wait)} options={[{ id: 'all' as const, name: '都試試', icon: 'sparkle' }, ...DIRS]} /></div>
      {!few && <div class="vg-row is-second"><Segmented label="接多長" value={s.bars} onChange={(b) => { store.set({ bars: b }); if (s.batch?.kind === 'grow') store.growOn(s.dir, b, wait); }} options={opts.map((b) => ({ value: b, label: `${b} 小節` }))} /><Segmented label="先停一下" value={wait} onChange={(b) => { setWait(b); if (s.batch?.kind === 'grow') store.growOn(s.dir, s.bars, b); }} options={[{ value: 0, label: '直接接' }, { value: 1, label: '停一拍' }, { value: 2, label: '停兩拍' }]} /></div>}
      <Shoots kind="grow" few={few} again={() => store.growOn(s.dir, s.bars, wait)} />
    </>
  );
}
export function ToolPane() {
  const s = useStore();
  return <><div class="vg-row"><Chips label="工具" again value={s.batch?.kind === 'tool' ? (TOOLS.find((t) => t.name === s.batch!.title)?.id ?? null) : null} onChange={(t) => store.tool(t)} options={TOOLS} /></div><div class="vg-row is-second"><LockRow /></div><Shoots kind="tool" /></>;
}
export function CrossPane() {
  const s = useStore(), g = s.g, r = s.rev, [cut, setCut] = useState<{ a: number; b: number } | null>(null);
  if (!r) return null;
  const others = g.order.filter((x) => x !== r.id && !g.revs[x].rest && g.revs[x].phrase.notes.length).reverse();
  if (!others.length) return <div class="vg-own"><p>雜交要兩株。再種一顆，或先把這株變一變、種下一個姐妹。</p><Act icon="plus" ink onClick={() => { store.home = true; store.emit(); }}>再種一顆</Act><Act icon="vine" onClick={() => { store.bed = 'vary'; store.vary(null); }}>長一個姐妹</Act></div>;
  const mate = s.mate && others.includes(s.mate) ? s.mate : null, m = mate ? g.revs[mate] : null;
  return (
    <>
      <div class="vg-row is-mates" role="group" aria-label="另一株">{others.slice(0, 24).map((id) => <Plant key={id} phrase={g.revs[id].phrase} w={118} h={56} pot={false} name={g.revs[id].name} on={mate === id} onPress={() => { setCut(null); store.crossWith(id); }} />)}</div>
      {m && <div class="vg-row is-second"><Chips label="怎麼雜交" again value={s.batch?.kind === 'cross' ? s.mix : null} onChange={(x) => store.crossWith(m.id, x, cut ?? undefined)} options={MIXES} />
        {s.mix === 'splice' && s.batch?.kind === 'cross' && <><Cutter label="第一株切在" max={r.phrase.len} value={cut?.a ?? Math.round(r.phrase.len / 2 / BEAT) * BEAT} set={(a) => { const c = { a, b: cut?.b ?? Math.round(m.phrase.len / 2 / BEAT) * BEAT }; setCut(c); store.crossWith(m.id, 'splice', c); }} /><Cutter label="第二株從" max={m.phrase.len} value={cut?.b ?? Math.round(m.phrase.len / 2 / BEAT) * BEAT} set={(b) => { const c = { b, a: cut?.a ?? Math.round(r.phrase.len / 2 / BEAT) * BEAT }; setCut(c); store.crossWith(m.id, 'splice', c); }} /></>}
      </div>}
      {m && <Shoots kind="cross" again={() => store.crossWith(m.id, s.mix, cut ?? undefined)} />}
    </>
  );
}
function Cutter(p: { label: string; value: number; max: number; set: (v: number) => void }) {
  const t = p.value / BEAT;
  return <span class="vg-step"><span>{p.label}</span><button type="button" aria-label={`${p.label}早一拍`} disabled={p.value <= BEAT} onClick={() => p.set(p.value - BEAT)}><Icon name="left" size={18} /></button><b>{Math.floor(t / 4) + 1} 小節 {(t % 4) + 1} 拍</b><button type="button" aria-label={`${p.label}晚一拍`} disabled={p.value >= p.max - BEAT} onClick={() => p.set(p.value + BEAT)}><Icon name="right" size={18} /></button></span>;
}

export function Shoots({ kind, again, few }: { kind: Batch['kind']; again?: () => void; few?: boolean }) {
  const s = useStore(), b = s.batch, r = s.rev;
  if (!b || b.kind !== kind || !r || b.from !== r.id) return <EmptyBed kind={kind} />;
  if (!b.shoots.length) return <div class="vg-own is-note"><p>{b.note}</p></div>;
  const cur = b.shoots.find((x) => x.id === b.pick), taken = cur && b.taken[cur.id], grow = b.kind === 'grow', names = shootNames(b);
  return (
    <div class="vg-shoots" data-tour="shoots">
      <div class="vg-shootrow">
        <Plant phrase={r.phrase} w={124} h={78} pot={false} name="原本" on={b.parent} sounding={b.parent} onPress={() => (b.parent && s.playing ? store.pause() : store.hear(null, true))} />
        {b.shoots.map((x) => { const ph = grow ? slice(x.phrase, r.phrase.len, x.phrase.len) : x.phrase, d = grow ? null : diff(r.phrase, x.phrase), on = !b.parent && b.pick === x.id; return <Plant key={x.id} id={`shoot-${x.id}`} phrase={ph} mark={d ? new Set(x.phrase.notes.filter((n) => !d.kept.has(n.id)).map((n) => n.id)) : undefined} shift={grow ? r.phrase.len : 0} w={124} h={78} pot={false} name={names.get(x.id)} on={on} sounding={on} badge={b.taken[x.id] ? 'vine' : undefined} onPress={() => (on && s.playing ? store.pause() : store.hear(x.id))} />; })}
      </div>
      <div class="vg-verdict">
        <p>{b.parent ? '原本的樣子' : cur && <><span>{cur.aim}</span>{cur.said && cur.said !== cur.aim && <span class="vg-said">{cur.said}</span>}</>}</p>
        <div class="vg-verdict-acts">
          {again && <Act onClick={again}>換一批</Act>}
          {!few && cur && !b.parent && (taken ? <Act icon="vine" onClick={() => store.adopt(true)}>去看它</Act> : <><Act icon="plus" onClick={() => { store.adopt(false); store.say('種在旁邊了，可以繼續聽其他的'); }}>先留著</Act><Act ink icon="vine" id="adopt" onClick={() => store.adopt(true)}>種下</Act></>)}
        </div>
      </div>
      {b.note && <p class="vg-said">{b.note}</p>}
    </div>
  );
}
/** Mixed batches are named by direction; six of one direction by what each of them did. */
function shootNames(b: Batch): Map<string, string> {
  const mixed = new Set(b.shoots.map((x) => x.way)).size > 1, seen = new Set<string>(), out = new Map<string, string>();
  for (const x of b.shoots) {
    const dir = b.kind === 'vary' ? WAYS.find((w) => w.id === x.way)?.name : DIRS.find((w) => w.id === x.way)?.name;
    const parts = x.aim.split(/[，：；]/), n = (mixed && dir) || parts.find((q) => !seen.has(q)) || '再一種';
    seen.add(n); out.set(x.id, n);
  }
  return out;
}
/** Nothing has grown yet: six holes in the soil. */
function EmptyBed({ kind }: { kind: Batch['kind'] }) {
  return <button type="button" class="vg-empty" onClick={() => { if (kind === 'vary') store.vary(null); else if (kind === 'grow') store.growOn(null); else if (kind === 'tool') store.tool('move'); }} aria-label="長出幾株看看"><svg viewBox="0 0 620 60" height="60" aria-hidden="true">{[40, 148, 256, 364, 472, 580].map((x, i) => <g transform={`translate(${x} ${40 + (i % 3) * 3})`}><path d="M-20 4C-16 -5 14 -7 21 3 16 9 -14 10 -20 4Z" fill="#7a4e2d" opacity={0.75 - (i % 3) * 0.12} /><path d={`M0 0C${i % 2 ? -2 : 2} -9 ${i % 2 ? 3 : -3} -14 0 -${18 + (i % 3) * 3}`} class="v-stem" stroke-width="2" /><path d={i % 2 ? `M0 -${17 + (i % 3) * 3}c6 -8 14 -7 17 -5 -3 7 -11 9 -17 5z` : `M0 -${17 + (i % 3) * 3}c-6 -8 -14 -7 -17 -5 3 7 11 9 17 5z`} class="v-body" /></g>)}</svg></button>;
}

// ── 排成曲 ──
export function StripPane({ few }: { few?: boolean }) {
  const s = useStore(), st = s.g.strip, [cur, setCur] = useState<string | null>(null), r = s.rev;
  const i = st.clips.findIndex((c) => c.id === cur), c = i >= 0 ? st.clips[i] : null, total = st.clips.reduce((a, x) => a + x.phrase.len, 0);
  const put = (cs: Clip[]) => store.strip(cs);
  const play = (k: number) => { store.playStrip = true; store.batch = null; store.emit(); void store.play(st.clips.slice(0, k).reduce((a, x) => a + x.phrase.len, 0)); };
  const cutTo = (len: number) => { if (!c) return; put(st.clips.map((x) => (x.id === c.id ? { ...x, phrase: len <= x.phrase.len ? slice(x.phrase, 0, len) : phrase(len, x.phrase.notes) } : x))); };
  let off = 0;
  return (
    <>
      {!few && <div class="vg-row">
        <Chips label="範本" again value={s.form && st.clips.length ? s.form : null} onChange={(f) => store.layForm(f)} options={FORMS} />
        <Act icon="plus" disabled={!r?.phrase.notes.length} onClick={() => store.addToStrip()}>放這一株</Act><Act onClick={() => put([...st.clips, restClip(1)])}>留白一小節</Act>
      </div>}
      {st.clips.length > 0 && <div class="vg-band" role="list" aria-label="樂句帶">
        {st.clips.map((x, k) => { const o = off; off += x.phrase.len; return <div role="listitem" key={x.id} style={{ flexGrow: x.phrase.len / BAR }}><Plant phrase={x.phrase} pot={false} w={Math.max(76, Math.min(250, 34 + (x.phrase.len / BAR) * 52))} h={70} name={x.name} sub={`${+(x.phrase.len / BAR).toFixed(2)} 小節`} on={cur === x.id} sounding={s.playStrip} shift={o} onPress={() => { setCur(x.id); play(k); }} /></div>; })}
      </div>}
      {st.clips.length > 0 && <div class="vg-verdict">
        {c && !few ? <div class="vg-clipacts">
          <Act icon="left" label="往前移" disabled={i === 0} onClick={() => put(st.clips.map((x, k) => (k === i - 1 ? st.clips[i] : k === i ? st.clips[i - 1] : x)))} /><Act icon="right" label="往後移" disabled={i === st.clips.length - 1} onClick={() => put(st.clips.map((x, k) => (k === i + 1 ? st.clips[i] : k === i ? st.clips[i + 1] : x)))} />
          <Act icon="copy" label="複製" onClick={() => put([...st.clips.slice(0, i + 1), { ...c, id: `${c.id}-${Date.now().toString(36)}` }, ...st.clips.slice(i + 1)])} /><Act icon="squeeze" label="尾巴剪一拍" disabled={c.phrase.len <= BEAT} onClick={() => cutTo(c.phrase.len - BEAT)} /><Act icon="stretch" label="尾巴留一拍" onClick={() => cutTo(c.phrase.len + BEAT)} />
          {r && c.rev !== r.id && <Act onClick={() => put(st.clips.map((x) => (x.id === c.id ? { ...clipOf(r), id: x.id } : x)))}>換成這一株</Act>}
          <Act icon="trash" label="拿掉" onClick={() => { put(st.clips.filter((x) => x.id !== c.id)); setCur(null); }} />
        </div> : <p>{+(total / BAR).toFixed(2)} 小節</p>}
        <div class="vg-verdict-acts"><Act icon="play" onClick={() => play(0)}>整段聽</Act>{!few && <Act ink icon="vine" id="strip-plant" onClick={() => { store.stripToRev(); store.bed = 'vary'; store.emit(); }}>種成一條</Act>}</div>
      </div>}
      {!st.clips.length && <div class="vg-own"><p>選一種走法，或一株一株放進來。</p></div>}
    </>
  );
}
