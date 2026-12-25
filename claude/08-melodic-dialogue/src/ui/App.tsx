import { useEffect } from 'preact/hooks';
import { Tour, useTour } from '@core/ui/tour';
import { busyKey, Dock, Toasts, TopBar, typing } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { receive, takeFile } from '../app/io';
import { store, type Mode } from '../app/store';
import { opening } from '../app/work';
import { Dialogs } from './Dialogs';
import { Guide } from './Guide';
import { JamRoom } from './Jam';
import { Lab } from './Lab';
import { Head, Stage, Voices } from './Stage';
import { Say, Studio } from './Studio';
import { leaveTour, steps } from './tour08';

const MODES: Array<{ value: Mode; label: string }> = [{ value: 'talk', label: '對話' }, { value: 'jam', label: '排練' }, { value: 'guide', label: '帶我做' }, { value: 'lab', label: '實驗室' }];
export function App() {
  const s = useBase(store), tour = useTour('08'), m = s.settings.mode;
  useEffect(() => {
    if (!receive()) void s.start(); const bye = () => { if (document.visibilityState === 'hidden') void s.works.flush(); };
    const key = (e: KeyboardEvent) => {
      if (typing(e.target) || document.querySelector('.tour-dialog, .scrim')) return; const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); } else if (mod && k === 'y') { e.preventDefault(); s.redo(); } else if (e.key === ' ' && !busyKey(e.target)) { e.preventDefault(); s.toggle(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && s.sel.length && !s.idea && !(e.target as HTMLElement).closest?.('.md-stage')) { e.preventDefault(); s.change(() => null, '刪掉'); } else if (e.key === 'Escape') { if (s.saying) { s.stopSaying(); s.emit(); } else if (s.batch) s.close(); else if (s.sel.length) s.pick([]); }
    };
    document.addEventListener('visibilitychange', bye); addEventListener('keydown', key); return () => { document.removeEventListener('visibilitychange', bye); removeEventListener('keydown', key); };
  }, []);
  // the lesson has a room of its own; closing it in any way brings the work back
  useEffect(() => { if (tour.open) return leaveTour; return undefined; }, [tour.open]);
  return (
    <div class={`app k-app md-app is-${m}${s.batch ? ' has-batch' : ''}${s.sand ? ' is-beside' : ''}`}>
      <TopBar s={s} brand="MELODIC DIALOGUE" onBrand={() => { s.stop(); s.mode('talk'); if (!s.made) s.open(opening(), { fresh: true }); }} title={s.main.now.title} titleLabel="作品的名字" onTitle={(t) => s.title(t)} mode={m} modes={MODES} onMode={(x) => s.mode(x)} tour={tour} invite="四個音怎麼變成對話" undo={s.hist.canUndo ? () => s.undo() : undefined} redo={s.hist.canRedo ? () => s.redo() : undefined} onFile={(f) => void takeFile(f)} onExport={() => { s.close(false); s.show('out'); }} onWorks={() => s.show('works')} />
      <main class="workspace md-work"><Head /><Stage />{(m !== 'jam' || !s.w.jam || s.sel.length > 0) && !(m === 'guide' && !s.settings.trip) && <Voices />}{m === 'jam' ? <JamRoom /> : m === 'guide' ? <Guide /> : m === 'lab' ? (s.saying ? <section class="md-deck"><div class="md-pane"><Say /></div></section> : <Lab />) : <Studio />}</main>
      <Dock s={s} playing={s.playing} onPlay={() => s.toggle()} loop={s.settings.loop} onLoop={() => s.loop()} getSec={s.getSec} total={s.g.len / 960 * (60 / s.g.bpm)} />
      <Dialogs /><Toasts s={s} /><Tour tour={tour} steps={steps} finish="開始說話" />
    </div>
  );
}
