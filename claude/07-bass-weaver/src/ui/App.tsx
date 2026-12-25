import { useEffect, useState } from 'preact/hooks';
import { Tour, useTour } from '@core/ui/tour';
import { SONGS } from '@kit/songs';
import { busyKey, Toasts, TopBar, typing } from '@kit/ui/parts';
import { receive, startSong, takeFile } from '../app/io';
import type { Mode } from '../app/store';
import { Bench } from './Bench';
import { Deck } from './Deck';
import { Dialogs } from './Dialogs';
import { Guide } from './Guide';
import { Lab } from './Lab';
import { LoomBox } from './LoomBox';
import { steps } from './tour07';
import { useStore } from './bits';

const MODES: Array<{ value: Mode; label: string }> = [{ value: 'studio', label: '編織' }, { value: 'guide', label: '帶我做' }, { value: 'lab', label: '實驗室' }];
export function App() {
  const s = useStore(), tour = useTour('07'), m = s.settings.mode;
  useEffect(() => {
    if (!receive()) void s.start(); const bye = () => { if (document.visibilityState === 'hidden') void s.works.flush(); };
    const key = (e: KeyboardEvent) => { if (typing(e.target) || document.querySelector('.tour-dialog, .scrim')) return; const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(); if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); } else if (mod && k === 'y') { e.preventDefault(); s.redo(); } else if (e.key === ' ' && !busyKey(e.target)) { e.preventDefault(); s.toggle(); } else if (e.key === 'Escape' && s.batch) s.close(); };
    document.addEventListener('visibilitychange', bye); addEventListener('keydown', key); return () => { document.removeEventListener('visibilitychange', bye); removeEventListener('keydown', key); };
  }, []);
  // the bench rises once the ideas are worked out and drawn, so the loom shrinks step by step instead of skipping ahead
  const open = !!s.batch, [room, setRoom] = useState(open);
  useEffect(() => { let b = 0; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setRoom(open)); }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); }; }, [open]);
  return (
    <div class={`app k-app bw-app is-${m}${m === 'studio' ? ` tab-${s.settings.tab}` : ''}${s.batch ? ' has-batch' : ''}${room ? ' has-room' : ''}`}>
      <TopBar s={s} brand="BASS WEAVER" onBrand={() => { s.stop(); s.mode('studio'); if (!s.made) startSong(SONGS[0].id); }} title={s.w.title} titleLabel="作品的名字" onTitle={(t) => s.title(t)} mode={m} modes={MODES} onMode={(x) => s.mode(x)} tour={tour} invite="低音能做什麼" undo={s.hist.canUndo ? () => s.undo() : undefined} redo={s.hist.canRedo ? () => s.redo() : undefined} onFile={(f) => void takeFile(f)} onExport={() => { s.close(); s.show('out'); }} onWorks={() => s.show('works')} />
      <main class="workspace bw-work">{m === 'lab' ? <Lab /> : <><LoomBox />{m === 'guide' ? <Guide /> : <Bench />}</>}</main>
      <Deck /><Dialogs /><Toasts s={s} /><Tour tour={tour} steps={steps} finish="開始織" />
    </div>
  );
}
