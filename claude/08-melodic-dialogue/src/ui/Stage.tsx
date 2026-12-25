/** The room on screen, the line above it (where the music is from, how to look at it, what the hand does) and the people below it. */
import { useMemo, useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { IconButton, Panel, Segmented, Switch } from '@core/ui/controls';
import { Act, reducedMotion } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import type { Note } from '@kit/types';
import { BAR } from '@kit/theory';
import { exchangeById } from '../library';
import { merge } from '../model/pen';
import type { Phrase, Voice } from '../model/types';
import { store, type ShowMe, type Tool } from '../app/store';
import { barsText, inside, linksIn, whole } from '../app/work';
import { Room, type Link } from './Room';
import { inksOf } from './bits';
import { seatOf } from './room/layout';
import { looksFor } from './room/looks';
import { personOf } from './room/people';

/** Sentences are read once per change of the notes, not on every frame. */
const memo = new WeakMap<Note[], { key: unknown; ps: Phrase[] }>();
export function phrasesFor(v: Voice): Phrase[] { const own = store.w.heard.phrases[v.id], c = memo.get(v.notes); if (c && c.key === own) return c.ps; const ps = store.s.phrases(v.id); memo.set(v.notes, { key: own, ps }); return ps; }

export function Stage() {
  const s = useBase(store), x = s.idea, w = s.world(), base = s.w, take = x?.take, rec = s.rec, ghostNotes = rec ? rec.notes : take && !take.hits ? take.notes : null, ghostOf = rec ? s.focus : x?.who ?? '';
  // while an idea is tried, its place is cleared so only one of the two is seen, exactly as it is heard
  const voices = useMemo(() => (ghostNotes ? w.voices.map((v) => (v.id === ghostOf ? merge(base.voices.find((q) => q.id === v.id) ?? v, { notes: [] }, rec ? rec.range ?? whole(base.ground) : x!.range) : v)) : w.voices), [w.voices, ghostNotes, ghostOf, rec?.range]);
  const names = voices.map((v) => `${v.id}:${v.player}`).join(), look = useMemo(() => { const l = looksFor(voices.map((v) => personOf(v.player))); return Object.fromEntries(voices.map((v, i) => [v.id, l[i]])); }, [names]);
  const ink = useMemo(() => inksOf(voices), [names]), wait = s.batch && !s.batch.blind ? s.batch.items[0].who : '', players = useMemo(() => Object.fromEntries(voices.map((v) => [v.id, { id: personOf(v.player), seat: seatOf(v.role), ...(v.player && ((wait === v.id && !s.playing) || (!v.notes.length && !ghostNotes)) ? { state: 'offer' as const } : ghostNotes && v.id === ghostOf ? { state: 'play' as const } : {}) }])), [names, voices, wait, s.playing, !!ghostNotes, ghostOf]);
  const drawn = useMemo((): Link[] => { const ls = linksIn(base.ties, voices); const f = take?.from; if (f && ghostNotes?.length && f.voice !== x!.who) { const ns = base.voices.find((v) => v.id === f.voice)?.notes.filter((n) => f.notes.includes(n.id)) ?? []; if (ns.length) ls.push({ from: { voice: f.voice, a: Math.min(...ns.map((n) => n.t)), b: Math.max(...ns.map((n) => n.t + n.d)) }, to: { voice: x!.who, a: Math.min(...ghostNotes.map((n) => n.t)), b: Math.max(...ghostNotes.map((n) => n.t + n.d)) }, how: f.how }); } return ls; }, [base.ties, voices, take]);
  const show = s.settings.show, blind = s.batch?.blind && x, phrases = useMemo(() => Object.fromEntries(voices.map((v) => [v.id, phrasesFor(v)])), [voices, base.heard]), cutting = s.tool === 'phrase';
  const ghost = useMemo(() => (ghostNotes ? { voice: ghostOf, notes: ghostNotes } : null), [ghostNotes, ghostOf]), sh = useMemo(() => ({ ...show, phrases: show.phrases || cutting, links: show.links && !blind, turns: !!w.turns?.length }), [show, cutting, !!blind, !!w.turns?.length]);
  return (
    <div class="md-stage" id="room">
      <Room ground={w.ground} voices={voices} focus={s.focus} onFocus={(id) => s.focusOn(id)} look={look} ink={ink} players={players} layout={s.settings.layout} tool={s.tool} show={sh} phrases={phrases} links={drawn} turns={w.turns ?? base.turns} ghost={blind ? null : ghost} range={s.range} selected={s.sel}
        onEdit={(v, next, phase, label) => s.edit(v, next, phase, label)} onSelect={(ids) => s.pick(ids)} onRange={(r) => s.stretch(r)} onSeek={(t) => (s.playing ? s.band.seek(t) : void s.play(t))} onHear={(v, p, q) => s.tap(v, p, q)}
        onCut={(v, left, _right, at) => { const n = s.voice(v)?.notes.find((q) => Math.abs(q.t - at) < 40); if (n) s.act('改斷句', (z) => z.moveCut(v, left, n.id)); }} onKept={(v) => s.say(`「${s.voice(v)?.name}」的這裡鎖住了`, 'info', s.voice(v)?.lock ? { label: '解鎖', run: () => s.setVoice(v, { lock: false }, '解鎖') } : undefined)}
        snap={s.snap} getPos={s.getPos} getLit={s.getLit} reduced={reducedMotion()} label={`房間，${voices.map((v) => v.name).join('、')}`} />
    </div>
  );
}

const TOOLS: Array<{ value: Tool; label: string; icon: string }> = [{ value: 'write', label: '寫', icon: 'draw' }, { value: 'select', label: '選', icon: 'select' }, { value: 'phrase', label: '句', icon: 'stretch' }, { value: 'erase', label: '擦', icon: 'erase' }];
const SEE: Array<{ id: keyof ShowMe; name: string }> = [{ id: 'chords', name: '和弦' }, { id: 'ground', name: '鼓和低音' }, { id: 'links', name: '誰引用誰' }, { id: 'phrases', name: '句子' }, { id: 'names', name: '音名' }];
export function Head() {
  const s = useBase(store), [eye, setEye] = useState(false), g = s.g, beside = !!s.sand, set = (k: keyof ShowMe) => s.setting({ show: { ...s.settings.show, [k]: !s.settings.show[k] } });
  return (
    <div class="md-head">
      {beside ? <><b class="md-where">{s.w.title}</b><Act small ink id="adopt" onClick={() => s.adopt()}>拿來用</Act><Act small id="home" onClick={() => s.beside('', null)}>回到我的</Act></>
        : <button type="button" class="md-source" id="source" onClick={() => s.show('source')}><Icon name="library" size={17} /><span>{g.title || '沒有背景'}</span><small>{g.bpm}</small></button>}
      <div class="md-tools"><Segmented label="手上的工具" value={s.tool} options={TOOLS} onChange={(tool) => s.set({ tool })} /></div>
      <Segmented label="版面" class="md-layout k-not-phone" value={s.settings.layout} options={[{ value: 'stacked', label: '分開', hint: '一人一排' }, { value: 'shared', label: '同一個音高', hint: '放在同一把尺上，看誰高誰低' }]} onChange={(layout) => s.setting({ layout })} />
      <span class="md-eye" data-panel-toggle><IconButton icon="sliders" label="看什麼" size="sm" pressed={eye} active={eye} onClick={() => setEye(!eye)} /><Panel open={eye} title="看什麼" anchor="top" class="md-eyes" onClose={() => setEye(false)}><span class="md-only-phone"><Switch label="放在同一把尺上" checked={s.settings.layout === 'shared'} onChange={(on) => s.setting({ layout: on ? 'shared' : 'stacked' })} /></span>{SEE.map((x) => <Switch key={x.id} label={x.name} checked={s.settings.show[x.id]} onChange={() => set(x.id)} />)}</Panel></span>
      {s.range && <button type="button" class="md-scope" id="scope" aria-label="取消範圍" onClick={() => s.stretch(null)}>{barsText(s.range)}<Icon name="close" size={14} /></button>}
    </div>
  );
}

/** Who is here. The one in front can be asked, muted, locked and changed. */
export function Voices() {
  const s = useBase(store), v = s.voice(), n = s.sel.length, ps = v ? phrasesFor(v) : [], ph = n ? ps.find((p) => p.notes.length === n && p.notes.every((id) => s.sel.includes(id))) : undefined;
  const held = ph && v?.held.some((h) => h.a <= ph.a && h.b >= ph.b), locked = n > 0 && !!v?.notes.filter((x) => s.sel.includes(x.id)).every((x) => x.lock);
  return (
    <div class={`md-voices${n ? ' has-sel' : ''}`} role="group" aria-label="聲部">
      <div class="md-who">{s.w.voices.map((x) => <button type="button" key={x.id} data-voice={x.id} class={`md-voice${x.id === s.focus ? ' is-on' : ''}${x.muted ? ' is-off' : ''}`} aria-pressed={x.id === s.focus} onClick={() => (x.id === s.focus ? s.show('voice', x.id) : s.focusOn(x.id))}>{x.lock && <Icon name="pin" size={13} />}<span>{x.name}</span></button>)}<button type="button" class="md-voice is-add" id="add" aria-label="加人" onClick={() => s.show('add')}><Icon name="plus" size={16} /></button></div>
      {n > 0 && v ? <div class="md-voice-acts is-sel" id="selbar"><b>{n === 1 ? '1 個音' : `${n} 個音`}</b>
      {ph && <><Act small id="hold" on={held} onClick={() => s.setVoice(v.id, { held: held ? v.held.filter((h) => !(h.a <= ph.a && h.b >= ph.b)) : [...v.held, { a: ph.a, b: ph.b }] }, held ? '放開這句' : '留住這句')}>{held ? '放開這句' : '留住這句'}</Act>{ps[ps.indexOf(ph) + 1] && <Act small id="join" onClick={() => s.act('接起來', (z) => z.joinPhrases(v.id, ph.id))}>和下一句接起來</Act>}</>}
      {n === 1 && ps.some((p) => p.notes.indexOf(s.sel[0]) > 0) && <Act small id="split" onClick={() => s.act('從這裡切開', (z) => z.splitPhrase(v.id, s.sel[0]))}>從這裡切開</Act>}
      {n > 1 && <Act small id="motif" onClick={() => { const m = s.s.motif(v.id, s.sel); if (m) { s.act('記成動機', (z) => z.nameMotif(m, `動機 ${s.w.heard.motifs.length + 1}`)); s.say('記成動機了，在「聽見」裡可以改名字', 'info'); } }}>記成動機</Act>}
      <IconButton size="sm" icon="louder" label="大聲一點" onClick={() => s.change((x) => ({ ...x, v: Math.min(1, x.v + 0.1) }), '大聲一點')} /><IconButton size="sm" icon="quieter" label="小聲一點" onClick={() => s.change((x) => ({ ...x, v: Math.max(0.1, x.v - 0.1) }), '小聲一點')} />
      <IconButton size="sm" icon="pin" label={locked ? '解開' : '鎖住這些音'} active={locked} pressed={locked} onClick={() => s.change((x) => { const y = { ...x }; if (locked) delete y.lock; else y.lock = true; return y; }, locked ? '解開' : '鎖住')} /><IconButton size="sm" icon="trash" label="刪掉" onClick={() => s.change(() => null, '刪掉')} /><IconButton size="sm" icon="close" label="不選了" onClick={() => s.pick([])} />
    </div> : v && <div class="md-voice-acts"><button type="button" class="md-sound" id="sound" onClick={() => s.show('voice', v.id)}>{v.inst.name}</button><IconButton size="sm" icon="more" class="md-only-phone" label={`${v.name}的聲音和樂手`} onClick={() => s.show('voice', v.id)} /><IconButton size="sm" icon="solo" label={v.solo ? '大家一起' : `只聽${v.name}`} pressed={v.solo} active={v.solo} onClick={() => s.flip(v.id, 'solo')} /><IconButton size="sm" icon={v.muted ? 'mute' : 'volume'} label={v.muted ? '讓他們出聲' : '先不出聲'} pressed={v.muted} active={v.muted} onClick={() => s.flip(v.id, 'muted')} /><IconButton size="sm" icon="pin" label={v.lock ? '解鎖' : '鎖住整個聲部'} pressed={v.lock} active={v.lock} onClick={() => s.setVoice(v.id, { lock: !v.lock }, v.lock ? '解鎖' : '鎖住')} /></div>}
    </div>
  );
}
export const bars = (len: number) => Math.round(len / BAR);
export { exchangeById, inside };
