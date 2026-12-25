/** The wheel in the middle: the sound you can see, and the ways to listen to it. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconButton, Segmented } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { Act, Chips, reducedMotion, useFrame } from '@kit/ui/parts';
import { EARS, outside, SEATS, seatLane, type Length, type Touch } from '../app/listen';
import { store } from '../app/store';
import { skinOf } from '../library';
import { Art, useDrag, useReveal, useStore } from './bits';
import { moveEnv } from './panels';
import { MorphVessel, Vessel } from './Vessel';

export function Ears() { const s = useStore(), r = useReveal<HTMLDivElement>(s.settings.ear); return <div class="earrow" ref={r}><Chips row label="怎麼聽" value={s.settings.ear} again options={EARS} onChange={(e) => s.ear(e)} /></div>; }
/** What goes with the way of listening; null when there is nothing to choose. */
function extras(s: typeof store, small: boolean) {
  const e = s.settings.ear, one = s.settings.one, g = s.ground, mine = !!(s.ctx.song || s.ctx.work), tune = (name: string) => (small ? null : <Act small icon="wave" id="tune" onClick={() => s.show('source')}>{name}</Act>);
  if (e === 'one') return <><Segmented label="長短" value={one.len} options={[{ value: 'short', label: '短' }, { value: 'mid', label: '中' }, { value: 'long', label: '長' }]} onChange={(len: Length) => { s.setting({ one: { ...one, len } }); s.again(); }} /><Segmented label="力道" value={one.touch} options={[{ value: 'soft', label: '輕' }, { value: 'mid', label: '中' }, { value: 'hard', label: '重' }, { value: 'grow', label: '由輕到重' }]} onChange={(touch: Touch) => { s.setting({ one: { ...one, touch } }); s.again(); }} /></>;
  if (e === 'phrase' && (mine || !small)) return <>{tune(mine ? g?.title ?? '一段旋律' : '換一段旋律')}{mine && <Act small icon="close" label="用這個聲音自己的樂句" onClick={() => { s.ctx = { ...s.ctx, song: null, work: undefined }; s.saveSoon(); s.again(); }} />}</>;
  if (e === 'song' && g) return <>{tune(g.title)}<Chips row label="坐哪個位置" value={s.ctx.place} options={SEATS.filter((x) => seatLane(g, x.id)).map((x) => ({ id: x.id, name: x.name, hint: x.about }))} onChange={(place) => s.context({ place })} /><Act small icon="solo" id="solo" on={s.solo} onClick={() => s.mix({ solo: !s.solo })}>只聽它</Act><Act small icon="sliders" id="band" onClick={() => s.show('band')}>其他人</Act><Act small icon="heart" label="記住這首歌和這個聲音" onClick={() => s.pair()} /></>;
  return null;
}
function EarNote() { const s = useStore(), e = s.settings.ear; return e === 'phrase' || e === 'song' ? <Reach /> : e === 'chords' && s.heard.play.voices === 'mono' ? <p class="say">它一次只能發一個音，和弦會一個一個彈出來。</p> : null; }
export function EarMore() { const s = useStore(), x = extras(s, false); return <>{x && <div class="earmore">{x}</div>}<EarNote /></>; }
/** On a phone everything about listening is one row: what belongs to the chosen way opens right beside it. */
export function EarRow() {
  const s = useStore(), x = extras(s, true), at = EARS.findIndex((e) => e.id === s.settings.ear) + 1, r = useRef<HTMLDivElement>(null), chips = (o: typeof EARS) => (o.length ? <Chips label="怎麼聽" value={s.settings.ear} again options={o} onChange={(e) => s.ear(e)} /> : null);
  useEffect(() => { const b = r.current, on = b?.querySelector<HTMLElement>('.is-on'); if (b && on) b.scrollLeft += on.getBoundingClientRect().left - b.getBoundingClientRect().left - (x ? 10 : (b.clientWidth - on.offsetWidth) / 2); }, [s.settings.ear, !!x]);
  return <><div class="earline" ref={r}>{x ? <>{chips(EARS.slice(0, at))}<div class="earin">{x}</div>{chips(EARS.slice(at))}</> : chips(EARS)}</div><EarNote /></>;
}
/** Notes out of reach are said, not moved. */
function Reach() { const s = useStore(), p = s.placed(), ns = p?.lanes.find((l) => l.id === 'me')?.notes, o = useMemo(() => (ns ? outside(ns, s.heard) : null), [ns, s.heard]); return o?.silent ? <p class="say is-warn">有 {o.silent} 個音超出它的音域，不會響。音符沒有改。</p> : null; }

export function Wheel(p: { plain?: boolean; save?: boolean }) {
  const s = useStore(), i = s.guest && s.cross ? s.now : s.heard, drag = useDrag('一生'), c = s.cross, calm = reducedMotion(), tap = () => { if (s.playing) void s.band.tap(s.voice, s.basePitch, 0.6); else s.sing(); };
  return (
    <div class="wheel" id="wheel">
      {c && c.x !== null ? <MorphVessel a={{ inst: s.now, skin: skinOf(s.now) }} b={{ inst: c.b, skin: skinOf(c.b) }} x={c.x} getNotes={s.notes} getLevel={s.meter} onTap={tap} reduced={calm} playing={s.playing} label="兩個聲音之間" />
        : <Vessel inst={i} skin={skinOf(i)} layerId={s.layerId} getNotes={s.notes} getLevel={s.meter} onTap={tap} reduced={calm} playing={s.playing} handles={!s.batch && !s.guest && !s.was} onEnv={(env, ph) => drag((b) => moveEnv(b, s.layerId, env, !s.layer), ph)} />}
      {!p.plain && <Hands tune={p.save} />}{!p.plain && p.save && <IconButton icon="save" id="save" class="wheel-save" label="收起這個聲音" onClick={() => s.show('save')} />}
    </div>
  );
}
/** Left hand, right hand: two sounds that change places without the music stopping. */
export function Hands(p: { tune?: boolean }) {
  const s = useStore(), o = s.doc.other, e = s.settings.ear;
  return (
    <div class="hands">
      {p.tune && (e === 'phrase' || e === 'song') && <IconButton icon="wave" id="tune" label="換一段旋律" onClick={() => s.show('source')} />}
      {s.edited && !s.batch && !s.cross && <Act small id="was" icon="ear" on={s.was} onClick={() => { s.was = !s.was; s.follow(true); if (!s.playing) s.sing(); s.emit(); }}>原本</Act>}
      {o ? <><button type="button" class="hand" id="swap" aria-label={`換到另一手的${o.name}`} title={`另一手：${o.name}`} onClick={() => s.swap()}><Art inst={o} size={52} /><Icon name="flipv" size={16} /></button><IconButton icon="close" size="sm" label="另一手放下" onClick={() => s.hold(null)} /></> : <Act small icon="hand" id="hold" label="另一手拿著這個" onClick={() => { s.hold(s.now); s.say('另一手拿著這個，現在繼續改，隨時可以對調'); }}>另一手拿著</Act>}
    </div>
  );
}
export function useLit() { const s = store, [lit, set] = useState<Set<number>>(new Set()), [k, setK] = useState(''); useFrame(s.band.awake, () => { const ps = [...new Set(s.band.sounding().filter((x) => x.lane !== 'hand' && (x.lane === 'me') && x.on <= s.band.now && (x.off === null || x.off > s.band.now)).map((x) => Math.round(x.p)))], key = ps.sort().join(); if (key !== k) { setK(key); set(new Set(ps)); } }); return lit; }
