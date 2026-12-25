/** Everything that opens over the room: people and sounds, where music comes from, and how it leaves. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Dialog, IconButton, Segmented, Slider, Switch, TextField } from '@core/ui/controls';
import { siblingInstruments } from '@kit/idb';
import type { Instrument } from '@kit/instrument';
import { songGround } from '@kit/songs';
import { Act, Chips, OutDialog, SourceDialog, WorksDialog, type OutItem } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { FAMILIES, SPECIMENS } from '@sound/library';
import { blend, PLAYERS } from '../model/players';
import { bring, desk, goOn, NAMES, openOwn, settle, changeSong, startSong, takeFile, takeLog, takeMidi, takeOwn, takePlayer, takeWav, takeWork, wear, type Part } from '../app/io';
import { store } from '../app/store';
import { guest, opening, planOf, projectOf, songList, sound, type Work, parkedHere } from '../app/work';
import { People } from './bits';

const fams = () => FAMILIES.filter((f) => SPECIMENS.some((s) => s.family === f.id));
export function Sounds({ value, onPick, wide }: { value: string; onPick: (i: Instrument) => void; wide?: boolean }) {
  const [fam, set] = useState<string>(() => SPECIMENS.find((s) => s.id === value)?.family ?? 'piano'), [own, setOwn] = useState<Instrument[]>([]); useEffect(() => { void siblingInstruments().then(setOwn, () => undefined); }, []); void wide;
  const list = fam === 'own' ? own : SPECIMENS.filter((s) => s.family === fam).map((s) => s.inst);
  return <div class="md-sounds"><Chips row label="哪一類聲音" value={fam} onChange={set} options={[...(own.length ? [{ id: 'own', name: '我做的' }] : []), ...fams().map((f) => ({ id: f.id as string, name: f.name }))]} /><div class="k-chips" id="sound-list" role="group" aria-label="聲音">{list.map((i) => <button type="button" key={i.id} data-sound={i.id} class={`k-chip${i.id === value ? ' is-on' : ''}`} aria-pressed={i.id === value} onClick={() => onPick(i)}>{i.name}</button>)}</div></div>;
}
function VoiceDialog() {
  const s = useBase(store), v = s.voice(s.dlgVoice) ?? s.voice(), [tab, set] = useState<'who' | 'sound' | 'mix'>('sound'), [other, setOther] = useState<string | null>(null), [x, setX] = useState(0.5), p = v?.player ? s.s.player(v.player) : null; if (!v) return null;
  const seat = v.role === 'bass' ? 'bass' : v.role === 'harmony' ? 'keys' : 'answer', mix = () => { const q = other && s.s.player(other); if (!p || !q) return; const z = { ...blend(p, q, x), id: `own-${Date.now().toString(36)}`, name: `${p.name.slice(0, 1)}${q.name.slice(0, 1)}`, about: `${p.name}和${q.name}各一部分。` }; s.act(`捏出${z.name}`, (k) => { k.addPlayer(z); k.setVoice(v.id, { player: z.id, name: z.name }); }); setOther(null); s.say(`${z.name}坐下了`); };
  return <Dialog open title={v.name} wide onClose={() => s.show(null)}>
    <Segmented label="改什麼" value={tab} options={[{ value: 'sound', label: '聲音' }, { value: 'who', label: v.player ? '樂手' : '交給樂手' }, { value: 'mix', label: '位置' }]} onChange={set} />
    {tab === 'sound' && <Sounds value={v.inst.id} onPick={(i) => { s.setVoice(v.id, { inst: structuredClone(i) as Instrument }, `換成${i.name}`); if (!s.playing) void s.band.tap(i, 67, 0.6, 0.8, s.g.bpm); }} />}
    {tab === 'who' && <><People value={v.player} seat={seat} onPick={(id) => { const q = s.s.player(id)!; s.act(`換成${q.name}`, (z) => z.setVoice(v.id, { player: id, name: q.name, ...(v.notes.length ? {} : { inst: sound(q.sounds[0]) }) })); setOther(null); }} />{p && <p class="md-say-so">{p.about}</p>}
      <div class="md-go">{v.player && <Act onClick={() => s.setVoice(v.id, { player: null, name: '你' }, '換你來')}>換你來</Act>}{p && <Act icon="download" onClick={() => takePlayer(p)}>帶走樂手檔</Act>}{p && <Act on={!!other} onClick={() => setOther(other ? null : PLAYERS.find((q) => q.id !== p.id)!.id)}>和另一位混在一起</Act>}</div>
      {p && other && <div class="md-mixup"><Chips row label="和誰" value={other} onChange={setOther} options={PLAYERS.filter((q) => q.id !== p.id).map((q) => ({ id: q.id, name: q.name }))} /><Slider label="像誰" showLabel={false} min={0} max={1} step={0.05} value={x} left={p.name} right={s.person(other)} onInput={setX} /><Act ink onClick={mix}>請他們坐下</Act></div>}</>}
    {tab === 'mix' && <><div class="md-go"><Switch label="只聽這個" checked={v.solo} onChange={() => s.flip(v.id, 'solo')} /><Switch label="先不出聲" checked={v.muted} onChange={() => s.flip(v.id, 'muted')} /><Switch label="鎖住" checked={v.lock} onChange={(lock) => s.setVoice(v.id, { lock }, lock ? '鎖住' : '解鎖')} /></div><TextField class="title-field" label="聲部的名字" value={v.name} maxLength={20} onCommit={(name) => s.setVoice(v.id, { name }, '改名')} /><Slider label="大小" min={0} max={1.2} step={0.05} value={v.gain} onInput={(gain) => s.quietly({ ...s.w, voices: s.w.voices.map((q) => (q.id === v.id ? { ...q, gain } : q)) })} /><Slider label="左右" min={-1} max={1} step={0.1} value={v.pan} left="左" right="右" onInput={(pan) => s.quietly({ ...s.w, voices: s.w.voices.map((q) => (q.id === v.id ? { ...q, pan } : q)) })} /><div class="md-go"><Act icon="trash" id="leave" onClick={() => s.leave(v.id)}>請{v.name}離開</Act></div></>}
  </Dialog>;
}
function AddDialog() {
  const s = useBase(store), g = s.g, rest = [...g.backing, ...(g.bass ? [g.bass] : [])], me = s.w.voices.some((v) => v.player === null);
  return <Dialog open title="誰要進來" wide onClose={() => s.show(null)}><People value={null} onPick={(id) => { const n = s.w.voices.length, v = s.addVoice({ ...guest(id), pan: [0, 0.25, -0.25, 0.4, -0.4][n % 5] }); if (v) { s.show(null); s.say(`${v.name}坐下了，正舉著手`, 'info', { label: '請他們回答', run: () => { if (s.settings.mode === 'talk') s.settings.tab = 'reply'; s.respond(); } }); } }} />
    {!me && <div class="md-go"><Act onClick={() => { s.addVoice({ id: 'you', name: '你', role: 'melody', player: null, inst: sound('snd-felt-piano') }); s.show(null); }}>你自己也坐下</Act></div>}
    {(rest.length > 0 || parkedHere(s.w).length > 0) && <><h3 class="k-sub">這首歌裡的人</h3><ul class="k-list">{rest.map((l) => <li key={l.id}><span class="k-list-main"><b>{l.name}</b></span><Act small onClick={() => { s.invite(l.id); s.show(null); }}>加入對話</Act><Act small onClick={() => s.park(l.id)}>先退場</Act></li>)}{parkedHere(s.w).map((l) => <li key={l.id} class="is-out"><span class="k-list-main"><b>{l.name}</b><span>退場中</span></span><Act small onClick={() => s.park(l.id)}>請回來</Act></li>)}</ul></>}</Dialog>;
}
const PARTS: Array<{ value: Part; label: string }> = [{ value: 'mine', label: '主旋律' }, { value: 'talk', label: '對話' }, { value: 'bass', label: '低音' }, { value: 'back', label: '背景' }];
function ArrivedDialog() {
  const s = useBase(store), a = desk.arrived; if (!a) return null; const has = a.project.tracks.filter((t) => a.parts[t.id]), set = (id: string, p: Part) => { for (const k of Object.keys(a.parts)) if (a.parts[k] === p && (p === 'mine' || p === 'bass') && k !== id) a.parts[k] = 'back'; a.parts[id] = p; s.emit(); };
  return <Dialog open title={`「${a.project.title}」裡誰要說話？`} wide onClose={() => { desk.arrived = null; s.show(null); }} actions={<><Act onClick={() => { desk.arrived = null; s.show(null); }}>先不要</Act><Act ink id="seat-them" onClick={() => settle(a)}>進房間</Act></>}><ul class="k-list">{has.map((t) => <li key={t.id} data-track={t.id}><span class="k-list-main"><b>{t.name}</b><span>{a.project.notes.filter((n) => n.trackId === t.id).length} 個音</span></span><Segmented label={`${t.name}的位置`} value={a.parts[t.id]} options={PARTS} onChange={(p) => set(t.id, p)} /></li>)}</ul></Dialog>;
}
export function Dialogs() {
  const s = useBase(store), [keep, setKeep] = useState<boolean | null>(null), spoken = s.w.voices.some((v) => v.notes.length), stay = spoken && (keep ?? s.made), [hear, setHear] = useState<string | null>(null), song = useRef(false), w = s.w, close = () => { hush(); s.show(null); };
  const hush = () => { if (song.current) { s.band.stop(); song.current = false; } setHear(null); }, listen = (id: string) => { if (hear === id) { hush(); return; } s.band.stop(); song.current = true; setHear(id); const g = songGround(id); void s.band.play(() => planOf({ ground: g, voices: [] }), 0, [0, g.len]); };
  const file: OutItem[] = s.dlg !== 'out' ? [] : [
    { id: 'wav', icon: 'wave', name: '聲音檔', what: '整個房間一起，WAV', run: () => takeWav('all') }, { id: 'wav-talk', icon: 'wave', name: '只有對話', what: '沒有歌的背景，WAV', run: () => takeWav('talk'), ...(w.voices.some((v) => v.notes.length) ? {} : { disabled: '還沒有人說話' }) },
    ...w.voices.filter((v) => v.notes.length).map((v): OutItem => ({ id: `wav-${v.id}`, icon: 'solo', name: v.name, what: `只有${v.name}，WAV`, run: () => takeWav(v.id) })),
    { id: 'midi', icon: 'piano', name: 'MIDI', what: '每個聲部一軌；只有音，沒有樂手的個性和記憶', run: takeMidi }, { id: 'wmf', icon: 'layers', name: '作品檔', what: '01 到 07 都讀得懂，.wild.json', run: takeWork }, { id: 'own', icon: 'save', name: '整個對話', what: '樂手、記憶、每一輪都在', run: takeOwn }, { id: 'log', icon: 'library', name: '排練紀錄', what: '誰說了什麼、你留下什麼', run: takeLog }];
  const tool = (to: Parameters<typeof goOn>[0], icon: string, what: string, disabled?: string): OutItem => ({ id: `to-${to}`, icon, name: NAMES[to], what, run: () => goOn(to), ...(disabled ? { disabled } : {}) }), empty = w.voices.some((v) => v.notes.length) ? undefined : '還沒有人說話';
  const tools = s.dlg !== 'out' ? [] : [tool('01', 'draw', '把每個聲部當線條改', empty), tool('02', 'chords', '換掉底下的和弦', empty), tool('04', 'layers', '和別的段落排成一首歌', empty), tool('05', 'vine', '讓其中一句長出更多', empty), tool('06', 'sliders', `改${s.voice()?.name ?? ''}的聲音`), tool('07', 'wave', '替這段對話編低音', empty), tool('03', 'drum', '改這裡的鼓', s.g.drums.length ? undefined : '這裡沒有鼓')];
  return <>
    <SourceDialog open={s.dlg === 'source'} title="在什麼音樂裡說話" songs={songList()} self="08" hearing={hear} onHear={listen} onSong={(id) => { hush(); if (stay) changeSong(id); else startSong(id); setKeep(null); }} onWork={(x) => { hush(); s.dlg = null; bring(x.project, { from: x.tool, key: x.key, back: { tool: x.tool as never, key: x.key, title: x.title } }); s.emit(); }} onFile={(f) => { hush(); void takeFile(f); }} onClose={close}><div class="md-go md-first"><Act icon="reply" id="fresh" onClick={() => { hush(); s.dlg = null; s.open(opening(), { fresh: true }); }}>只有一句話</Act>{spoken && <Switch label="大家說的話跟著過去" checked={stay} onChange={setKeep} />}</div></SourceDialog>
    <WorksDialog open={s.dlg === 'works'} list={async () => { await s.works.flush(); return s.works.list(); }} now={w.id} onOpen={(k) => void openOwn(k)} onRemove={(r) => s.works.remove(r.key)} onNew={() => { s.dlg = null; s.open(opening(), { fresh: true }); s.mode('talk'); }} onClose={close} />
    <OutDialog open={s.dlg === 'out'} onClose={close} files={file} tools={tools} lost={s.dlg === 'out' ? safeLost(w) : []} />
    {s.dlg === 'voice' && <VoiceDialog key={s.dlgVoice} />}{s.dlg === 'add' && <AddDialog />}{s.dlg === 'arrived' && <ArrivedDialog />}
  </>;
}
const safeLost = (w: Work) => { try { return projectOf(w).lost; } catch { return []; } };
export { IconButton, wear };
