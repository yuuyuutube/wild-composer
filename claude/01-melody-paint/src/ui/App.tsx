import { useEffect, useRef, useState } from 'preact/hooks';
import { ADVANCED_BRUSHES, brushById, BRUSHES, isAdvanced, type BrushId } from '../domain/brushes';
import * as ops from '../domain/ops';
import { trackExt } from '../domain/project';
import { paletteFor } from '../domain/scales';
import type { Mode } from '../domain/types';
import type { ImportResult } from '../storage/wmf';
import { IconButton, Segmented, Slider, TextField } from './controls';
import { Icon } from './icons';
import { MusicCanvas } from './MusicCanvas';
import { BrushPanel, ConfirmDialog, ExportDialog, ImportDialog, PalettePanel, ScaleRing, SettingsPanel, TimbrePanel, TracksPanel, WorksPanel } from './panels';
import { GroovePanel } from './groovePanel';
import { ModeGlyph } from './artGlyphs';
import { CandidateBar, DicePanel, SketchPanel, StampPanel } from './inspirePanels';
import { BackingPanel } from './backingPanel';
import { followHarmony } from '../harmony/guide';
import { startWizard, WizardPanel } from './wizard';
import { receiveHandoff, sendBackTo04 } from './handoff';
import { ReturnTo04Bar } from './returnTo04';
import { Curator } from './curator/Curator';
import { curatorShelves01 } from './curator/shelves01';
import { grooveById } from '../domain/grooves';
import { studio, useStudio } from './studio';
import { pigment } from './theme';
import { Tour, TourInvite, useTour } from './tour';
import { tour01Steps } from './tour01';
import { LiveKeysBar, useLiveKeysKeyboard } from './liveKeysBar';
import { liveKeys } from './livekeys';

type PanelId = 'palette' | 'timbre' | 'tracks' | 'settings' | 'works' | 'brush' | 'groove' | 'dice' | 'stamps' | 'sketch' | 'backing' | null;

const BRUSH_ICON: Record<BrushId, string> = { pencil: 'pencil', ink: 'ink', spray: 'spray', wash: 'wash', stardust: 'stardust', echo: 'echo', twin: 'twin', kaleido: 'kaleido', vine: 'vine', wild: 'wild' };
export { BRUSH_ICON };

const MIN_BPM = 40;
const MAX_BPM = 200;
const bpmToSlider = (b: number) => Math.log(b / MIN_BPM) / Math.log(MAX_BPM / MIN_BPM);
const sliderToBpm = (v: number) => Math.round(MIN_BPM * (MAX_BPM / MIN_BPM) ** v);

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

export function App() {
  const s = useStudio();
  const [panel, setPanel] = useState<PanelId>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [imp, setImp] = useState<ImportResult | null>(null);
  const [curatorOpen, setCuratorOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const tempoBase = useRef<typeof s.project | null>(null);
  const toggle = (id: PanelId) => setPanel((p) => (p === id ? null : id));
  const tour = useTour('01');
  useLiveKeysKeyboard();

  // ./#guide (the homepage's 「引導創作」 link) opens the wizard's 「從哪裡開始？」 page
  useEffect(() => {
    const guide = () => { if (location.hash === '#guide' && !studio.wizard) void startWizard(studio); };
    // #handoff=… : a work sent from 02 (one click, same site)
    void studio.init().then(async () => { if (!(await receiveHandoff(studio))) guide(); });
    window.addEventListener('hashchange', guide);
    return () => window.removeEventListener('hashchange', guide);
  }, []);

  // global shortcuts
  useEffect(() => {
    // After a mouse/touch press, focus sits on that button; Space should still mean play/pause.
    // Keyboard users (Tab) keep normal Space-activates-button behaviour.
    let pointerMode = true;
    const onPtr = () => { pointerMode = true; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') pointerMode = false;
      if (isTyping(e.target) || studio.confirmReq) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) studio.redo(); else studio.undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); studio.redo(); return; }
      if (mod && k === 'c' && studio.sel.size) { e.preventDefault(); studio.copySel(); return; }
      if (mod && k === 'v') { e.preventDefault(); studio.paste(); return; }
      if (mod && k === 'd') { e.preventDefault(); studio.duplicateSel(); return; }
      if (mod && k === 'a') { e.preventDefault(); studio.selectAll(); studio.setTool('select'); return; }
      if (mod && k === 's') { e.preventDefault(); studio.saveNow(); return; }
      if (mod || e.altKey) return;
      const target = e.target as HTMLElement;
      if (studio.candidate && !target.closest('[role=slider], [role=radio]')) {
        if (e.key === 'Escape') { e.preventDefault(); studio.cancelCandidate(); return; }
        if (e.key === 'Enter' && !target.closest('button')) { e.preventDefault(); if (!studio.candidate.stale) studio.acceptCandidate(); return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); studio.nudgeCandidate(-1, 0); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); studio.nudgeCandidate(1, 0); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); studio.nudgeCandidate(0, 1); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); studio.nudgeCandidate(0, -1); return; }
        if (k === 'r') { e.preventDefault(); studio.reroll(); return; }
      }
      const onControl = target.closest('button, [role=slider], [role=radio], [role=switch]');
      if (e.key === ' ' && (!onControl || (pointerMode && target.tagName === 'BUTTON' && !target.closest('.dialog')))) { e.preventDefault(); studio.togglePlay(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && studio.sel.size) { e.preventDefault(); studio.deleteSel(); return; }
      if (e.key === 'Escape') {
        if (studio.pending) studio.cancelPending();
        else if (panel) setPanel(null);
        else studio.clearSel();
        return;
      }
      if (e.key === 'Enter' && studio.pending && !onControl) { e.preventDefault(); studio.applyPending(); return; }
      if (onControl && target.getAttribute('role') !== null) return;
      if (k === 'b') studio.setTool('draw');
      else if (k === 'v') studio.setTool('select');
      else if (k === 'e') studio.setTool('erase');
      else if (/^[1-7]$/.test(e.key)) studio.setBrush(BRUSHES[Number(e.key) - 1].id);
      else if (e.key === '8') studio.setBrush(isAdvanced(studio.brush) ? studio.brush : studio.advBrush);
      else if (k === 'd') studio.rollDice();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPtr, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onPtr, true); };
  }, [panel]);

  // save before leaving; resume audio state reporting
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') studio.saveNow(); };
    document.addEventListener('visibilitychange', onHide);
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const f = e.dataTransfer?.files?.[0];
      if (f) readFile(f);
    };
    const onOver = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragover', onOver);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('drop', onDrop); window.removeEventListener('dragover', onOver); };
  }, []);

  const readFile = (f: File) => {
    if (f.size > 10 * 1024 * 1024) { setImp({ ok: false, errors: ['檔案超過 10 MB，無法開啟。'], warnings: [] }); return; }
    f.arrayBuffer().then((buf) => setImp(studio.readImport(buf))).catch(() => setImp({ ok: false, errors: ['無法讀取這個檔案。'], warnings: [] }));
  };

  const p = s.project;
  const a = p.assistance;
  const pal = paletteFor(a.scaleIntervals);
  const track = s.activeTrack;
  const saveText = s.saveState === 'saving' ? '儲存中' : s.saveState === 'saved' ? '已儲存' : s.saveState === 'error' ? '無法儲存' : '';
  const needsAudio = s.audio === 'suspended' || s.audio === 'error';
  const selCount = s.sel.size;
  const ids = () => new Set(studio.sel);

  return (
    <div class="app">
      <header class="topbar">
        <div class="brand" aria-label="MELODY PAINT">MELODY PAINT</div>
        <TextField value={p.title} label="作品名稱" maxLength={200} onCommit={(v) => s.rename(v)} class="title-field" />
        <span class={`save-state is-${s.saveState}`} role="status" title={s.saveError || saveText}>
          <span class="dot" aria-hidden="true" />
          <span class="save-text">{saveText}</span>
        </span>
        {s.saveState === 'error' && <button type="button" class="link-btn" onClick={() => setExportOpen(true)}>匯出備份</button>}
        <TourInvite tour={tour} text="第一次來？看看這裡能做什麼" hidden={!!s.wizard} />
        <div class="top-actions">
          <IconButton icon="undo" label={s.history.canUndo ? `復原：${s.history.undoLabel}` : '復原'} disabled={!s.history.canUndo && !s.pending} onClick={() => s.undo()} />
          <IconButton icon="redo" label={s.history.canRedo ? `重做：${s.history.redoLabel}` : '重做'} disabled={!s.history.canRedo} onClick={() => s.redo()} />
          <span class="sep" />
          <span data-panel-toggle><IconButton icon="folder" label="作品" showLabel active={panel === 'works'} onClick={() => toggle('works')} /></span>
          <IconButton icon="upload" label="匯入" showLabel onClick={() => fileRef.current?.click()} />
          <IconButton icon="download" label="匯出" showLabel onClick={() => setExportOpen(true)} />
          <IconButton icon="library" label="素材館" showLabel onClick={() => setCuratorOpen(true)} />
          <IconButton icon="compass" label="導覽" class={tour.seen ? '' : 'has-dot'} onClick={() => { setPanel(null); tour.start(); }} />
          <input ref={fileRef} type="file" accept=".json,.wild.json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) readFile(f); (e.currentTarget as HTMLInputElement).value = ''; }} />
        </div>
      </header>

      <div class="top-notes">
        {needsAudio && (
          <div class="banner" role="alert">
            <span>{s.audio === 'error' ? '這個瀏覽器無法啟動聲音。' : '聲音暫停了。'}</span>
            <button type="button" class="btn btn-ink" onClick={() => s.ensureAudio()}><Icon name="power" size={18} /><span>啟用聲音</span></button>
          </div>
        )}
        <ReturnTo04Bar project={p} what="帶回 04" onSend={() => void sendBackTo04(studio)} />
      </div>

      <div class="workspace">
        <nav class="rail" aria-label="工具與筆刷">
          <div class="rail-group" role="radiogroup" aria-label="工具">
            {([['draw', 'draw', '畫'], ['select', 'select', '選取'], ['erase', 'erase', '擦']] as const).map(([id, icon, label]) => (
              <button type="button" role="radio" aria-checked={s.tool === id} class={`rail-btn${s.tool === id ? ' is-active' : ''}`} onClick={() => s.setTool(id)} title={`${label}（${id === 'draw' ? 'B' : id === 'select' ? 'V' : 'E'}）`}>
                <Icon name={icon} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div class="rail-sep" />
          <div class="rail-group">
            <button type="button" class={`rail-btn${s.candidate?.spec.kind === 'dice' ? ' is-chosen' : ''}`} onClick={() => s.rollDice()} title="給我靈感（D）：骰出一筆短句">
              <Icon name="dice" />
              <span>靈感</span>
            </button>
            <button type="button" data-panel-toggle class={`rail-btn${panel === 'dice' ? ' is-active' : ''}`} onClick={() => toggle('dice')} title="骰子的用途、性格與磁力">
              <Icon name="sliders" />
              <span>骰子設定</span>
            </button>
            <button type="button" data-panel-toggle class={`rail-btn${panel === 'stamps' ? ' is-active' : s.candidate?.spec.kind === 'stamp' ? ' is-chosen' : ''}`} onClick={() => toggle('stamps')} title="旋律印章">
              <Icon name="stamp" />
              <span>印章</span>
            </button>
            <button type="button" data-panel-toggle class={`rail-btn${panel === 'sketch' ? ' is-active' : s.sketchId ? ' is-chosen' : ''}`} onClick={() => toggle('sketch')} title="音樂底稿">
              <Icon name="sketch" />
              <span>底稿</span>
            </button>
            <button type="button" data-panel-toggle class={`rail-btn${panel === 'backing' ? ' is-active' : s.backing ? ' is-chosen' : ''}`} onClick={() => toggle('backing')} title="和聲底色：伴奏與導引">
              <Icon name="chords" />
              <span>和聲</span>
            </button>
          </div>
          <div class="rail-sep" />
          <div class="rail-group brushes" role="radiogroup" aria-label="筆刷">
            {BRUSHES.map((b, i) => {
              const active = s.brush === b.id && s.tool === 'draw';
              return (
                <button
                  type="button"
                  role="radio"
                  aria-checked={s.brush === b.id}
                  data-panel-toggle
                  class={`rail-btn brush-btn${active ? ' is-active' : s.brush === b.id ? ' is-chosen' : ''}`}
                  title={`${b.name}（${i + 1}）：${b.hint}`}
                  onClick={() => { if (s.brush === b.id && s.tool === 'draw') toggle('brush'); else { s.setBrush(b.id); if (panel === 'brush') setPanel('brush'); } }}
                >
                  <Icon name={BRUSH_ICON[b.id]} />
                  <span>{b.name}</span>
                </button>
              );
            })}
            {(() => {
              const adv = isAdvanced(s.brush) ? s.brush : s.advBrush;
              const b = brushById(adv);
              const on = isAdvanced(s.brush);
              return (
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`進階筆：${b.name}`}
                  data-panel-toggle
                  data-advanced-brush
                  class={`rail-btn brush-btn is-advanced${on && s.tool === 'draw' ? ' is-active' : on ? ' is-chosen' : ''}`}
                  title={`進階筆（8）：${ADVANCED_BRUSHES.map((x) => x.name).join('、')}。畫完先預覽，按套用才寫進作品。`}
                  onClick={() => { if (on && s.tool === 'draw') toggle('brush'); else { s.setBrush(adv); setPanel('brush'); } }}
                >
                  <Icon name={BRUSH_ICON[adv]} />
                  <span>{b.name}</span>
                </button>
              );
            })()}
          </div>
          <button type="button" class="rail-btn rail-tune" data-panel-toggle aria-expanded={panel === 'brush'} onClick={() => toggle('brush')} title="調整筆刷">
            <Icon name="sliders" />
            <span>調整</span>
          </button>
        </nav>

        <main class={`stage${s.wizard ? ' has-wizard' : ''}${liveKeys.open ? ' has-livekeys' : ''}`} data-tour="canvas">
          <MusicCanvas />
          {s.shown.notes.length === 0 && !s.candidate && !s.wizard && !liveKeys.open && s.ready && (
            <div class="entry" role="group" aria-label="開始">
              <p>由左往右畫，聽聽你的線條。</p>
              <button type="button" class="btn btn-ink entry-wizard" onClick={() => startWizard(s)}><Icon name="sparkle" size={18} /><span>帶我一步步做</span></button>
              <div class="entry-row">
                <button type="button" class="pill" onClick={() => { s.setTool('draw'); document.querySelector<HTMLElement>('.canvas-scroll')?.focus(); }}><Icon name="draw" size={16} /> 畫一筆</button>
                <button type="button" class="pill" onClick={() => s.rollDice('inspire')}><Icon name="dice" size={16} /> 給我靈感</button>
                <button type="button" class="pill" data-panel-toggle onClick={() => setPanel('stamps')}><Icon name="stamp" size={16} /> 蓋個印章</button>
                <button type="button" class="pill" data-panel-toggle onClick={() => setPanel('backing')}><Icon name="chords" size={16} /> 跟著和聲畫</button>
              </div>
            </div>
          )}
          {s.wizard && <WizardPanel onExport={() => setExportOpen(true)} />}
          {s.candidate && !s.wizard && <CandidateBar onAdjust={() => setPanel(s.candidate?.spec.kind === 'stamp' ? 'stamps' : 'dice')} />}
          {!s.wizard && <LiveKeysBar />}
          {!s.candidate && !s.wizard && (selCount > 0 || s.pending) && (
            <div class="selbar" role="toolbar" aria-label="選取的音符">
              {s.pending ? (
                <>
                  <span class="selbar-label">{s.pending.label}・{s.pendingView === 'before' ? '原本的樣子' : '預覽中'}</span>
                  <button type="button" class={`chip${s.pendingView === 'before' ? ' is-on' : ''}`} aria-pressed={s.pendingView === 'before'} data-compare title="比一比：切換成原本的樣子聽聽看，再切回來" onClick={() => s.comparePending()}><Icon name="ear" size={18} /><span>{s.pendingView === 'before' ? '聽新的' : '聽原本'}</span></button>
                  {s.pending.reroll && <button type="button" class="chip" onClick={() => s.rerollPending()}><Icon name="dice" size={18} /><span>換一個</span></button>}
                  <button type="button" class="chip" onClick={() => s.cancelPending()}><Icon name="close" size={18} /><span>取消</span></button>
                  <button type="button" class="chip chip-ink" onClick={() => s.applyPending()}><Icon name="check" size={18} /><span>套用</span></button>
                </>
              ) : (
                <>
                  <span class="selbar-label">{selCount} 個音</span>
                  <button type="button" class="chip" onClick={() => s.rollDice('continue')}><Icon name="arrowIn" size={18} /><span>接下一句</span></button>
                  <button type="button" class="chip" onClick={() => s.rollDice('answer')}><Icon name="reply" size={18} /><span>回應我</span></button>
                  <button type="button" class="chip" onClick={() => s.rollDice('ornament')}><Icon name="sparkle" size={18} /><span>裝飾</span></button>
                  <button type="button" class="chip" onClick={() => s.rollDice('vary')}><Icon name="dice" size={18} /><span>變奏骰</span></button>
                  <button type="button" class="chip" onClick={() => s.saveSelectionAsStamp(`我的印章 ${s.privateStamps.length + 1}`, 'lead')}><Icon name="save" size={18} /><span>收藏</span></button>
                  <span class="candbar-sep" />
                  <button type="button" class="chip" onClick={() => s.commit(ops.transposeSel(p, ids(), 1, a), '往上')}><Icon name="up" size={18} /><span>高</span></button>
                  <button type="button" class="chip" onClick={() => s.commit(ops.transposeSel(p, ids(), -1, a), '往下')}><Icon name="down" size={18} /><span>低</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('stretch', '拉長', (b) => ops.stretchSel(b, ids(), 2))}><Icon name="stretch" size={18} /><span>拉長</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('squeeze', '縮短', (b) => ops.stretchSel(b, ids(), 0.5))}><Icon name="squeeze" size={18} /><span>縮短</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('mirror', '上下翻轉', (b) => ops.mirrorPitchSel(b, ids(), a))}><Icon name="flipv" size={18} /><span>上下翻</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('retro', '前後倒轉', (b) => ops.mirrorTimeSel(b, ids()))}><Icon name="fliph" size={18} /><span>倒轉</span></button>
                  <button type="button" class="chip" onClick={() => s.commit(ops.velocitySel(p, ids(), 1.18), '大聲一點')}><Icon name="louder" size={18} /><span>強</span></button>
                  <button type="button" class="chip" onClick={() => s.commit(ops.velocitySel(p, ids(), 0.82), '小聲一點')}><Icon name="quieter" size={18} /><span>弱</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('simplify', '精簡', (b) => ops.simplifySel(b, ids()))}><Icon name="thin" size={18} /><span>精簡</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('humanize', '像人手', (b, seed) => ops.humanizeSel(b, ids(), seed), true)}><Icon name="hand" size={18} /><span>像人手</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('vary', '變奏', (b, seed) => ops.variationSel(b, ids(), seed, a), true)}><Icon name="dice" size={18} /><span>變奏</span></button>
                  <button type="button" class="chip" onClick={() => s.preview('snap', '套用吸附', (b) => ops.snapSel(b, ids(), a))}><Icon name="magnet" size={18} /><span>吸附</span></button>
                  {s.guide && (
                    <>
                      <button type="button" class="chip" title="跨過換和聲的長音：在每個新和聲換一個音（預覽）" onClick={() => s.preview('follow-split', '跟著和聲分段', (b) => ({ ...b, notes: followHarmony(b.notes, ids(), s.guide!, 'split') }))}><Icon name="chords" size={18} /><span>跟著和聲分段</span></button>
                      <button type="button" class="chip" title="跨過換和聲的長音：滑到新和聲裡的音（預覽）" onClick={() => s.preview('follow-glide', '跟著和聲滑過去', (b) => ({ ...b, notes: followHarmony(b.notes, ids(), s.guide!, 'glide') }))}><Icon name="ink" size={18} /><span>跟著和聲滑</span></button>
                    </>
                  )}
                  <button type="button" class="chip" onClick={() => s.duplicateSel()}><Icon name="copy" size={18} /><span>再一次</span></button>
                  <button type="button" class="chip" onClick={() => s.deleteSel()}><Icon name="trash" size={18} /><span>刪除</span></button>
                  <IconButton icon="close" label="取消選取" size="sm" onClick={() => s.clearSel()} />
                </>
              )}
            </div>
          )}
        </main>
        <BrushPanel open={panel === 'brush'} onClose={() => setPanel(null)} />
        <DicePanel open={panel === 'dice'} onClose={() => setPanel(null)} />
        <StampPanel open={panel === 'stamps'} onClose={() => setPanel(null)} />
        <SketchPanel open={panel === 'sketch'} onClose={() => setPanel(null)} />
        <BackingPanel open={panel === 'backing'} onClose={() => setPanel(null)} />
      </div>

      <footer class="dock">
        <div class="transport" role="group" aria-label="播放" data-tour="transport">
          <IconButton icon={s.playing ? 'pause' : 'play'} label={s.playing ? '暫停（空白鍵）' : '播放（空白鍵）'} size="lg" class="play-btn" onClick={() => s.togglePlay()} />
          <IconButton icon="stop" label="停止並回到開頭" onClick={() => s.stop()} />
          <IconButton icon="loop" label={s.loopOn ? '循環：開' : '循環：關'} pressed={s.loopOn} active={s.loopOn} onClick={() => s.setLoopOn(!s.loopOn)} />
          <IconButton icon="drum" label={s.grooveCfg.on ? '鼓點：開' : '鼓點：關'} pressed={s.grooveCfg.on} active={s.grooveCfg.on} onClick={() => s.setGroove({ on: !s.grooveCfg.on })} />
          <IconButton icon="piano" label={liveKeys.open ? '鍵盤即興：開' : '鍵盤即興'} pressed={liveKeys.open} active={liveKeys.open} onClick={() => liveKeys.toggle()} />
          {s.playing && (s.shown.notes.length === 0 || s.listen === 'groove') && s.grooveCfg.on && <span class="transport-state">只有律動</span>}
          {s.playing && s.listen === 'melody' && <span class="transport-state">只聽旋律</span>}
        </div>
        <div class="tempo">
          <Slider
            label="速度"
            value={bpmToSlider(p.tempoBpm)}
            min={0}
            max={1}
            step={0.005}
            left="慢"
            right="快"
            showLabel={false}
            valueText={s.settings.showBpm ? `${p.tempoBpm} BPM` : undefined}
            onInput={(v) => { if (!tempoBase.current) tempoBase.current = studio.project; s.setTempo(sliderToBpm(v), false); }}
            onCommit={() => { if (tempoBase.current) s.commitTempoFrom(tempoBase.current); tempoBase.current = null; }}
          />
        </div>
        <Segmented
          label="創作模式"
          class="mode-seg"
          value={a.mode}
          onChange={(m: Mode) => s.setMode(m)}
          options={[
            { value: 'greenhouse', label: '溫室', hint: '音會落在色票的音上，容易找到彼此搭配的聲音', art: <ModeGlyph mode="greenhouse" /> },
            { value: 'wild', label: '野生', hint: '所有半音都能用，時間更自由', art: <ModeGlyph mode="wild" /> },
            { value: 'zero-gravity', label: '無重力', hint: '音高連續、不吸附：滑音與微分音', art: <ModeGlyph mode="zero-gravity" /> },
          ]}
        />
        <div class="dock-chips">
          <button type="button" data-panel-toggle class={`dock-chip${panel === 'palette' ? ' is-open' : ''}`} onClick={() => toggle('palette')} aria-expanded={panel === 'palette'} title="音高色票">
            <ScaleRing intervals={a.scaleIntervals} size={22} />
            <span>{pal?.name ?? '自訂'}</span>
          </button>
          <button type="button" data-panel-toggle class={`dock-chip${panel === 'timbre' ? ' is-open' : ''}`} onClick={() => toggle('timbre')} aria-expanded={panel === 'timbre'} title="音色">
            <Icon name="wave" size={20} />
            <span>{s.timbreName(track.patchId)}</span>
          </button>
          <button type="button" data-panel-toggle class={`dock-chip${panel === 'tracks' ? ' is-open' : ''}`} onClick={() => toggle('tracks')} aria-expanded={panel === 'tracks'} title="聲部">
            <span class="swatches" aria-hidden="true">{p.tracks.map((t, i) => <span class={`swatch-sm${t.id === track.id ? ' is-active' : ''}${trackExt(t).mute ? ' is-muted' : ''}`} style={{ background: pigment(trackExt(t).color ?? i) }} />)}</span>
            <span>{track.name}</span>
          </button>
          <button type="button" data-panel-toggle class={`dock-chip${panel === 'groove' ? ' is-open' : ''}`} onClick={() => toggle('groove')} aria-expanded={panel === 'groove'} title="律動與節拍器">
            <Icon name="drum" size={20} />
            <span>{s.grooveCfg.on ? grooveById(s.grooveCfg.preset)?.name : '律動'}</span>
          </button>
          <span data-panel-toggle><IconButton icon="sliders" label="更多設定" active={panel === 'settings'} onClick={() => toggle('settings')} /></span>
        </div>
        <PalettePanel open={panel === 'palette'} onClose={() => setPanel(null)} />
        <TimbrePanel open={panel === 'timbre'} onClose={() => setPanel(null)} />
        <TracksPanel open={panel === 'tracks'} onClose={() => setPanel(null)} />
        <SettingsPanel open={panel === 'settings'} onClose={() => setPanel(null)} />
        <GroovePanel open={panel === 'groove'} onClose={() => setPanel(null)} />
      </footer>
      <WorksPanel open={panel === 'works'} onClose={() => setPanel(null)} />
      <Tour tour={tour} steps={tour01Steps(s)} />
      <Curator open={curatorOpen} onClose={() => setCuratorOpen(false)} shelves={() => curatorShelves01(studio)} host={{ baseMaster: studio.settings.master ?? 0.7, stopApp: () => studio.stop(), restoreGroove: () => studio.restoreGroove() }} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
      <ImportDialog result={imp} onClose={() => setImp(null)} />
      <ConfirmDialog />
      {s.notice && <div class={`toast is-${s.notice.kind}`} role="status">{s.notice.text}</div>}
    </div>
  );
}
