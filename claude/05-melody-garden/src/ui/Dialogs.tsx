/** Import, export, the herbarium, and the other gardens. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Dialog, IconButton, Segmented, Switch, TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { REVERB_TAIL } from '@core/audio/render';
import { dropGarden, listGardens } from '../app/db';
import * as io from '../app/io';
import { store, useStore } from '../app/store';
import { childrenOf, lineage, patchRev, rootOf, type Garden, type Rev } from '../music/garden';
import { melodyFrom, returnOf, worldFrom, leadFromTrack } from '../music/exchange';
import { diff, tell } from '../music/locks';
import { BAR, barsIn, nameOf } from '../music/model';
import { grooveOf, nameOfWorld } from '../music/worlds';
import { Act, Chips, Plant } from './bits';
import { kindOfRev } from './Family';
import { Sprig } from './Sprig';
import { ui, type Ask } from './ui';

// ── coming in ──
export function AskDialog() {
  useStore();
  const a = ui.ask;
  if (!a) return null;
  return a.kind === 'melody' ? <AskMelody a={a} key={a.look.project.id} /> : <AskRhythm a={a} />;
}
function AskMelody({ a }: { a: Extract<NonNullable<Ask>, { kind: 'melody' }> }) {
  const p = a.look.project, only = ui.aim === 'backing', bars = barsIn(p.lengthTicks);
  // a first guess you can change: the voice that is surely not backing, else the busiest one
  const free = a.look.choices.filter((c) => c.notes && !a.look.backing.includes(c.id)), guess = only ? null : a.look.melody ?? [...free].sort((x, y) => y.notes - x.notes)[0]?.id ?? null;
  const [mel, setMel] = useState<string | null>(guess), [back, setBack] = useState<string[]>(only && a.look.backing.length ? a.look.backing : a.look.choices.filter((c) => c.notes && c.id !== guess).map((c) => c.id));
  const [from, setFrom] = useState(1), [to, setTo] = useState(bars), at = { a: (from - 1) * BAR, b: Math.min(p.lengthTicks, to * BAR) };
  const close = () => { store.endTry(); ui.aim = null; ui.close(); };
  const hear = () => { if (store.playing) { store.stop(); return; } const w = worldFrom(p, back, p.title, at); store.tryPhrase('ask', mel ? melodyFrom(p, mel, at) : { len: at.b - at.a, notes: [] }, leadFromTrack(p, mel ?? p.tracks[0].id), p.tempoBpm, w); };
  const role = (id: string, r: 'mel' | 'back' | 'off') => { if (r === 'mel') { setMel(id); setBack(back.filter((x) => x !== id)); } else { if (mel === id) setMel(null); setBack(r === 'back' ? [...back.filter((x) => x !== id), id] : back.filter((x) => x !== id)); } };
  const go = () => { store.endTry(); ui.aim = null; ui.ask = null; io.takeIn(p, mel, back, a.from, at, a.back); if (!mel) store.say(`「${p.title}」變成這裡的環境了`); };
  return (
    <Dialog open title={p.title || '匯入'} onClose={close} wide actions={<><Act icon={store.playing ? 'stop' : 'play'} onClick={hear}>{store.playing ? '停止' : '試聽'}</Act><Act onClick={close}>取消</Act><Act ink disabled={!mel && !back.length} onClick={go}>{mel ? '種下' : '當作伴奏'}</Act></>}>
      <p>哪一個聲部是旋律？其他的可以變成它的伴奏。</p>
      <ul class="vg-voices">{a.look.choices.map((c) => <li key={c.id}><Sprig phrase={melodyFrom(p, c.id, { a: 0, b: Math.min(p.lengthTicks, BAR * 4) })} w={150} h={50} pot={false} /><span><b>{c.name}</b><small>{c.notes ? `${c.notes} 音，${nameOf(c.lo)}–${nameOf(c.hi)}` : '沒有音'}</small></span>{c.notes > 0 && <Segmented label={c.name} value={mel === c.id ? 'mel' : back.includes(c.id) ? 'back' : 'off'} onChange={(r) => role(c.id, r)} options={[...(only ? [] : [{ value: 'mel' as const, label: '旋律' }]), { value: 'back', label: '伴奏' }, { value: 'off', label: '不要' }]} />}</li>)}</ul>
      {bars > 1 && <div class="row-2"><span class="row-label">取哪幾小節</span><Step label="從" v={from} min={1} max={to} set={setFrom} /><Step label="到" v={to} min={from} max={bars} set={setTo} /></div>}
      {mel && bars > 8 && to - from + 1 > 8 && <p class="panel-note">種子短一點比較好變。可以先取 1 到 4 小節。</p>}
    </Dialog>
  );
}
export function Step(p: { label: string; v: number; min: number; max: number; set: (n: number) => void }) { return <span class="vg-step"><span>{p.label}</span><button type="button" aria-label={`${p.label}少一`} disabled={p.v <= p.min} onClick={() => p.set(p.v - 1)}><Icon name="minus" size={18} /></button><b>{p.v}</b><button type="button" aria-label={`${p.label}多一`} disabled={p.v >= p.max} onClick={() => p.set(p.v + 1)}><Icon name="plus" size={18} /></button></span>; }
function AskRhythm({ a }: { a: Extract<NonNullable<Ask>, { kind: 'rhythm' }> }) {
  const d = a.doc, used = d.voices.filter((v) => d.hits.some((h) => h.voiceId === v.id)), [voice, setVoice] = useState<string | null>(null);
  const drums = { len: d.lengthTicks, notes: d.hits.slice(0, 200).map((h) => ({ id: h.id, s: h.tick, d: 200, p: 40 + used.findIndex((v) => v.id === h.voiceId) * 5, v: h.velocity })) };
  const go = (how: 'drums' | 'seed') => { ui.ask = null; io.takeRhythm(d, how, voice); store.emit(); };
  return (
    <Dialog open title={a.name || '節奏'} onClose={() => ui.close()} actions={<><Act onClick={() => ui.close()}>取消</Act><Act onClick={() => go('seed')} icon="vine">長成旋律</Act><Act ink onClick={() => go('drums')} icon="drum">當作鼓</Act></>}>
      <Sprig phrase={drums} w={360} h={90} pot={false} />
      <p>{`${d.hits.length} 下，${+(d.lengthTicks / BAR).toFixed(2)} 小節，原速 ${Math.round(d.tempoBpm)}`}</p>
      {used.length > 1 && <><p>長成旋律時，聽哪一個鼓？</p><Chips label="鼓" value={voice ?? 'all'} onChange={(v) => setVoice(v === 'all' ? null : v)} options={[{ id: 'all', name: '全部' }, ...used.map((v) => ({ id: v.id, name: v.name }))]} /></>}
    </Dialog>
  );
}

// ── going out ──
export function ExportDialog() {
  const s = useStore(), [what, setWhat] = useState<'rev' | 'strip'>('rev'), [world, setWorld] = useState(true), [busy, setBusy] = useState(''), [done, setDone] = useState('');
  if (ui.sheet !== 'export') return null;
  const strip = io.stripAsRev(), r: Rev | null = what === 'strip' && strip ? strip : s.rev;
  if (!r) return <Dialog open title="帶走" onClose={() => ui.close()} actions={<Act ink icon="save" onClick={() => io.exportBackup()}>備份</Act>}><p>花園裡還沒有旋律。</p></Dialog>;
  const back = returnOf(s.g, r.id), loss = io.midiInfo(r, world), drums = grooveOf(s.world), hasWorld = s.world.id !== 'open' || !!s.world.mine;
  const wav = async (how: io.Hear) => { setBusy(how); setDone(''); try { const st = await io.exportWav(r, how); setDone(`WAV ${st.seconds.toFixed(1)} 秒，已含尾音`); } catch { setDone('WAV 沒有做出來，再試一次'); } setBusy(''); };
  const Row = (p: { icon: string; name: string; note: string; children: preact.ComponentChildren }) => <li><Icon name={p.icon} size={22} /><span><b>{p.name}</b><small>{p.note}</small></span><div>{p.children}</div></li>;
  return (
    <Dialog open wide title="帶走" onClose={() => ui.close()}>
      <div class="vg-out-head"><Sprig phrase={r.phrase} w={Math.min(330, 90 + barsIn(r.phrase.len) * 60)} h={76} pot={false} /><p><b>{r.name}</b><br />{io.lengthText(r.phrase.len, r.bpm)}</p></div>
      {strip && <Segmented label="帶走什麼" value={what} onChange={setWhat} options={[{ value: 'rev', label: '這一株' }, { value: 'strip', label: '樂句帶整段' }]} />}
      {hasWorld && <Switch label={`連同「${nameOfWorld(s.world)}」的伴奏`} hint="用在下面的 WAV、MIDI、.wild.json 和帶去其他工具" checked={world} onChange={setWorld} />}
      <ul class="vg-out">
        <Row icon="wave" name="WAV" note={`聲音檔，${io.seconds(r.phrase.len, r.bpm).toFixed(1)} 秒，再加最多 ${(REVERB_TAIL + 1).toFixed(0)} 秒尾音。沒有節拍器`}><Act disabled={!!busy} onClick={() => void wav(world && hasWorld ? 'all' : 'solo')}>{busy ? '製作中' : '下載'}</Act></Row>
        <Row icon="edit" name="MIDI" note={loss.length ? loss.join('；') : '音高、長短、力度都留著，鼓和音色不會進去'}><Act onClick={() => io.exportMid(r, world && hasWorld)}>下載</Act></Row>
        <Row icon="save" name=".wild.json" note="01、02、03、04 都讀得懂，可以繼續改"><Act onClick={() => io.exportWmf(r, world && hasWorld)}>下載</Act></Row>
        {drums && <Row icon="drum" name="節奏" note="鼓另外存成 .wild-rhythm.json"><Act onClick={() => io.exportWrf()}>下載</Act></Row>}
        <Row icon="folder" name="整座花園" note={`${s.g.order.length} 株、家族、環境、樂句帶都在裡面`}><Act onClick={() => io.exportBackup()}>備份</Act></Row>
      </ul>
      <div class="vg-send"><span>帶去</span>{back && <Act ink icon="reply" onClick={() => void io.sendTo('04', r, false)}>{`回到 04「${back.sectionTitle}」`}</Act>}<Act onClick={() => void io.sendTo('01', r, world && hasWorld)}>01 畫旋律</Act><Act onClick={() => void io.sendTo('02', r, world && hasWorld)}>02 調和聲</Act><Act onClick={() => void io.sendTo('03', r, world && hasWorld)}>03 配節奏</Act>{!back && <Act onClick={() => void io.sendTo('04', r, false)}>04 拼成歌</Act>}</div>
      {done && <p class="export-result" role="status">{done}</p>}
    </Dialog>
  );
}

// ── 標本館 ──
const USE = ['主旋律', '副歌', '前奏', '回應', '低音', '備用'];
export function Herbarium() {
  const s = useStore(), g = s.g, [q, setQ] = useState(''), [only, setOnly] = useState<'all' | 'fav' | 'seed' | 'hand' | 'grown'>('all'), [tag, setTag] = useState<string | null>(null), [root, setRoot] = useState<string | null>(null), [old, setOld] = useState(false), [cur, setCur] = useState<string | null>(null), [limit, setLimit] = useState(60);
  const open = ui.sheet === 'herb';
  const roots = useMemo(() => (open ? [...new Set(g.order.map((id) => rootOf(g, id)))] : []), [g.order, open]);
  const tags = useMemo(() => [...new Set(g.order.flatMap((id) => g.revs[id].tags))], [g.revs]);
  if (!open) return null;
  const list = g.order.map((id) => g.revs[id]).filter((r) => (only === 'all' || (only === 'fav' ? !!r.fav : only === 'seed' ? r.op.kind === 'seed' || r.op.kind === 'import' : only === 'hand' ? r.op.kind === 'hand' || r.op.kind === 'gym' : !['seed', 'import', 'hand', 'gym'].includes(r.op.kind))) && (!tag || r.tags.includes(tag)) && (!root || lineage(g, r.id).includes(root)) && (!q || `${r.name} ${r.note} ${r.tags.join(' ')} ${r.op.name}`.toLowerCase().includes(q.toLowerCase())));
  if (!old) list.reverse();
  const r = cur ? g.revs[cur] : null, on = (id: string) => s.tryout?.key === `herb:${id}`;
  const close = () => { store.endTry(); ui.close(); };
  const hear = (x: Rev) => { setCur(x.id); if (on(x.id) && s.playing) store.pause(); else store.tryPhrase(`herb:${x.id}`, x.phrase, x.lead, x.bpm, g.worlds[x.world] ?? s.world); };
  return (
    <div class="vg-herb" role="dialog" aria-label="標本館" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
      <div class="vg-herb-bar">
        <span class="vg-find"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5L20 20" /></svg><input class="textfield" value={q} placeholder="找名字、標籤、筆記" aria-label="搜尋" onInput={(e) => { setQ((e.currentTarget as HTMLInputElement).value); setLimit(60); }} /></span>
        <Segmented label="看哪些" value={only} onChange={setOnly} options={[{ value: 'all', label: '全部' }, { value: 'fav', label: '收藏' }, { value: 'seed', label: '種子' }, { value: 'hand', label: '親手' }, { value: 'grown', label: '長出來的' }]} />
        <Act onClick={() => setOld(!old)}>{old ? '舊的在前' : '新的在前'}</Act>
        <IconButton icon="close" label="關閉" onClick={close} />
      </div>
      {(roots.length > 1 || tags.length > 0) && <div class="vg-row vg-herb-filter">{roots.length > 1 && <Chips label="家族" again value={root ?? 'all'} onChange={(x) => setRoot(x === 'all' || x === root ? null : x)} options={[{ id: 'all', name: '所有家族' }, ...roots.map((id) => ({ id, name: `${g.revs[id].name}家` }))]} />}{tags.length > 0 && <Chips label="用途" again value={tag} onChange={(t) => setTag(t === tag ? null : t)} options={tags.map((t) => ({ id: t, name: t }))} />}</div>}
      <div class="vg-herb-body">
        <div class="vg-herb-grid" onScroll={(e) => { const el = e.currentTarget as HTMLElement; if (el.scrollTop + el.clientHeight > el.scrollHeight - 400 && limit < list.length) setLimit(limit + 60); }}>
          {list.slice(0, limit).map((x) => <Plant key={x.id} phrase={x.phrase} kind={kindOfRev(g, x.id)} w={Math.min(214, 60 + barsIn(x.phrase.len) * 62)} h={92} name={x.name} sub={when(x.at)} on={cur === x.id} sounding={on(x.id)} badge={x.fav ? 'heart' : undefined} onPress={() => hear(x)} />)}
          {!list.length && <p class="vg-none">沒有符合的標本</p>}
        </div>
        {r && <aside class="vg-card">
          <TextField label="名字" value={r.name} maxLength={60} onCommit={(name) => store.commit(patchRev(store.g, r.id, { name }))} />
          <p class="vg-said">{`${r.op.name}${r.op.said ? `：${r.op.said}` : ''}`}</p>
          {r.parents[0] && g.revs[r.parents[0]] && <p class="vg-said">{`和「${g.revs[r.parents[0]].name}」比：${tell(g.revs[r.parents[0]].phrase, r.phrase)}`}</p>}
          <div class="row-2">{USE.map((t) => <button type="button" key={t} class={`vg-chip${r.tags.includes(t) ? ' is-on' : ''}`} aria-pressed={r.tags.includes(t)} onClick={() => store.commit(patchRev(store.g, r.id, { tags: r.tags.includes(t) ? r.tags.filter((x) => x !== t) : [...r.tags, t] }))}>{t}</button>)}</div>
          <NoteField r={r} />
          <div class="row-2">
            <Act icon="heart" on={!!r.fav} onClick={() => store.favour(r.id)}>{r.fav ? '已收藏' : '收藏'}</Act>
            <Act icon="stamp" onClick={() => void io.toStamp(r)}>存成印章</Act>
            {s.rev && s.rev.id !== r.id && <Act icon="twin" onClick={() => { const id = r.id; close(); store.set({ compare: id }); void store.audition(0); }}>和現在這株比</Act>}
            <Act icon="download" onClick={() => { store.commit(patchRev(store.g, r.id, { rest: !r.rest })); }}>{r.rest ? '放回族譜' : '從族譜收起'}</Act>
          </div>
          <Act ink icon="vine" onClick={() => { close(); store.home = false; store.commit({ ...store.g, mode: 'garden' }, { history: false }); store.choose(r.id); }}>從這裡再開枝</Act>
          {childrenOf(g, r.id).length > 0 && <p class="vg-said">{`它有 ${childrenOf(g, r.id).length} 個孩子`}</p>}
        </aside>}
      </div>
    </div>
  );
}
function NoteField({ r }: { r: Rev }) { const [v, setV] = useState(r.note); useEffect(() => setV(r.note), [r.id]); return <textarea class="textfield vg-note" rows={2} aria-label="筆記" placeholder="想記下什麼" maxLength={400} value={v} onInput={(e) => setV((e.currentTarget as HTMLTextAreaElement).value)} onBlur={() => { if (v !== r.note) store.commit(patchRev(store.g, r.id, { note: v })); }} />; }
const when = (t: number) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : `${d.getMonth() + 1}/${d.getDate()}`; };

/** Two generations, one after another, with the same voice and world. */
export function CompareBar() {
  const s = useStore(), c = s.compare ? s.g.revs[s.compare] : null, r = s.rev;
  if (!c || !r) return null;
  const d = diff(c.phrase, r.phrase);
  return <div class="vg-compare" role="status"><span>{`正在聽「${c.name}」，和現在這株有 ${d.kept.size} 個音一樣`}</span><Act small onClick={() => { const id = store.g.sel!; store.choose(c.id); store.set({ compare: id }); void store.audition(); }}>對調</Act><Act small ink onClick={() => { store.set({ compare: null }); store.resync(); }}>回來</Act></div>;
}

// ── other gardens ──
export function Gardens() {
  const s = useStore(), [list, setList] = useState<Garden[] | null>(null), [ask, setAsk] = useState<Garden | null>(null), open = ui.sheet === 'gardens';
  useEffect(() => { if (open) void store.saveNow().then(listGardens).then(setList).catch(() => setList([])); }, [open]);
  if (!open) return null;
  if (ask) return <Dialog open title={`刪掉「${ask.title}」？`} onClose={() => setAsk(null)} actions={<><Act onClick={() => setAsk(null)}>留著</Act><button type="button" class="btn btn-danger" onClick={() => { void dropGarden(ask.id).then(() => { setList((list ?? []).filter((x) => x.id !== ask.id)); setAsk(null); }); }}>刪掉</button></>}><p>{`裡面有 ${ask.order.length} 株，刪掉後拿不回來。可以先打開它做備份。`}</p></Dialog>;
  return (
    <Dialog open title="我的花園" onClose={() => ui.close()} actions={<><Act icon="upload" onClick={() => { ui.close(); ui.pickFile(); }}>匯入或還原</Act><Act ink icon="plus" onClick={() => { ui.close(); store.fresh(); }}>新的花園</Act></>}>
      <TextField label="花園的名字" value={s.g.title} maxLength={60} onCommit={(title) => store.commit({ ...store.g, title })} />
      <ul class="vg-gardens">{(list ?? []).map((g) => <li key={g.id} class={g.id === s.g.id ? 'is-on' : ''}><button type="button" onClick={() => { ui.close(); if (g.id !== store.g.id) store.open(g); }}>{g.order.length ? <Sprig phrase={g.revs[g.sel ?? g.order[0]].phrase} w={110} h={64} kind={kindOfRev(g, g.sel ?? g.order[0])} /> : <span class="vg-nopot" />}<span><b>{g.title}</b><small>{`${g.order.length} 株，${when(g.updated)}`}</small></span></button>{g.id !== s.g.id && <IconButton icon="trash" size="sm" label={`刪掉「${g.title}」`} onClick={() => setAsk(g)} />}</li>)}{list && !list.length && <li class="vg-none">還沒有存下來的花園</li>}</ul>
    </Dialog>
  );
}
