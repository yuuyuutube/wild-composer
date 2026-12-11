import { useEffect, useRef, useState } from 'preact/hooks';
import { TextField } from '@core/ui/controls';
import { collage, useCollage } from '../app/store';
import { Library } from './Library';
import { Storyboard } from './Storyboard';
import { Timeline } from './Timeline';
import { CandidateBar, Inspector, type ToolTab } from './Inspector';
import { Transport } from './Transport';
import { AskDialog, ExportDialog, SendDialog, WorksDialog } from './Dialogs';
import { FamilyTreeDialog } from './FamilyTree';
import { BlueprintDialog } from './Blueprint';
import { WizardPanel, WizardStart } from './Wizard';
import { IBtn, Icon } from './icons';
import { Tour, TourInvite, useTour } from '@core/ui/tour';
import { tour04Steps } from './tour04';

type MobileTab = 'lib' | 'stage' | 'tools';

export function App() {
  const s = useCollage();
  const [dlg, setDlg] = useState<null | 'works' | 'export' | 'wizard'>(null);
  const [send, setSend] = useState<'01' | '02' | '05' | null>(null);
  const [tool, setTool] = useState<ToolTab>('layout');
  const [tab, setTab] = useState<MobileTab>('stage');
  const tour = useTour('04');
  const file = useRef<HTMLInputElement>(null);
  const dock = useRef<HTMLElement>(null);

  useEffect(() => {
    void collage.init().then(async () => {
      if (await collage.receiveHandoff()) return;
      if (location.hash === '#guide') setDlg('wizard');
      else if (!collage.song.sections.length && !collage.library.length && !collage.settings.seenIntro) { setDlg('wizard'); collage.setSetting({ seenIntro: true }); }
    });
    const onHide = () => { if (document.visibilityState === 'hidden') { void collage.saveNow(); if (collage.playing) collage.stop(); } };
    document.addEventListener('visibilitychange', onHide);
    const onDrop = (e: DragEvent) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) void collage.importFile(f); };
    const onOver = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragover', onOver);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('drop', onDrop); window.removeEventListener('dragover', onOver); };
  }, []);

  // keyboard: Space play/stop, ⌘Z / ⌘⇧Z, Delete, ⌘D repeat, arrows move the selected clips, Esc cancels
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]') || collage.askReq || document.querySelector('.scrim')) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) collage.redo(); else collage.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); collage.redo(); return; }
      if (mod && k === 's') { e.preventDefault(); void collage.saveNow(); return; }
      if (mod && k === 'd') { e.preventDefault(); if (collage.sel.clipIds.length) collage.repeatSel(); else if (collage.sel.sectionId) collage.duplicateSection(collage.sel.sectionId); return; }
      if (mod || e.altKey) return;
      const onControl = t.closest('button, [role=slider], [role=radio], [role=switch]');
      if (e.code === 'Space' && (!onControl || t.tagName === 'BUTTON' && !t.closest('.clip, .scell'))) {
        e.preventDefault();
        if (collage.playing) collage.stop(); else if (collage.candidate) void collage.auditionCandidate(); else void collage.togglePlay();
        return;
      }
      if (e.key === 'Escape') { if (collage.candidate) collage.cancelCandidate(); else if (collage.sculptMode) collage.toggleSculptMode(); else { collage.sel = { sectionId: collage.sel.sectionId, clipIds: [] }; collage.emit(); } return; }
      if (onControl && t.closest('.clip, .scell, [role=slider], [role=radio]')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && collage.sel.clipIds.length) { e.preventDefault(); collage.deleteSel(); return; }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && collage.sel.clipIds.length) { e.preventDefault(); collage.moveSel((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 3840 : 960)); return; }
      if (e.key === 'Enter' && collage.candidate && !collage.candStale && !onControl) { e.preventDefault(); void collage.acceptCandidate(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // the phone tab bar sits right above the transport
  useEffect(() => {
    const el = dock.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', `${Math.ceil(el.getBoundingClientRect().height)}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // a new candidate or selection brings the phone view to the stage
  useEffect(() => { if (s.candidate) setTab('stage'); }, [s.candidate]);

  const wizard = s.view === 'wizard' && !!s.wiz;
  const saveText = s.saveState === 'saving' ? '儲存中' : s.saveState === 'saved' ? '已存' : s.saveState === 'error' ? '沒有存到' : '';
  return (
    <div class={`mc-app tab-${tab}${wizard ? ' is-wizard' : ''}`}>
      <header class="mc-top">
        <div class="brand" aria-label="MUSIC COLLAGE"><span class="brand-tape" aria-hidden="true" />MUSIC COLLAGE</div>
        <TextField class="title-field" value={s.song.title} label="作品名稱" maxLength={200} onCommit={(v) => collage.rename(v)} />
        <span class={`save-state is-${s.saveState}`} role="status" title={s.saveError || undefined}><span class="dot" />{saveText}</span>
        <button type="button" class={`btn btn-sm wiz-btn${wizard ? ' btn-ink' : ''}`} onClick={() => (wizard ? collage.setView('studio') : s.wiz ? collage.setView('wizard') : setDlg('wizard'))} data-act="wizard">
          <Icon name="wizard" size={18} /><span>{wizard ? '回到 Studio' : s.wiz ? '繼續：我的第一首作品' : '我的第一首作品'}</span>
        </button>
        <TourInvite tour={tour} text="第一次來？看看這裡能做什麼" hidden={s.view === 'wizard'} />
        <div class="top-actions">
          <IBtn icon="undo" label={s.canUndo ? `復原：${s.undoLabel}` : '復原'} disabled={!s.canUndo} onClick={() => collage.undo()} data="undo" />
          <IBtn icon="redo" label={s.canRedo ? `重做：${s.redoLabel}` : '重做'} disabled={!s.canRedo} onClick={() => collage.redo()} data="redo" />
          <span class="sep" />
          <IBtn icon="folder" label="作品" showLabel onClick={() => setDlg('works')} data="works" />
          <IBtn icon="upload" label="匯入" showLabel onClick={() => file.current?.click()} data="import" />
          <IBtn icon="download" label="匯出" showLabel onClick={() => setDlg('export')} data="export" />
          <IBtn icon="compass" label="導覽" class={tour.seen ? '' : 'has-dot'} onClick={() => tour.start()} data="tour" />
          <input ref={file} type="file" accept=".json,.wild.json,.wild-rhythm.json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void collage.importFile(f); (e.currentTarget as HTMLInputElement).value = ''; }} data-file />
        </div>
      </header>

      {(s.audio === 'suspended' || s.audio === 'error') && (
        <div class="banner" role="alert">
          <span>{s.audio === 'error' ? '這個瀏覽器無法啟動聲音。' : '聲音暫停了。'}</span>
          <button type="button" class="btn btn-ink" onClick={() => void collage.ensureAudio()}><Icon name="power" size={18} /><span>啟用聲音</span></button>
        </div>
      )}

      <main class="mc-main">
        <aside class="mc-lib" aria-label="素材庫"><Library onImport={() => file.current?.click()} /></aside>
        <div class="mc-stage">
          {wizard && <WizardPanel onImport={() => file.current?.click()} onSend={setSend} />}
          <Storyboard />
          {!wizard && <CandidateBar />}
          <Timeline />
        </div>
        <aside class="mc-tools" aria-label="工具"><Inspector tab={tool} setTab={setTool} onSend={setSend} /></aside>
      </main>

      <nav class="mc-tabs" aria-label="切換">
        {([['lib', '素材', 'library'], ['stage', '作品', 'cards'], ['tools', '工具', 'sliders']] as const).map(([id, name, icon]) => (
          <button type="button" class={`mc-tab${tab === id ? ' is-active' : ''}`} aria-pressed={tab === id} onClick={() => setTab(id)} data-mtab={id}><Icon name={icon} size={20} /><span>{name}</span></button>
        ))}
      </nav>

      <footer class="mc-dock" ref={dock}><Transport /></footer>

      <WorksDialog open={dlg === 'works'} onClose={() => setDlg(null)} />
      <ExportDialog open={dlg === 'export'} onClose={() => setDlg(null)} />
      <WizardStart open={dlg === 'wizard'} onClose={() => setDlg(null)} />
      <SendDialog tool={send} onClose={() => setSend(null)} />
      <FamilyTreeDialog />
      <BlueprintDialog />
      <Tour tour={tour} steps={tour04Steps(collage, setTab, setTool)} />
      <AskDialog />
      {s.notice && <div key={s.notice.id} class={`toast is-${s.notice.kind}`} role="status">{s.notice.text}</div>}
    </div>
  );
}
