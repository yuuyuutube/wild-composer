/** Everything that opens over the workshop. */
import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { Dialog, IconButton, Slider, Switch, TextField } from '@core/ui/controls';
import { exportWild } from '@core/storage/wmf';
import { SONGS } from '@kit/songs';
import { Act, Chips, OutDialog, SourceDialog, TOOL_NAMES, WorksDialog, type OutItem } from '@kit/ui/parts';
import * as carry from '../app/carry';
import { groundOfSong, homeId, seatLane, SEATS } from '../app/listen';
import { store } from '../app/store';
import { specimenById } from '../library';
import { paramsOf } from '../model/params';
import { Art, SoundCard, useStore } from './bits';
import { Shelf } from './Shelf';

const close = () => store.show(null);
export function Dialogs() {
  const s = useStore(), d = s.dlg;
  return <>
    <WorksDialog open={d === 'works'} list={() => s.works.list()} now={s.id} onOpen={(k) => void carry.openOwn(k)} onRemove={async (r) => { await s.works.remove(r.key); if (r.key === s.id) await s.fresh(); }} onNew={() => { void s.fresh(); close(); }} onClose={close} />
    <Source /><Out /><Save /><Note /><Band /><Arrived />
    <Dialog open={d === 'pick'} title={s.picking?.title ?? ''} onClose={() => { s.picking = null; close(); }} wide><Shelf onPick={(i) => { const p = s.picking; s.picking = null; s.dlg = null; p?.take(i); s.emit(); }} /></Dialog>
  </>;
}
function Source() {
  const s = useStore(), [on, setOn] = useState<string | null>(null), stop = () => { if (on) { s.special = null; s.band.stop(); setOn(null); } };
  const hear = (id: string) => { if (on === id) { stop(); return; } const g = groundOfSong(id); if (!g?.melody) return; setOn(id); s.special = () => ({ ...s.plan0(g) }); void s.band.play(() => s.plan(), 0, null); };
  const done = () => { stop(); close(); };
  return <SourceDialog open={s.dlg === 'source'} title="用哪一段音樂聽" songs={SONGS.map((x) => ({ id: x.id, title: x.title, about: x.style }))} self="06" hearing={on} onHear={hear} onClose={done}
    onSong={(id) => { stop(); s.dlg = null; s.context({ song: id, work: undefined }); if (s.settings.ear !== 'phrase') s.setting({ ear: 'song' }); s.again(); }} onWork={(w) => { stop(); s.dlg = null; s.home = { title: w.title, tool: w.tool, back: { tool: w.tool, key: w.key, title: w.title } }; s.music(w.project, exportWild(w.project)); }} onFile={(f) => { stop(); void carry.takeFile(f); }}>
    {s.ctx.rhythm && <div class="k-ask"><p>鼓用的是「{s.ctx.rhythm.title || '你的節奏'}」</p><Act small onClick={() => s.context({ rhythm: undefined })}>換回原本的鼓</Act></div>}
  </SourceDialog>;
}
function Out() {
  const s = useStore(), open = s.dlg === 'out', lost = useMemo(() => (open ? carry.losses() : []), [open, s.now]);
  const files: OutItem[] = [{ id: 'inst', icon: 'extend', name: '樂器', what: '所有參數，07、08 和這裡都能打開', run: () => carry.takeInst() }, ...carry.WAVS.map((w) => ({ id: `wav-${w.id}`, icon: 'wave', name: w.name, what: w.what, run: () => carry.takeWav(w.ear), ...(w.ear === 'song' && !s.ground ? { disabled: '先在「在歌裡」選一首歌' } : {}) })), { id: 'wild', icon: 'compass', name: '作品', what: '音符加上這個聲音，01 到 05 都讀得懂', run: () => carry.takeWork() }, { id: 'midi', icon: 'piano', name: 'MIDI', what: '只有音符，不會帶著這個聲音', run: () => carry.takeMidi() }, { id: 'all', icon: 'save', name: '整個工作室', what: '聲音、版本、家譜和架子，之後可以繼續做', run: () => carry.takeAll() }, { id: 'card', icon: 'stamp', name: '標本圖', what: 'PNG，器皿和它的名字', run: () => import('./specimen').then((m) => m.takeCard(s.now)) }];
  const go = (['01', '04', '05', '07', '08'] as const).map((t): OutItem => ({ id: `to-${t}`, icon: { '01': 'draw', '04': 'layers', '05': 'vine', '07': 'wave', '08': 'reply' }[t], name: TOOL_NAMES[t], what: s.home?.tool === t ? `帶回「${s.home.title}」` : { '01': '用它繼續畫旋律', '04': '放進一首歌', '05': '讓旋律用它長大', '07': '請它當低音', '08': '讓它和別人對話' }[t], run: () => carry.goOn(t) }));
  return <OutDialog open={open} onClose={close} files={files} tools={go} lost={lost}><div class="outhead"><Art inst={s.now} size={72} /><div><b>{s.now.name}</b><p>{specimenById(s.now.id)?.made ?? '在這裡做出來的，沒有用到任何錄音。'}</p></div></div></OutDialog>;
}
function Save() {
  const s = useStore(), open = s.dlg === 'save', src = s.source, [name, setName] = useState(''), [folder, setFolder] = useState(''), [note, setNote] = useState(''), folders = [...new Set(s.cards.map((c) => c.folder).filter(Boolean))];
  useLayoutEffect(() => { if (open) { setName(specimenById(s.now.id) ? `我的${s.now.name}` : s.now.name); setFolder(src?.folder ?? ''); setNote(src?.note ?? s.now.note ?? ''); } }, [open]);
  const go = async (key?: string) => { if (await s.keep({ name: name.trim() || s.now.name, folder: folder.trim(), note, ...(key ? { key } : {}) })) close(); };
  return <Dialog open={open} title="收起來" onClose={close} actions={<>{src && <Act onClick={() => void go(src.key)}>更新「{src.inst.name}」</Act>}<Act ink id="save-go" onClick={() => void go()}>{src ? '另外收一個' : '收起來'}</Act></>}>
    <div class="saveform"><Art inst={s.now} size={104} /><div><label>名字<input id="save-name" type="text" maxLength={40} value={name} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} /></label><label>放在哪一格<input type="text" maxLength={20} placeholder="不分類" value={folder} onInput={(e) => setFolder((e.currentTarget as HTMLInputElement).value)} /></label>{folders.length > 0 && <Chips row label="已有的格子" value={folder} options={folders.map((f) => ({ id: f, name: f }))} onChange={setFolder} />}<label>筆記<textarea rows={3} maxLength={2000} value={note} onInput={(e) => setNote((e.currentTarget as HTMLTextAreaElement).value)} /></label></div></div>
  </Dialog>;
}
function Note() {
  const s = useStore(), c = s.cards.find((x) => x.key === s.noting), [ask, setAsk] = useState(false), [all, setAll] = useState(false); useEffect(() => { setAsk(false); setAll(false); }, [s.noting, s.dlg]);
  const songs = c ? [...new Set(s.pairs.filter((p) => p.inst.id === c.inst.id).map((p) => p.song))] : [];
  return <Dialog open={s.dlg === 'note' && !!c} title={c?.inst.name ?? ''} onClose={close} wide actions={<Act icon="trash" onClick={() => setAsk(true)}>拿下來</Act>}>{c && <>
    <div class="saveform"><Art inst={c.inst} size={104} /><div><label>名字<TextField label="名字" value={c.inst.name} maxLength={40} onCommit={(name) => void s.card(c.key, { name })} /></label><label>放在哪一格<TextField label="放在哪一格" value={c.folder} maxLength={20} onCommit={(folder) => void s.card(c.key, { folder })} /></label><label>筆記<textarea rows={3} maxLength={2000} value={c.note} onChange={(e) => void s.card(c.key, { note: (e.currentTarget as HTMLTextAreaElement).value })} /></label></div></div>
    <p class="say">{new Date(c.updatedAt).toLocaleDateString('zh-TW')} 收起來{c.inst.lineage?.parents.length ? `，從${c.inst.lineage.parents.map((p) => p.name).join('和')}來的（${c.inst.lineage.how}）` : ''}{songs.length ? `，配過「${songs.join('」「')}」` : ''}</p>
    {c.versions.length > 0 && <><h3 class="k-sub">以前的樣子</h3><div class="soundrow">{c.versions.map((v) => <SoundCard key={v.id} inst={v.inst} name={v.name} size={56} onHear={() => { close(); s.put(v.inst, `回到${v.name}`); }} />)}</div></>}
    <Act small onClick={() => setAll(!all)}>{all ? '收合參數' : '看所有參數'}</Act>{all && <ul class="changes is-all">{paramsOf(c.inst).map((p) => <li key={p.path}><b>{p.name}</b><span>{p.text}</span></li>)}</ul>}
    {ask && <div class="k-ask" role="alertdialog" aria-label="確認拿下"><p>把「{c.inst.name}」從架子拿下來？家譜裡還會留著。</p><Act small onClick={() => setAsk(false)}>留著</Act><button type="button" class="btn btn-sm btn-danger" onClick={() => { close(); void s.drop(c.key); }}>拿下來</button></div>}
  </>}</Dialog>;
}
/** Who else plays: switch them, recast them, and set how loud the sound on the wheel is among them. */
function Band() {
  const s = useStore(), g = s.ground, p = s.placed(); if (!g || !p) return <Dialog open={false} title="" onClose={close}>{null}</Dialog>; const mine = homeId(g, s.ctx.place);
  return <Dialog open={s.dlg === 'band'} title={g.title} onClose={close}>
    <ul class="cast">{p.lanes.map((l) => { const me = l.id === 'me', id = me ? mine : l.id, on = !s.mute.includes(l.id); return <li key={id}><button type="button" class="mate" disabled={me} aria-label={`${l.name}換聲音`} onClick={() => { s.picking = { title: `誰來當${SEATS.find((x) => seatLane(g, x.id)?.id === id)?.name ?? l.name}`, take: (i) => { s.cast(id, i); s.show('band'); } }; s.show('pick'); }}><Art inst={l.inst} size={44} /></button><Switch label={me ? `${SEATS.find((x) => x.id === s.ctx.place)!.name}：${s.now.name}` : l.inst.name} checked={on} onChange={() => s.mix({ mute: on ? [...s.mute, l.id] : s.mute.filter((x) => x !== l.id) })} />{!me && s.doc.cast[id] && <IconButton icon="undo" size="sm" label={`${l.name}換回來`} onClick={() => s.cast(id, null)} />}</li>; })}{g.drums.length > 0 && <li><span class="mate"><i /></span><Switch label="鼓" checked={!s.mute.includes('drums')} onChange={(on) => s.mix({ mute: on ? s.mute.filter((x) => x !== 'drums') : [...s.mute, 'drums'] })} /></li>}</ul>
    <Slider label="它在歌裡多大聲" min={0.2} max={1.6} step={0.02} value={s.ctx.gain} valueText={`${Math.round(s.ctx.gain * 100)}%`} onInput={(gain) => s.context({ gain })} />
    {s.pairs.length > 0 && <><h3 class="k-sub">記住的搭配</h3><div class="soundrow">{s.pairs.map((x) => <SoundCard key={x.id} id={x.id} inst={x.inst} size={52} sub={x.song} onHear={() => { close(); s.openPair(x); }} />)}</div></>}
  </Dialog>;
}
function Arrived() {
  const s = useStore(), a = s.arrived, sounds = useMemo(() => (a?.project ? carry.soundsIn(a.project) : []), [a]);
  return <Dialog open={s.dlg === 'arrived' && !!a} title={a?.title || '帶過來的作品'} onClose={() => { s.arrived = null; close(); }} wide>
    <Act ink icon="play" id="use-tune" onClick={() => carry.playIt()}>用{s.now.name}演奏它</Act><h3 class="k-sub">或者，拿它的聲音來雕</h3><div class="soundrow">{sounds.map((x) => <SoundCard key={x.id} id={`voice-${x.id}`} inst={x.inst} name={x.name} size={72} onHear={() => carry.shapeIt(x.inst)} />)}</div>
  </Dialog>;
}
