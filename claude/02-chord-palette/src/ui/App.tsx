import { DnaDialog } from './Dna';
import { useEffect, useRef, useState } from 'preact/hooks';
import { IconButton, TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { palette, usePalette } from '../app/palette';
import { demoWork } from '../app/demo';
import { Library } from './Library';
import { Band } from './Band';
import { Mixer } from './Mixer';
import { Drawer } from './Drawer';
import { Transport } from './Transport';
import { ConfirmDialog, ExportDialog, ImportDialog, WorksDialog } from './dialogs';
import { WizardButton, WizardPanel, WizardStart } from './Wizard';
import { ApplyAskDialog, Recipes } from './Recipes';
import { Collection } from './Collection';
import { BreedPanel, JourneyPanel } from './Explore';
import { receiveHandoff, sendBackTo04 } from '../app/handoff';
import { ReturnTo04Bar } from '@core/ui/returnTo04';
import { Curator } from '@core/ui/curator/Curator';
import { curatorShelves02 } from './curatorShelves02';
import { Tour, TourInvite, useTour } from '@core/ui/tour';
import { tour02Steps } from './tour02';

type MobileTab = 'lib' | 'mix' | 'idea';

export function App() {
  const s = usePalette();
  const [dlg, setDlg] = useState<null | 'works' | 'import' | 'export' | 'wizard' | 'curator'>(null);
  const [tab, setTab] = useState<MobileTab>('lib');
  const tour = useTour('02');

  // ./#guide (the homepage's 「引導創作」 link) opens 「帶我一步步做」
  useEffect(() => {
    const guide = () => { if (location.hash === '#guide' && !palette.wizard) setDlg('wizard'); };
    // #handoff=… : a work sent from 01 (one click, same site)
    void palette.init().then(async () => { if (!(await receiveHandoff(palette))) guide(); });
    window.addEventListener('hashchange', guide);
    return () => window.removeEventListener('hashchange', guide);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]') || document.querySelector('.scrim')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.code === 'Space') { e.preventDefault(); void palette.togglePlay(); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) palette.redo(); else palette.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); palette.redo(); }
      else if (e.key === 'Escape') { if (palette.candidate) palette.cancelCandidate(); else palette.stop(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // a selection moves the phone view to the mixer
  useEffect(() => { if (s.sel || s.wizard) setTab('mix'); }, [s.sel, !!s.wizard]);
  // the phone tab bar sits right above the transport, whatever height the transport wraps to
  const dock = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = dock.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', `${Math.ceil(el.getBoundingClientRect().height)}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const empty = !s.regions.length && !s.hasMelody;
  return (
    <div class={`cp-app tab-${tab}`}>
      <header class="cp-top">
        <IconButton icon="folder" label="作品" onClick={() => setDlg('works')} />
        <TextField class="title-field" value={s.project.title} label="作品名稱" maxLength={80} onCommit={(v) => s.rename(v)} />
        <span class={`save-state is-${s.saveState}`} role="status" title={s.saveError || undefined}>
          <span class="dot" />{s.saveState === 'saved' ? '已存' : s.saveState === 'saving' ? '儲存中' : s.saveState === 'error' ? '沒有存到' : ''}
        </span>
        {!s.wizard && <WizardButton onOpen={() => setDlg('wizard')} />}
        <TourInvite tour={tour} text="第一次來？看看這裡能做什麼" hidden={!!s.wizard} />
        <div class="top-actions">
          <IconButton icon="undo" label={s.history.undoLabel ? `復原：${s.history.undoLabel}` : '復原'} disabled={!s.history.canUndo} onClick={() => s.undo()} />
          <IconButton icon="redo" label={s.history.redoLabel ? `重做：${s.history.redoLabel}` : '重做'} disabled={!s.history.canRedo} onClick={() => s.redo()} />
          <span class="sep" />
          <IconButton icon="upload" label="匯入" onClick={() => setDlg('import')} />
          <IconButton icon="download" label="匯出" onClick={() => setDlg('export')} />
          <IconButton icon="library" label="素材館" onClick={() => setDlg('curator')} />
          <IconButton icon="compass" label="導覽" class={tour.seen ? '' : 'has-dot'} onClick={() => tour.start()} />
        </div>
      </header>

      <main class="cp-main">
        <aside class="cp-lib"><LeftPanel /></aside>
        <div class="cp-center">
          <ReturnTo04Bar project={s.project} what="帶回 04（只換和聲）" onSend={() => void sendBackTo04(palette)} />
          <VersionBar />
          <Band />
          {s.candidate?.kind !== 'wizard' && <CandidateBar />}
          {empty && !s.target && !s.wizard && <StartCard onImport={() => setDlg('import')} onWizard={() => setDlg('wizard')} />}
          <div class="cp-mix">{s.wizard ? <WizardPanel onImport={() => setDlg('import')} /> : s.ex.panel === 'breed' ? <BreedPanel /> : s.ex.panel === 'journey' ? <JourneyPanel /> : <Mixer />}</div>
        </div>
        <aside class="cp-idea"><Drawer /></aside>
      </main>

      <nav class="cp-tabs" aria-label="切換">
        {([['lib', '素材', 'library'], ['mix', '調色', 'sliders'], ['idea', '靈感', 'sparkle']] as const).map(([id, name, icon]) => (
          <button type="button" class={`cp-tab${tab === id ? ' is-active' : ''}`} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon name={icon} size={20} /><span>{name}</span></button>
        ))}
      </nav>

      <footer class="cp-dock" ref={dock}><Transport /></footer>

      <WorksDialog open={dlg === 'works'} onClose={() => setDlg(null)} />
      <ImportDialog open={dlg === 'import'} onClose={() => setDlg(null)} />
      <ExportDialog open={dlg === 'export'} onClose={() => setDlg(null)} />
      <WizardStart open={dlg === 'wizard'} onClose={() => setDlg(null)} onImport={() => setDlg('import')} />
      <Curator open={dlg === 'curator'} onClose={() => setDlg(null)} shelves={() => curatorShelves02(palette)} host={{ baseMaster: palette.settings.master ?? 0.7, stopApp: () => palette.stop(), restoreGroove: () => palette.restoreGroove() }} />
      <Tour tour={tour} steps={tour02Steps(palette, setTab)} />
      <ApplyAskDialog />
      <DnaDialog />
      <ConfirmDialog />
      {s.notice && <Toast key={s.notice.id} text={s.notice.text} kind={s.notice.kind} />}
      {s.audio === 'error' && <div class="toast is-error" role="alert">這個瀏覽器無法發出聲音</div>}
    </div>
  );
}

/** Left side: paint chips, the progression library, or the collection. */
function LeftPanel() {
  const s = usePalette();
  const t = s.bp.libTab;
  return (
    <div class="left-panel">
      <div class="left-tabs" role="tablist" aria-label="素材">
        {([['chips', '色票'], ['recipes', '配方'], ['mine', '收藏']] as const).map(([id, name]) => (
          <button type="button" role="tab" aria-selected={t === id} class={`left-tab${t === id ? ' is-active' : ''}`} onClick={() => s.bp.setLibTab(id)} data-lefttab={id}>{name}</button>
        ))}
      </div>
      {t === 'chips' ? <Library /> : t === 'recipes' ? <Recipes /> : <Collection />}
    </div>
  );
}

function Toast({ text, kind }: { text: string; kind: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => { const t = setTimeout(() => setOn(false), 3200); return () => clearTimeout(t); }, []);
  return on ? <div class={`toast is-${kind}`} role="status">{text}</div> : null;
}

function StartCard({ onImport, onWizard }: { onImport: () => void; onWizard: () => void }) {
  const s = usePalette();
  return (
    <div class="start-card">
      <button type="button" class="big-act big-act-ink" onClick={onWizard}><Icon name="hand" size={22} /><span>帶我一步步做</span></button>
      <button type="button" class="big-act" onClick={() => { s.bp.setLibTab('recipes'); void s.bp.drawCards('random'); }} data-start="draw"><Icon name="dice" size={22} /><span>今天沒有靈感：抽三組和聲</span></button>
      <button type="button" class="big-act" onClick={() => s.selectSlotAt(0)}><Icon name="arrowIn" size={22} /><span>從第一格開始</span></button>
      <button type="button" class="big-act" onClick={onImport}><Icon name="upload" size={22} /><span>帶入 01 的旋律</span></button>
      <button type="button" class="big-act" onClick={async () => { await s.openImported(demoWork()); s.selectRegion(null); }}><Icon name="play" size={22} /><span>試玩一段</span></button>
    </div>
  );
}

/** A / B / C: the same melody with up to three harmonies. Switching keeps playing. */
function VersionBar() {
  const s = usePalette();
  const v = s.versions;
  if (!s.regions.length && !v) return null;
  const list = v?.list ?? [{ name: 'A' }];
  const active = v?.active ?? 0;
  return (
    <div class="versions" role="tablist" aria-label="和聲版本">
      {list.map((x, i) => (
        <span class={`ver${i === active ? ' is-active' : ''}`}>
          <button type="button" role="tab" aria-selected={i === active} class="ver-btn" onClick={() => s.switchVersion(i)} title={i === active ? '正在聽的版本' : `換到版本 ${x.name}（不停止播放）`}>{x.name}</button>
          {v && i !== active && s.target && <button type="button" class="ver-take" onClick={() => s.takeFromVersion(i)} title={`從版本 ${x.name} 拿選取的這一格`} aria-label={`從版本 ${x.name} 拿選取的這一格`}><Icon name="paste" size={14} /></button>}
          {v && list.length > 1 && i === active && <button type="button" class="ver-take" onClick={() => void s.removeVersion(i)} aria-label={`刪除版本 ${x.name}`} title="刪除這個版本"><Icon name="close" size={14} /></button>}
        </span>
      ))}
      {list.length < 3 && <button type="button" class="ver-add" onClick={() => s.addVersion()} title="複製目前的和聲成新版本（旋律不變）" aria-label="新增和聲版本"><Icon name="plus" size={16} /></button>}
    </div>
  );
}

function CandidateBar() {
  const s = usePalette();
  const c = s.candidate;
  if (!c) return null;
  return (
    <div class={`cand-bar${s.stale ? ' is-stale' : ''}`} role="region" aria-label="預覽中">
      <div class="cand-text">
        <strong>{c.label}</strong>
        <small>{s.stale ? '作品已經變了：這個預覽不再對應目前的作品' : c.reason}</small>
      </div>
      {!s.stale && (
        <div class="cand-listen" role="group" aria-label="試聽方式">
          <button type="button" class={`pill${s.auditioning === 'solo' ? ' is-active' : ''}`} onClick={() => void s.audition('solo')}><Icon name="ear" size={16} />單獨聽</button>
          <button type="button" class={`pill${s.auditioning === 'span' ? ' is-active' : ''}`} onClick={() => void s.audition('span')}><Icon name="play" size={16} />放進這段</button>
          <button type="button" class={`pill${s.auditioning === 'around' ? ' is-active' : ''}`} onClick={() => void s.audition('around')}><Icon name="stretch" size={16} />前後一起</button>
        </div>
      )}
      {c.overlap && !s.stale && (
        <div class="cand-listen" role="radiogroup" aria-label="放的方式">
          <button type="button" role="radio" aria-checked={c.overlap.mode === 'replace'} class={`pill${c.overlap.mode === 'replace' ? ' is-active' : ''}`} onClick={() => s.setOverlap('replace')}>替換</button>
          <button type="button" role="radio" aria-checked={c.overlap.mode === 'insert'} disabled={!c.overlap.insertOk} class={`pill${c.overlap.mode === 'insert' ? ' is-active' : ''}`} onClick={() => s.setOverlap('insert')}>插入</button>
        </div>
      )}
      <div class="cand-acts">
        {(c.kind === 'context' || c.kind === 'draw' || c.kind === 'sketch' || c.kind === 'recolour') && <IconButton icon="dice" label="再抽" size="sm" onClick={() => s.regenerate()} />}
        <IconButton icon="close" label="取消（Esc）" size="sm" onClick={() => s.cancelCandidate()} />
        {s.stale
          ? <>
              <button type="button" class="pill" onClick={() => s.regenerate()}>重新產生</button>
              <button type="button" class="pill" onClick={() => s.acceptCandidate(true)}>照原樣放進來</button>
            </>
          : <button type="button" class="pill pill-solid" onClick={() => s.acceptCandidate()}><Icon name="check" size={16} />採用</button>}
      </div>
    </div>
  );
}
