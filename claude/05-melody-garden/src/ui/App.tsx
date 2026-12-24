import { useEffect, useRef } from 'preact/hooks';
import { useTour, Tour, TourInvite } from '@core/ui/tour';
import { IconButton, Panel, Segmented, Slider, TextField } from '@core/ui/controls';
import { importFile, receive } from '../app/io';
import { store, useStore, type Listen } from '../app/store';
import { loadGarden } from '../app/db';
import { nameOfWorld } from '../music/worlds';
import { barsIn, BAR } from '../music/model';
import { Bed } from './Bed';
import { Toasts, Act } from './bits';
import { AskDialog, CompareBar, ExportDialog, Gardens, Herbarium } from './Dialogs';
import { Family } from './Family';
import { Guide } from './Guide';
import { GymBed, GymDoor } from './GymUI';
import { Home } from './Home';
import { DockChip, LookPanel, VoicePanel, WorldPanel } from './Panels';
import { Stage } from './Stage';
import { steps } from './tour05';
import { ui } from './ui';

export function App() {
  const s = useStore(), tour = useTour('05'), file = useRef<HTMLInputElement>(null);
  const v = s.view(), g = s.g, home = s.home && g.mode === 'garden';
  ui.pickFile = () => file.current?.click();
  useEffect(() => {
    void (async () => { if (await receive()) return; const id = store.settings.last; if (id) { const x = await loadGarden(id).catch(() => null); if (x && !store.g.order.length) { store.open(x, !x.order.length && x.mode === 'garden'); } } })();
    const bye = () => { if (document.visibilityState === 'hidden') void store.saveNow(); };
    document.addEventListener('visibilitychange', bye);
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => { const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); void importFile(f); } };
    addEventListener('dragover', over); addEventListener('drop', drop);
    return () => { document.removeEventListener('visibilitychange', bye); removeEventListener('dragover', over); removeEventListener('drop', drop); };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) store.redo(); else store.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
      else if (e.key === ' ' && !t.closest('button, [role=slider], [role=switch], [role=radio]')) { e.preventDefault(); store.toggle(); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  useEffect(() => { if (!tour.open) store.giveBack(); }, [tour.open]);
  const mode = (m: 'garden' | 'guide' | 'gym') => { store.stop(); store.tryout = null; store.batch = null; store.zone = null; store.compare = null; store.playStrip = false; if (m === 'guide' && !g.guide) { ui.guide('blank'); return; } store.home = m === 'garden' && !store.g.order.length; store.commit({ ...store.g, mode: m }, { history: false }); };
  return (
    <div class={`app vg-app is-${home ? 'home' : g.mode}`}>
      <header class="topbar">
        <button type="button" class="brand vg-brand" aria-label="回到育苗室" onClick={() => { store.stop(); store.tryout = null; store.batch = null; if (g.mode !== 'garden') store.commit({ ...store.g, mode: 'garden' }, { history: false }); store.set({ home: true }); }}>MELODY GARDEN</button>
        <TextField class="title-field" label="花園的名字" value={g.title} maxLength={60} onCommit={(title) => store.commit({ ...store.g, title })} />
        <Segmented label="模式" value={g.mode} onChange={mode} class="vg-modes" options={[{ value: 'garden', label: '花園' }, { value: 'guide', label: '帶我做' }, { value: 'gym', label: '遊樂場' }]} />
        {g.order.length > 0 && <span class={`save-state is-${s.saved}`}><i class="dot" />{s.saved === 'error' ? '沒有存成功' : s.saved === 'saving' ? '儲存中' : '已儲存'}</span>}
        {s.saved === 'error' && <button type="button" class="link-btn" onClick={() => { ui.open('export'); }}>先備份</button>}
        <TourInvite tour={tour} text="這裡能做什麼" />
        <div class="top-actions">
          <IconButton icon="undo" label="復原" disabled={!s.past.length} onClick={() => store.undo()} />
          <IconButton icon="redo" label="重做" disabled={!s.future.length} onClick={() => store.redo()} />
          <span class="sep" />
          <IconButton icon="upload" label="匯入" class="vg-not-phone" onClick={() => ui.pickFile()} />
          <IconButton icon="download" label="帶走" id="out" onClick={() => { store.endTry(); ui.open('export'); }} />
          <IconButton icon="library" label="標本館" id="herb" disabled={!g.order.length} onClick={() => { store.stop(); ui.open('herb'); }} />
          <IconButton icon="folder" label="我的花園" onClick={() => ui.open('gardens')} />
          <IconButton icon="compass" label="導覽" class={tour.seen ? '' : 'has-dot'} onClick={() => tour.start()} />
        </div>
        <input ref={file} type="file" hidden accept=".json,application/json" onChange={(e) => { const el = e.currentTarget as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) void importFile(f); }} />
      </header>
      {home ? <Home /> : (
        <div class="workspace vg-work">
          {g.mode === 'garden' && <aside class="vg-side"><Family /></aside>}
          <div class="vg-main">
            {g.mode === 'garden' && <><StageHead /><CompareBar />{v && <Stage view={v} />}<Bed /></>}
            {g.mode === 'guide' && <Guide />}
            {g.mode === 'gym' && (s.gym ? <><GymBed head />{v && <Stage view={v} />}<GymBed /></> : <GymDoor />)}
          </div>
        </div>
      )}
      <Dock />
      <WorldPanel /><VoicePanel /><LookPanel />
      <Panel open={ui.sheet === 'family'} onClose={() => ui.close()} title="族譜" class="vg-family-sheet"><Family /></Panel>
      <Herbarium /><AskDialog /><ExportDialog /><Gardens />
      <Toasts />
      <Tour tour={tour} steps={steps} finish="去種一顆" />
    </div>
  );
}
/** Name, keep, and what is on the stage. */
export function StageHead() {
  const s = useStore(), r = s.rev;
  if (!r) return null;
  const from = r.parents.map((p) => s.g.revs[p]?.name).filter(Boolean).join(' × ');
  return (
    <div class="vg-head-row">
      <TextField class="vg-name" label="這一株的名字" value={r.name} maxLength={60} onCommit={(name) => store.commit({ ...store.g, revs: { ...store.g.revs, [r.id]: { ...r, name } } })} />
      <IconButton icon="heart" size="sm" label={r.fav ? '取消收藏' : '收藏'} active={!!r.fav} pressed={!!r.fav} onClick={() => store.favour()} />
      <span class="vg-from">{from ? `來自${from}` : ''}</span>
      <span class="vg-len">{+(r.phrase.len / BAR).toFixed(2)} 小節</span>
    </div>
  );
}
function Dock() {
  const s = useStore(), v = s.view(), x = s.settings, empty = !v;
  return (
    <footer class="dock">
      <div class="transport" data-tour="play">
        <IconButton icon={s.playing ? 'pause' : 'play'} size="lg" class="play-btn" label={s.playing ? '暫停' : '播放'} disabled={empty} onClick={() => store.toggle()} />
        <IconButton icon="stop" label="停止" disabled={empty} onClick={() => store.stop()} />
        <IconButton icon="loop" label="循環" active={x.loop} pressed={x.loop} onClick={() => { store.setLoopOn(!x.loop); }} />
      </div>
      <Segmented label="聽誰" value={x.listen} onChange={(l: Listen) => store.setListen(l)} options={[{ value: 'all', label: '合奏' }, { value: 'melody', label: '旋律' }, { value: 'world', label: '伴奏' }]} />
      {v && !s.tryout && <Slider class="tempo" label="快慢" value={Math.round(v.bpm)} min={40} max={200} step={1} valueText={`${Math.round(v.bpm)}`} onInput={(b) => store.tempo(b)} onCommit={(b) => store.tempo(b, true)} />}
      <div class="dock-chips">
        {!(s.home && s.g.mode === 'garden') && s.g.mode === 'garden' && <DockChip sheet="family" icon="vine" text="族譜" class="vg-only-phone" />}
        <DockChip sheet="world" icon="chords" text={nameOfWorld(s.tryout?.world ?? s.world).slice(0, 12)} />
        {!s.tryout && v && <DockChip sheet="voice" icon="wave" text={v.lead.name.slice(0, 10) === '主旋律' ? '音色' : v.lead.name.slice(0, 10)} />}
        {!s.home && <DockChip sheet="look" icon="ink" text="畫面" />}
        <IconButton icon={x.muted ? 'mute' : 'volume'} label={x.muted ? '開聲音' : '靜音'} pressed={x.muted} onClick={() => { store.setting({ muted: !x.muted }); void import('@core/audio/engine').then((m) => m.engine.setMuted(store.settings.muted)); store.emit(); }} />
      </div>
    </footer>
  );
}
export { Act, barsIn };
