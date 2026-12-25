/** Playing, comparing with the bass that came with the song, and what the bass is made of. */
import { useEffect, useState } from 'preact/hooks';
import { Panel, Segmented, Slider, Switch } from '@core/ui/controls';
import type { Instrument } from '@kit/instrument';
import { siblingInstruments } from '@kit/idb';
import { Act, Dock, useNarrow } from '@kit/ui/parts';
import { soundById, specimenById } from '@sound/library';
import { goOn } from '../app/io';
import { store } from '../app/store';
import type { Part, Who } from '../app/work';
import { DRAWN, useStore } from './bits';

export const PARTS: Array<{ id: Part; name: string }> = [{ id: 'drums', name: '鼓' }, { id: 'harmony', name: '和聲' }, { id: 'melody', name: '旋律' }, { id: 'bass', name: '低音' }];
const has = (p: Part) => { const g = store.g; return p === 'drums' ? g.drums.length > 0 : p === 'harmony' ? g.backing.length > 0 : p === 'melody' ? !!g.melody : true; };

export function Deck() {
  const s = useStore(), wide = !useNarrow(1240), orig = !!s.w.ground.bass, toggle = (d: typeof s.dlg) => s.show(s.dlg === d ? null : d);
  return <>
    <Dock s={s} playing={s.playing} onPlay={() => s.toggle()} loop={s.settings.loop} onLoop={() => s.loop()} getSec={s.getSec} total={(s.g.len / 960) * (60 / s.g.bpm)} end={<span data-panel-toggle class="bw-mix-btn"><Act icon="sliders" small id="mixer" label="聲部與速度" on={s.dlg === 'mixer'} onClick={() => toggle('mixer')}>{undefined}</Act></span>}>
      <Segmented<Who> label="聽哪一條低音" class="bw-who" value={s.hear.who} options={[{ value: 'mine', label: '你的' }, ...(orig ? [{ value: 'orig' as const, label: '原本的' }] : []), { value: 'none', label: '拿掉' }]} onChange={(w) => s.who(w)} />
      <span data-panel-toggle><button type="button" id="sound" class={`btn btn-sm bw-sound${s.dlg === 'sound' ? ' is-on' : ''}`} aria-label={`低音的聲音，現在是${s.w.inst.name}`} title="低音的聲音" onClick={() => toggle('sound')}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">{DRAWN.yarn}</svg><span>{s.w.inst.name}</span></button></span>
      {wide && <div class="bw-parts" role="group" aria-label="聲部">{PARTS.filter((p) => has(p.id)).map((p) => <PartKey key={p.id} id={p.id} name={p.name} />)}</div>}
    </Dock>
    <Mixer /><Sound />
  </>;
}
function PartKey({ id, name }: { id: Part; name: string }) {
  const h = store.hear, solo = h.solo.includes(id), mute = h.mute.includes(id), quiet = mute || (h.solo.length > 0 && !solo);
  return <span class={`bw-part${quiet ? ' is-quiet' : ''}`}><button type="button" data-solo={id} class={solo ? 'is-on' : ''} aria-pressed={solo} title={`只聽${name}`} onClick={() => store.flip('solo', id)}>{name}</button><button type="button" data-mute={id} class={`bw-mute${mute ? ' is-on' : ''}`} aria-pressed={mute} aria-label={mute ? `打開${name}` : `關掉${name}`} title={mute ? `打開${name}` : `關掉${name}`} onClick={() => store.flip('mute', id)}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 6.200h2.200L8.400 3.400v9.200L5.200 9.800H3z" fill="currentColor" />{mute ? <path d="M10.600 6.200l3.400 3.600M14 6.200l-3.400 3.600" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" /> : <path d="M10.600 5.800c1.300 1.400 1.300 3 0 4.400" stroke="currentColor" stroke-width="1.500" fill="none" stroke-linecap="round" />}</svg></button></span>;
}
function Mixer() {
  const s = store, [bpm, set] = useState(s.w.ground.bpm); useEffect(() => set(s.w.ground.bpm), [s.w.ground.bpm]);
  return <Panel open={s.dlg === 'mixer'} title="聲部與速度" onClose={() => s.show(null)}>{PARTS.filter((p) => has(p.id)).map((p) => <div class="bw-mixrow" key={p.id}><PartKey id={p.id} name={p.name} /><Slider label={`${p.name}音量`} showLabel={false} min={0} max={1.500} step={0.050} value={s.hear.levels[p.id]} onInput={(v) => s.level(p.id, v)} /></div>)}
    <Slider label="快慢" min={50} max={180} step={1} value={bpm} valueText={`${bpm}`} onInput={set} onCommit={(v) => s.commit({ ground: { ...s.w.ground, bpm: v }, lean: s.w.lean, gravity: s.w.gravity }, '快慢')} /><Switch label="一直循環" checked={s.settings.loop} onChange={() => s.loop()} /></Panel>;
}
const BASSES = ['snd-finger-bass', 'snd-upright', 'snd-slap-bass', 'snd-muted-bass', 'snd-fretless', 'snd-sub', 'snd-synth-bass', 'snd-acid', 'snd-rubber', 'snd-hollow-wood', 'snd-machine-heart', 'snd-skin', 'snd-pizz', 'snd-solo-string'];
function Sound() {
  const s = store, open = s.dlg === 'sound', [mine, set] = useState<Instrument[]>([]); useEffect(() => { if (open) void siblingInstruments().then(set, () => set([])); }, [open]);
  const use = (i: Instrument) => { s.inst(i); if (!s.playing) { const n = s.w.line[0]; if (n) s.tap({ ...n, d: 960 }, i); } }, item = (i: Instrument) => <button type="button" key={i.id} data-sound={i.id} class={`k-chip${i.id === s.w.inst.id ? ' is-on' : ''}`} aria-pressed={i.id === s.w.inst.id} onClick={() => use(i)}>{i.name}</button>, made = specimenById(s.w.inst.id)?.made;
  return <Panel open={open} title="低音的聲音" onClose={() => s.show(null)} class="bw-soundpanel"><div class="k-chips">{BASSES.flatMap((id) => { const i = soundById(id); return i ? [item(i)] : []; })}{!BASSES.includes(s.w.inst.id) && !mine.some((m) => m.id === s.w.inst.id) && item(s.w.inst)}</div>
    {mine.length > 0 && <><h3>你做的</h3><div class="k-chips">{mine.slice(0, 40).map(item)}</div></>}{made && <p class="panel-note">{made}</p>}<div class="bw-line"><Act small onClick={() => void goOn('06')}>到聲音雕塑改它</Act></div></Panel>;
}
