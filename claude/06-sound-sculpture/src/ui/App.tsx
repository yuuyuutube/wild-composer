/** SOUND SCULPTURE: a sound on a wheel, and everything you can do to it. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { IconButton } from '@core/ui/controls';
import { Tour, useTour } from '@core/ui/tour';
import { BEAT } from '@kit/theory';
import { busyKey, Dock, Keys, Toasts, TopBar, typing, useNarrow } from '@kit/ui/parts';
import * as carry from '../app/carry';
import { connect, midi } from '../app/midi';
import type { Mode, Sheet, Tab } from '../app/store';
import { useStore } from './bits';
import { Change } from './Change';
import { Dialogs } from './Dialogs';
import { Guide } from './Guide';
import { Lab } from './Lab';
import { Panel, TABS } from './panels';
import { Shelf } from './Shelf';
import { EarMore, EarRow, Ears, useLit, Wheel } from './Stage';
import { steps } from './tour06';

const MODES: Array<{ value: Mode; label: string }> = [{ value: 'studio', label: '雕塑' }, { value: 'guide', label: '帶我做' }, { value: 'lab', label: '實驗室' }];
export function App() {
  const s = useStore(), tour = useTour('06'), narrow = useNarrow(820), m = s.settings.mode;
  useEffect(() => { void s.start().then(() => { carry.receive(); }); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (typing(e.target)) return; const meta = e.metaKey || e.ctrlKey;
      if (meta && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); return; } if (meta && e.code === 'KeyY') { e.preventDefault(); s.redo(); return; }
      if (meta || e.altKey || document.querySelector('.tour-dialog, .scrim')) return;
      if (e.code === 'Space' && !busyKey(e.target)) { e.preventDefault(); s.toggle(); } else if (e.key === 'Escape') { if (s.batch) s.close(); else if (s.cross) s.morphTo(null); else s.panic(); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  // a relay left running by the tour must not follow you into the work
  useEffect(() => { if (!tour.open) s.endRelay(); }, [tour.open]);
  useToastPlace(s.toast?.id, narrow);
  return (
    <div class="app k-app ss-app" data-mode={m} data-narrow={narrow}>
      <TopBar s={s} brand="SOUND SCULPTURE" onBrand={() => { s.setting({ mode: 'studio', verb: null }); }} title={s.secret ? '' : s.heard.name} titleLabel="這個聲音的名字" onTitle={(v) => { if (v.trim() && !s.secret && !s.idea && !s.guest && !s.was) s.rename(v.trim()); }} mode={m} modes={MODES} onMode={(v) => { s.close(); s.guest = null; s.special = null; s.setting({ mode: v }); }} tour={tour} invite="第一次來？聽四個人說同一句話"
        undo={s.hist.canUndo ? () => s.undo() : undefined} redo={s.hist.canRedo ? () => s.redo() : undefined} onFile={(f) => void carry.takeFile(f)} onExport={() => s.show('out')} onWorks={() => s.show('works')}>{!narrow && <IconButton icon="save" id="save" label="收起這個聲音" onClick={() => s.show("save")} />}</TopBar>
      <div class="top-notes" />
      {m === 'studio' ? (narrow ? <Narrow /> : <Wide />) : m === 'guide' ? <Guide /> : <Lab />}
      <Deck narrow={narrow} />
      <Dialogs /><Toasts s={s} /><Tour tour={tour} steps={steps} />
    </div>
  );
}
const Tabs = () => { const s = useStore(); return <div class="tabs" role="tablist" aria-label="怎麼改這個聲音">{TABS.map((t) => <button type="button" role="tab" key={t.id} data-tab={t.id} aria-selected={s.settings.tab === t.id} class={s.settings.tab === t.id ? 'is-on' : ''} onClick={() => s.setting({ tab: t.id })}>{t.name}</button>)}</div>; };
function Wide() { const s = useStore(); return <main class="studio workspace"><aside class="side"><Shelf /></aside><section class="center"><div class="ears"><Ears /><EarMore /></div><Wheel /><p class="feel-line">{s.about}</p><Change /></section><aside class="panel-side tools"><Tabs /><div class="tools-body"><Panel key={s.settings.tab} /></div></aside></main>; }
/** The row itself scrolls, so the reveal looks at its own children. */
function useReveal2(dep: string) { const r = useRef<HTMLDivElement>(null); useEffect(() => { const b = r.current, on = b?.querySelector<HTMLElement>('.is-on'); if (b && on) b.scrollLeft = on.offsetLeft - b.offsetLeft - (b.clientWidth - on.offsetWidth) / 2; }, [dep]); return r; }
/** On a phone the wheel stays put and one sheet at a time lies under it. */
function Narrow() {
  const s = useStore(), cur = s.sheet === 'panel' ? s.settings.tab : s.sheet, row = useReveal2(cur), go = (id: string) => { if (id === 'shelf' || id === 'change') { s.sheet = id as Sheet; if (id === 'change' && !s.settings.verb) s.setting({ verb: 'evolve' }); else s.emit(); } else { s.sheet = 'panel'; s.setting({ tab: id as Tab }); } };
  return <main class="studio is-narrow workspace"><section class="center"><div class="ears"><EarRow /></div><Wheel save /></section><div class="sheet-tabs tabs" ref={row} role="tablist" aria-label="工作台">{[{ id: 'shelf', name: '標本' }, ...TABS, { id: 'change', name: '變化' }].map((t) => <button type="button" role="tab" key={t.id} data-tab={t.id} aria-selected={cur === t.id} class={cur === t.id ? 'is-on' : ''} onClick={() => go(t.id)}>{t.name}</button>)}</div><div class="sheet" key={cur}>{s.sheet === 'shelf' ? <Shelf size={64} /> : s.sheet === 'change' ? <Change /> : <Panel />}</div></main>;
}
/** On a phone a message lies on the foot of the wheel, where there is nothing to press; without a wheel, on the keys, and touches go through it. */
function useToastPlace(on: number | undefined, narrow: boolean) { useLayoutEffect(() => { if (!on || !narrow) return; const app = document.querySelector<HTMLElement>('.ss-app')!, w = app.querySelector('.wheel')?.getBoundingClientRect(), k = app.querySelector('.deck .k-keys-row')?.getBoundingClientRect(), d = app.querySelector('.deck')!.getBoundingClientRect(); app.style.setProperty('--toast', `${Math.round(w && w.top > 60 && w.bottom < d.top + 2 ? w.bottom - 2 : k ? k.bottom - 6 : d.top - 6)}px`); }); }
function Deck({ narrow }: { narrow: boolean }) {
  const s = useStore(), lit = useLit(), p = useMemo(() => s.plan(), [s.settings.ear, s.voice, s.ctx, s.special]), open = s.settings.keys, sec = (t: number) => (t / BEAT) * (60 / p.bpm);
  const keys = <Keys from={s.from} onFrom={(from) => s.set({ from })} range={s.heard.play.range} octaves={narrow ? 1 : 2} press={s.press} release={s.release} lit={lit} />;
  return <div class={`deck${open ? '' : ' is-shut'}`}>{narrow && open && !(s.batch && s.settings.mode === 'guide') && keys}
    <Dock s={s} playing={s.playing} onPlay={() => s.toggle()} loop={s.settings.loop} onLoop={() => s.loop()} getSec={() => sec(s.playing ? s.band.position() : 0)} total={sec(p.len)} end={<><IconButton icon="piano" id="keys" label={open ? '收起琴鍵' : '打開琴鍵'} pressed={open} active={open} onClick={() => s.setting({ keys: !open })} />{midi.can && !narrow && <IconButton icon="arrowIn" id="midi" label={midi.names[0] ? `MIDI：${midi.names[0]}` : '接 MIDI 鍵盤'} pressed={midi.on} active={midi.on} onClick={() => void connect()} />}<IconButton icon="power" id="panic" label="全部停止" onClick={() => s.panic()} /></>}>{!narrow && open && keys}</Dock>
  </div>;
}
