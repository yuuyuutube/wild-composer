/** Free mode: one question at a time under the room. */
import { useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { IconButton, Segmented, Switch, TextField } from '@core/ui/controls';
import { Act, Chips, Keys } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { BAR, BEAT, chordAt, noteName, tones } from '@kit/theory';
import { check, GARDEN } from '../model/garden';
import { MAGNETS } from '../model/magnet';
import { KINDS as MEM, QUOTES, type QuoteHow } from '../model/memory';
import { ORDERS } from '../model/orders';
import { RELATIONS } from '../model/relate';
import { REPLIES } from '../model/reply';
import { energy, SPACE_WAYS } from '../model/space';
import { TURN_PRESETS } from '../model/turns';
import type { Magnet, Memory, StyleRule, Turn } from '../model/types';
import { store, TABS, type Tab } from '../app/store';
import { barsText, inside } from '../app/work';
import { Glyph, Ideas, Row, Tabs } from './bits';
import { phrasesFor } from './Stage';

const AUTO = 'auto' as const;
export function ReplyTab({ plain }: { plain?: boolean }) {
  const s = useBase(store), h = s.heard, w = s.who, ps = h ? phrasesFor(h) : [], b = s.batch, t = b ? null : s.target(), hear = !!b && (b.key === 'reply' || b.key === 'first');
  return <>
    {!hear && <div class="md-go">
      <Act ink id="ask" icon={s.first ? 'play' : 'reply'} onClick={() => s.respond()}>{w ? (s.first ? `請${s.person(w.player)}先說` : `請${s.person(w.player)}回答`) : '請一位樂手進來'}</Act>
      <Act id="say" icon="piano" onClick={() => s.speak()}>換你說一句</Act>
      <Segmented label="誰先說" value={s.first ? 'they' : 'you'} options={[{ value: 'you', label: '你先說' }, { value: 'they', label: '他們先說' }]} onChange={(v) => s.set({ first: v === 'they' })} />
    </div>}
    {!s.first && <Row name="怎麼回"><Chips row label="回答方式" value={s.how ?? AUTO} again onChange={(v) => { s.how = v === AUTO ? null : v; s.respond(); }} options={[{ id: AUTO, name: '讓他們決定' }, ...REPLIES.map((r) => ({ id: r.id, name: r.name, hint: r.what }))]} /></Row>}
    {hear && <Ideas />}{!s.first && !plain && <div class="md-cols">
      <Row name="多久開口"><Chips row label="多久開口" value={s.wait ?? AUTO} onChange={(v) => { s.wait = v === AUTO ? null : v as number; s.respond(); }} options={[{ id: AUTO, name: '看他們' }, { id: -0.5, name: '搶半拍' }, { id: 0, name: '馬上' }, { id: 1, name: '一拍' }, { id: 2, name: '兩拍' }, { id: 4, name: '一小節' }]} /></Row>
      <Row name="說多長"><Chips row label="說多長" value={s.length ?? AUTO} onChange={(v) => { s.length = v === AUTO ? null : v as number; s.respond(); }} options={[{ id: AUTO, name: '看他們' }, { id: 2, name: '兩拍' }, { id: 4, name: '一小節' }, { id: 8, name: '兩小節' }]} /></Row>
      {!hear && ps.length > 1 && <Row name="回哪一句"><div class="md-lines" role="group" aria-label="回哪一句">{ps.slice(0, 12).map((p) => <button type="button" key={p.id} class={`md-line${t?.id === p.id ? ' is-on' : ''}`} aria-pressed={t?.id === p.id} aria-label={`${barsText(p)}的句子`} onClick={() => s.set({ line: p.id })}><Glyph notes={h!.notes} range={{ a: p.a, b: p.b }} h={26} w={70} /></button>)}</div></Row>}
    </div>}
  </>;
}
export function RelateTab() {
  const s = useBase(store), [side, set] = useState<'rel' | 'mag'>('rel'), b = s.batch, id = b?.key.startsWith('rel-') ? b.key.slice(4) : null, magnet = (k: keyof Magnet, v: string | number) => { s.magnet = { ...s.magnet, [k]: v }; if (b?.key === 'magnet') s.attract(); else s.emit(); };
  return <>
    <Segmented label="用什麼說" value={side} options={[{ value: 'rel', label: '他們的關係' }, { value: 'mag', label: '一條一條調' }]} onChange={(v) => { s.close(); set(v); }} />
    {side === 'rel' ? <Chips label="關係" value={id} again onChange={(x) => s.relate(x as never)} options={RELATIONS.map((r) => ({ id: r.id, name: r.name, hint: r.what }))} /> : <>
      <div class="md-magnets">{MAGNETS.map((m) => <Row key={m.id} name={m.name}><Chips row label={m.name} value={s.magnet[m.id]} onChange={(v) => magnet(m.id, v)} options={m.options.map((o) => ({ id: o.id as string, name: o.name, hint: o.what }))} />{m.id === 'density' && s.magnet.density === 'custom' && <span class="md-step"><IconButton size="sm" icon="minus" label="少一個音" disabled={s.magnet.perBar <= 1} onClick={() => magnet('perBar', s.magnet.perBar - 1)} /><b>{s.magnet.perBar}</b><IconButton size="sm" icon="plus" label="多一個音" disabled={s.magnet.perBar >= 12} onClick={() => magnet('perBar', s.magnet.perBar + 1)} /></span>}</Row>)}</div>
      {!b && <div class="md-go"><Act ink id="attract" icon="magnet" onClick={() => s.attract()}>寫一段</Act><Switch label="自己動手時也吸住" checked={s.settings.pull} onChange={(pull) => s.setting({ pull })} />{s.settings.pull && s.whisper && <span class="md-whisper">{s.whisper}</span>}</div>}
    </>}
    {b && <Ideas />}
  </>;
}
const KIND = { counterpoint: '兩條獨立的線', harmony: '平行和聲', counterline: '副旋律', filling: '填補' } as const, RULES: Array<{ value: StyleRule; label: string; hint: string }> = [{ value: 'open', label: '自由', hint: '只描述，不挑' }, { value: 'pop', label: '流行', hint: '留意拖太久的摩擦' }, { value: 'jazz', label: '爵士', hint: '張力可以，注意距離' }, { value: 'species', label: '嚴格', hint: '避開平行五八度，重拍要協和' }];
export function GardenTab() {
  const s = useBase(store), b = s.batch, id = b?.key.startsWith('gar-') ? b.key.slice(4) : null, def = GARDEN.find((g) => g.id === id);
  return <>
    <Row name="風格"><Segmented label="風格" value={s.settings.rule} options={RULES} onChange={(rule) => s.setting({ rule })} />{def && <span class="md-kind">{KIND[def.kind]}。{def.note}</span>}</Row>
    <Chips label="寫法" value={id} again onChange={(x) => s.grow(x as never)} options={GARDEN.map((g) => ({ id: g.id, name: g.name, hint: `${g.what}（${KIND[g.kind]}）` }))} />
    {b && <Ideas />}<Checked />
  </>;
}
/** How two lines move against each other. Observations, not mistakes. */
export function Checked() {
  const s = useBase(store), w = s.world(), b = s.idea?.who ?? s.who?.id, a = b ? (s.heard?.id === b ? s.heardBy(b) : s.heard?.id) : undefined, A = w.voices.find((v) => v.id === a)?.notes, B = w.voices.find((v) => v.id === b)?.notes, c = useMemo(() => (A?.length && B?.length ? check(A, B, s.settings.rule, w.ground) : null), [A, B, s.settings.rule, w.ground]); if (!c || s.batch?.blind) return null;
  const moves: Array<[string, number]> = [['反向', c.contrary], ['斜向', c.oblique], ['同向', c.similar], ['平行', c.parallel]];
  const tips = c.tips.length ? c.tips.slice(0, s.batch ? 1 : 3) : [{ text: `起音有 ${c.complement}% 錯開，平均隔 ${c.distance} 個半音` }];
  return <div class="md-check" id="check"><div class="md-moves" role="img" aria-label={moves.map(([n, v]) => `${n} ${v}%`).join('，')}>{moves.map(([n, v]) => <span key={n} class={v ? '' : 'is-zero'}>{n}<i><i style={{ width: `${v}%` }} /></i><b>{v}</b></span>)}</div><ul>{tips.map((t, i) => <li key={i}>{'at' in t && t.at !== undefined ? <button type="button" onClick={() => void s.play(Math.max(0, t.at! - BEAT))}><Icon name="play" size={13} />第 {Math.floor(t.at / BAR) + 1} 小節</button> : null}{t.text}</li>)}{!s.batch && <li class="is-soft">{c.sure}</li>}</ul></div>;
}
export function OrderTab() {
  const s = useBase(store), [side, set] = useState<'say' | 'room'>('say'), b = s.batch, f = s.idea ? s.voice(s.idea.who) : s.voice()?.player || side === 'room' ? s.voice() : s.who, on = b?.key.startsWith('ord-') ? b.key.slice(4) : b?.key.startsWith('room-') ? b.key.slice(5) : null;
  return <>
    <Row><Segmented label="怎麼帶" value={side} options={[{ value: 'say', label: '說一句' }, { value: 'room', label: '留白' }]} onChange={(v) => { s.close(); set(v); }} />{f && <span class="md-to">對{f.name}說{s.range ? `，${barsText(s.range)}` : ''}</span>}</Row>
    {side === 'say' ? <Chips label="指揮" value={on} again onChange={(x) => s.order(x as never)} options={ORDERS.map((o) => ({ id: o.id, name: o.say, hint: o.does }))} /> : <><Chips label="留白" value={on} again onChange={(x) => s.makeRoom(x as never)} options={SPACE_WAYS.map((o) => ({ id: o.id, name: o.name, hint: o.what }))} /><Breath /></>}
    {b && <Ideas />}
  </>;
}
/** How full each bar is and who speaks in it; before and after when an idea is being tried. */
export function Breath() {
  const s = useBase(store), w = s.world(), now = useMemo(() => energy(w.ground, w.voices), [w.voices, w.ground]), was = useMemo(() => energy(s.g, s.w.voices), [s.w.voices, s.g]), rep = useMemo(() => s.s.space(), [s.w.voices]), tip = rep.tips[0];
  return <div class="md-breath" id="breath"><div class="md-energy" role="img" aria-label={`每小節的能量：${now.map((x) => Math.round(x * 100)).join('、')}`}>{now.map((x, i) => <span key={i}><i class="is-was" style={{ height: `${was[i] * 100}%` }} /><i style={{ height: `${x * 100}%` }} /></span>)}</div>
    <div class="md-lanes" aria-hidden="true">{w.voices.map((v) => <div key={v.id} class={v.id === s.focus ? 'is-on' : ''}>{v.notes.map((n) => <i key={n.id} style={{ left: `${(n.t / w.ground.len) * 100}%`, width: `${Math.max(0.3, (n.d / w.ground.len) * 100)}%` }} />)}</div>)}</div>
    {tip && !s.batch && <p>{tip.why}<Act small onClick={() => { s.focusOn(tip.voice); s.makeRoom(tip.way); }}>{SPACE_WAYS.find((x) => x.id === tip.way)?.name}</Act></p>}</div>;
}
/** Who leads when. Drag the edges, tap a part to give it to somebody else. */
export function TurnsTab() {
  const s = useBase(store), len = s.g.len, [mine, setMine] = useState<Turn[] | null>(null), turns = mine ?? s.idea?.world?.turns ?? s.w.turns, [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null), talk = s.w.voices.filter((v) => v.role !== 'bass' && v.role !== 'harmony' && v.role !== 'pad'), pair: [string, string] | null = s.heard && s.who ? [s.heard.id, s.who.id] : null, t = turns[Math.min(at, turns.length - 1)], tried = s.batch?.key === 'turns';
  if (talk.length < 2 || !pair) return <div class="md-go"><Act ink icon="plus" onClick={() => s.show('add')}>請一位樂手進來</Act><span class="md-to">要兩個人才能輪流</span></div>;
  const put = (ts: Turn[]) => { setMine(ts); if (tried) s.tryTurns(ts, '自己排的', '照你排的順序說話'); }, name = (l: string) => (l === 'both' || l === 'all' ? '一起' : s.voice(l)?.name ?? '');
  const H = BAR / 2, edge = (i: number, x: number) => { const r = box.current!.getBoundingClientRect(), b = Math.round((((x - r.left) / r.width) * len) / H) * H, lo = turns[i].a + H, hi = turns[i + 1].b - H; if (b < lo || b > hi || b === turns[i].b) return; setMine(turns.map((q, k) => (k === i ? { ...q, b } : k === i + 1 ? { ...q, a: b } : q))); };
  const lead = (l: string) => put(turns.map((q, k) => (k === Math.min(at, turns.length - 1) ? { ...q, lead: l, quiet: l === 'both' ? [] : talk.filter((v) => v.id !== l && (v.id === pair[0] || v.id === pair[1])).map((v) => v.id) } : q))), hush = (id: string) => put(turns.map((q, k) => (k === Math.min(at, turns.length - 1) ? { ...q, quiet: q.quiet.includes(id) ? q.quiet.filter((x) => x !== id) : [...q.quiet, id] } : q)));
  return <>
    <Chips label="輪流的方式" value={null} again onChange={(id) => { const p = TURN_PRESETS.find((x) => x.id === id)!, ts = s.s.planTurns(id, pair); setMine(ts); setAt(0); s.tryTurns(ts, p.name, p.what); }} options={TURN_PRESETS.map((p) => ({ id: p.id, name: p.name, hint: p.what }))} />
    {turns.length > 0 && <div class="md-turns" ref={box} id="turns">{turns.map((q, i) => <><button type="button" key={i} class={`md-turn${i === at ? ' is-on' : ''}${q.lead === 'both' ? ' is-both' : ''}`} style={{ left: `${(q.a / len) * 100}%`, width: `${((q.b - q.a) / len) * 100}%` }} aria-pressed={i === at} onClick={() => setAt(i)}><span>{name(q.lead)}</span></button>
      {i < turns.length - 1 && <span class="md-edge" role="slider" tabIndex={0} aria-label={`第 ${i + 1} 段到哪裡`} aria-valuemin={1} aria-valuemax={len / BAR} aria-valuenow={q.b / BAR} style={{ left: `${(q.b / len) * 100}%` }} onPointerDown={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); (e.currentTarget as HTMLElement).dataset.drag = '1'; }} onPointerMove={(e) => { if ((e.currentTarget as HTMLElement).dataset.drag) edge(i, e.clientX); }} onPointerUp={(e) => { delete (e.currentTarget as HTMLElement).dataset.drag; if (tried && mine) s.tryTurns(mine, '自己排的', '照你排的順序說話'); }} onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? H : e.key === 'ArrowLeft' ? -H : 0, b = q.b + d; if (d && b >= q.a + H && b <= turns[i + 1].b - H) { e.preventDefault(); put(turns.map((z, k) => (k === i ? { ...z, b } : k === i + 1 ? { ...z, a: b } : z))); } }} />}</>)}</div>}
    {t && !tried && <div class="md-cols"><Row name="這段誰帶頭"><Chips row label="誰帶頭" value={t.lead === 'all' ? 'both' : t.lead} onChange={(l) => lead(l)} options={[...talk.map((v) => ({ id: v.id, name: v.name })), { id: 'both', name: '一起' }]} /></Row><Row name="誰先安靜"><div class="k-chips is-row">{talk.filter((v) => v.id !== t.lead).map((v) => <button type="button" key={v.id} class={`k-chip${t.quiet.includes(v.id) ? ' is-on' : ''}`} aria-pressed={t.quiet.includes(v.id)} onClick={() => hush(v.id)}>{v.name}</button>)}</div></Row><Act ink id="try-turns" icon="play" onClick={() => s.tryTurns(turns, '自己排的', '照你排的順序說話')}>試試這樣輪</Act></div>}
    {tried && <Ideas />}
  </>;
}
export function HearTab() {
  const s = useBase(store), [side, set] = useState<'now' | 'past'>('past'), [kind, setKind] = useState<Memory['kind'] | 'all'>('all'), [open, setOpen] = useState<string | null>(null), b = s.batch, mem = [...s.w.memory].reverse().filter((m) => (kind === 'all' || m.kind === kind) && (m.notes.length || m.hits)), l = useMemo(() => (side === 'now' ? s.s.analyse() : null), [side, s.w.voices, s.w.heard]), v = s.voice(), h = l?.voices.find((x) => x.voice === v?.id);
  const ROLE = { lead: '帶頭', support: '陪伴', bass: '托底', texture: '鋪陳' }, SHAPE = { rises: '一路往上', falls: '一路往下', arch: '上去再下來', valley: '下去再上來', level: '差不多平', waves: '來回起伏' };
  return <>
    <Row><Segmented label="聽什麼" value={side} options={[{ value: 'past', label: '記得的' }, { value: 'now', label: '聽到的' }]} onChange={(x) => { s.close(); set(x); }} />{side === 'past' && s.w.memory.length > 4 && <Chips row label="哪一種" value={kind} onChange={setKind} options={[{ id: 'all', name: '全部' }, ...(Object.keys(MEM) as Memory['kind'][]).filter((k) => s.w.memory.some((m) => m.kind === k)).map((k) => ({ id: k, name: MEM[k] }))]} />}</Row>
    {b ? <Ideas /> : side === 'past' ? (mem.length ? <ul class="md-mem" id="memory">{mem.slice(0, 40).map((m) => <li key={m.id} class={open === m.id ? 'is-on' : ''}><button type="button" class="md-mem-main" aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}><Glyph notes={m.notes} h={30} w={84} /><span><b>{m.name}</b><small>{m.by ? s.person(m.by) : '你'}，{barsText(m.range)}，{MEM[m.kind]}</small></span></button>{open === m.id && m.notes.length > 0 && <div class="md-quote"><Chips row label="怎麼用" value={null} again onChange={(q) => s.quote(m.id, q as QuoteHow)} options={QUOTES.map((q) => ({ id: q.id, name: q.name, hint: q.what }))} /></div>}</li>)}</ul> : <p class="k-empty">還沒有人說過話。</p>)
      : l && <div class="md-heard" id="heard">{v && !v.notes.length && <p class="k-empty">{v.name}還沒說話。</p>}{h && v && v.notes.length > 0 && <div><p>{v.name}聽起來在{ROLE[h.role]}，{SHAPE[h.contour]}，{noteName(h.range[0])} 到 {noteName(h.range[1])}</p><ul>{h.phrases.map((p, i) => <li key={p.id}><button type="button" class="md-line" aria-label={`選第 ${i + 1} 句`} onClick={() => { s.pick(p.notes); void s.play(p.a); }}><Glyph notes={v.notes} range={p} h={26} w={76} /></button><span>{p.why}<small>{p.byYou ? '你改的' : p.sure >= 0.75 ? '很有把握' : p.sure >= 0.5 ? '大概是' : '不太確定'}</small></span>{i < h.phrases.length - 1 && <Act small onClick={() => s.act('接起來', (z) => z.joinPhrases(v.id, p.id))}>和下一句接起來</Act>}</li>)}</ul></div>}
        <div>{l.motifs.length ? <ul>{l.motifs.slice(0, 6).map((m) => <li key={m.id}><button type="button" class="md-line" aria-label={`選「${m.name}」`} onClick={() => { s.focusOn(m.voice); s.pick(m.notes); }}><Glyph notes={s.voice(m.voice)?.notes.filter((n) => m.notes.includes(n.id)) ?? []} h={26} w={60} /></button><TextField class="title-field" label="動機的名字" value={m.name} maxLength={20} onCommit={(n) => s.act('取名字', (z) => z.nameMotif(m, n))} /><small>出現 {m.seen.length} 次{m.sure < 0.6 ? '，不太確定' : ''}</small></li>)}</ul> : <p class="k-empty">還沒有聽到重複的說法。</p>}{l.notes.slice(0, 2).map((x) => <p key={x} class="md-to">{x}</p>)}</div></div>}
  </>;
}
const PANES: Record<Tab, () => ReturnType<typeof ReplyTab>> = { reply: () => <ReplyTab />, relate: () => <RelateTab />, garden: () => <GardenTab />, order: () => <OrderTab />, turns: () => <TurnsTab />, hear: () => <HearTab /> };
export function Studio() { const s = useBase(store); return <section class="md-deck"><Tabs label="和他們做什麼" value={s.settings.tab} items={TABS} onChange={(t) => s.tab(t)} /><div class="md-pane" role="tabpanel" aria-labelledby={`tab-${s.settings.tab}`}>{s.saying ? <Say /> : PANES[s.settings.tab]()}</div></section>; }

/** Your sentence from the keys: press, and it is written where the music was. */
export function Say() {
  const s = useBase(store), v = s.voice(), r = s.rec, pos = s.range?.a ?? 0, c = s.g.chords.length ? chordAt(s.g.chords, s.playing ? s.band.position() : pos) : null; if (!v) return null;
  return <div class="md-say"><Keys from={s.keysFrom} octaves={matchMedia('(max-width: 860px)').matches ? 1 : 2} onFrom={(n) => s.set({ keysFrom: n })} range={[24, 100]} press={(p, q) => s.press(p, q)} release={(p) => s.release(p)} tones={c ? tones(c) : undefined} names />
    <div class="md-go">{r ? <Act ink id="rec-stop" icon="stop" onClick={() => { s.recEnd(); s.stop(); }}>說完了</Act> : <Act ink id="rec" icon="record" onClick={() => void s.recStart()}>開始錄</Act>}{r ? <span class="md-to">{r.notes.length ? `${r.notes.length} 個音` : '跟著音樂按琴鍵'}</span> : <Act id="draw" icon="draw" onClick={() => { s.stopSaying(); s.set({ tool: 'write' }); s.say('在房間裡畫一條線就是一句'); }}>用畫的</Act>}<Act id="say-close" onClick={() => { s.stopSaying(); s.emit(); }}>收起</Act></div></div>;
}
export { inside };
