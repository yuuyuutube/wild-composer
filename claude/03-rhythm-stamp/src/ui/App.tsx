/** 03 RHYTHM STAMP — start page and studio (pads · canvas · tools), shared keyboard, notices. */
import { Tour, TourInvite, useTour } from '@core/ui/tour';
import { tour03Steps } from './tour03';
import { useEffect, useRef, useState } from 'preact/hooks';
import { TextField } from '@core/ui/controls';
import { GROOVES } from '@core/domain/grooves';
import { rhythm, useRhythm } from '../app/store';
import { Pads, stopRolls } from './Pads';
import { Canvas } from './Canvas';
import { Tools } from './Tools';
import { CandidateBar, EditBar, TransportBar } from './Transport';
import { AskDialog, CalibrationDialog, ExportDialog, WorksDialog } from './Dialogs';
import { WizardCard } from './Wizard';
import { IBtn, Icon, PatternThumb } from './glyphs';

function useKeyboard() {
  useEffect(() => {
    const typing = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable); };
    const down = (e: KeyboardEvent) => {
      const s = rhythm;
      if (s.remapAt !== null && s.view === 'studio' && !typing(e.target)) { e.preventDefault(); if (!e.repeat) s.remapKey(e.code); return; }
      if (s.calib?.running && !typing(e.target)) { e.preventDefault(); if (!e.repeat) s.calibTap(); return; }
      if (s.view !== 'studio' || typing(e.target) || document.querySelector('.scrim')) return;
      // while the tour is open only the pads answer (step 1 invites you to tap them); no record / undo / edits
      if (document.querySelector('.tour')) { const k = s.keyCodes.indexOf(e.code); if (k >= 0 && s.work.settings.keys && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat && s.padDown(e.code)) s.pad(k); } return; }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); return; }
      if (mod && e.code === 'KeyY') { e.preventDefault(); s.redo(); return; }
      if (mod && e.code === 'KeyC') { e.preventDefault(); s.copySel(); return; }
      if (mod && e.code === 'KeyV') { e.preventDefault(); s.paste(); return; }
      if (mod && e.code === 'KeyA') { e.preventDefault(); s.select(s.pattern.hits.map((h) => h.id)); return; }
      if (mod) return;
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) void s.togglePlay(); return; }
      if (e.code === 'Enter' && !(e.target as HTMLElement)?.closest?.('button')) { e.preventDefault(); if (!e.repeat) void s.toggleRecord(); return; }
      if (e.code === 'Escape') { if (s.candidate) s.cancelCandidate(); else s.clearSel(); return; }
      if ((e.code === 'Delete' || e.code === 'Backspace') && s.sel.size) { e.preventDefault(); s.deleteSel(); return; }
      if (e.code === 'ArrowLeft' && s.sel.size) { e.preventDefault(); s.nudgeSel(-1); return; }
      if (e.code === 'ArrowRight' && s.sel.size) { e.preventDefault(); s.nudgeSel(1); return; }
      const i = s.keyCodes.indexOf(e.code);
      if (i >= 0 && s.work.settings.keys) {
        e.preventDefault();
        if (e.repeat || !s.padDown(e.code)) return; // a held key is one hit
        s.pad(i, e.shiftKey ? 0.97 : e.altKey ? 0.4 : undefined);
      }
    };
    const up = (e: KeyboardEvent) => rhythm.padUp(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); stopRolls(); };
  }, []);
}

function Toast() {
  const s = useRhythm();
  if (!s.notice) return null;
  return <div class={`rs-toast toast-${s.notice.kind}`} role="status" aria-live="polite" data-notice>{s.notice.text}</div>;
}

function StartPage() {
  const s = useRhythm();
  const music = useRef<HTMLInputElement>(null);
  const any = useRef<HTMLInputElement>(null);
  const [lib, setLib] = useState(false);
  return (
    <main class="start">
      <header class="start-head">
        <h1 class="brand"><span class="brand-ink">RHYTHM STAMP</span></h1>
        <p>節奏印章工作室：用 4×4 鼓墊親手敲出你的節奏，蓋印章、雕塑、長出一整個家族，再帶回你的歌裡。</p>
      </header>
      <div class="rs-entries">
        <button type="button" class="rs-entry rs-entry-wizard" onClick={() => void s.startWizard()} data-entry="wizard"><Icon name="wizard" size={28} /><b>跟著精靈做一段鼓</b><small>七個小步驟，每一步都先聽再決定</small></button>
        <button type="button" class="rs-entry" onClick={() => music.current?.click()} data-entry="music"><Icon name="music" size={28} /><b>跟著我的音樂敲</b><small>放進 01／02／04 的作品（.wild.json）</small></button>
        <button type="button" class="rs-entry" onClick={() => setLib(!lib)} aria-expanded={lib} data-entry="groove"><Icon name="library" size={28} /><b>從鼓點素材庫開始</b><small>{GROOVES.length} 種鼓點，每一下都能改</small></button>
        <button type="button" class="rs-entry" onClick={() => void s.startBlank()} data-entry="blank"><Icon name="pads" size={28} /><b>空白開始</b><small>兩小節，直接敲</small></button>
      </div>
      {lib && (
        <div class="rs-groove-grid start-grooves">
          {GROOVES.map((g) => <button type="button" class="groove-chip" title={g.feel} onClick={() => void s.startGroove(g.id)} data-groove={g.id}><span>{g.name}</span><small>{g.feel}</small></button>)}
        </div>
      )}
      {s.works.length > 0 && (
        <section class="start-works">
          <h2>我的節奏作品</h2>
          <ul class="rs-works-list">
            {s.works.slice(0, 12).map((w) => (
              <li class="work-row"><button type="button" class="rs-work-open" onClick={() => void s.openKey(w.key)}><b>{w.title}</b><small>{w.bars} 小節 · {w.patterns} 段節奏{w.withMusic ? ' · 有伴奏' : ''}</small></button></li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" class="link-btn" onClick={() => any.current?.click()} data-act="start-import">打開檔案（節奏、音樂或備份）</button>
      <input ref={music} type="file" accept=".json,.wild.json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; if (f) void f.text().then((t) => s.importMusicText(t, f.name)); }} data-start-music />
      <input ref={any} type="file" accept=".json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; if (f) void s.importFile(f); }} data-start-file />
    </main>
  );
}

function Studio() {
  const s = useRhythm();
  const [exp, setExp] = useState(false);
  const [works, setWorks] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const back = s.backTool;
  const tour = useTour('03');
  return (
    <div class="rs-app" data-view="studio">
      <header class="rs-top">
        <button type="button" class="brand-btn" onClick={() => s.goStart()} title="回到開始" aria-label="回到開始"><span class="brand-ink">RHYTHM STAMP</span></button>
        <TextField class="title-field" value={s.work.title} label="作品名稱" maxLength={120} onCommit={(v) => s.rename(v)} />
        <TourInvite tour={tour} text="第一次來？看看這裡能做什麼" hidden={!!s.work.wizard} />
        <span class="tb-grow" />
        <IBtn icon="compass" label="導覽" class={tour.seen ? '' : 'has-dot'} onClick={() => { s.cancelCandidate(); tour.start(); }} data="tour" />
        {!s.work.wizard && <button type="button" class="btn btn-sm" onClick={() => s.amend({ ...s.work, wizard: { step: 'listen', chosen: [], start: null } })} data-act="wizard"><Icon name="wizard" size={16} /><span>精靈</span></button>}
        <IBtn icon="folder" label="我的作品" onClick={() => setWorks(true)} data="works" />
        <IBtn icon="upload" label="匯入節奏、音樂或備份" onClick={() => file.current?.click()} data="import" />
        <button type="button" class="btn btn-sm btn-ink" onClick={() => setExp(true)} data-act="export"><Icon name={back ? 'send' : 'download'} size={16} /><span>{back ? `匯出・帶回 ${back}` : '匯出・帶回'}</span></button>
        <input ref={file} type="file" accept=".json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; if (f) void s.importFile(f); }} data-import-file />
      </header>
      <TransportBar />
      <div class="rs-main">
        <section class="rs-left">
          <Pads />
          <PatternBox />
        </section>
        <section class="rs-center">
          <EditBar />
          <CandidateBar />
          <Canvas />
          {!s.pattern.hits.length && !s.candidate && <p class="canvas-empty">還沒有聲音：按播放後跟著敲鼓墊、按「錄音」錄下來，或在畫布上點一下、從右邊蓋印章。</p>}
        </section>
        {s.work.wizard ? <WizardCard onExport={() => setExp(true)} /> : <Tools />}
      </div>
      <ExportDialog open={exp} onClose={() => setExp(false)} />
      <WorksDialog open={works} onClose={() => setWorks(false)} />
      <CalibrationDialog />
      <Tour tour={tour} steps={tour03Steps(s)} />
    </div>
  );
}

function PatternBox() {
  const s = useRhythm();
  const p = s.pattern;
  return (
    <div class="pbox">
      {s.jam && <LookbackStrip />}
      <div class="pbox-head"><b>{p.name}</b><small>{p.takes.length ? `${p.takes.length} 次錄音 · ` : ''}{p.hits.length} 下</small></div>
      <PatternThumb p={p} voices={s.work.voices} w={250} h={34} />
      {p.takes.length > 0 && (
        <ul class="takes" aria-label="錄音">
          {p.takes.map((t) => {
            const n = p.hits.filter((h) => h.takeId === t.id).length;
            const names = t.voiceIds.map((id) => s.work.voices.find((v) => v.id === id)?.name).filter(Boolean).join('、');
            const comp = t.latencyTicks ? t.compensated !== false : null;
            return (
              <li class="take-row" data-take={t.id}>
                <span><b>{t.label}</b><small>{n} 下{names ? ` · ${names}` : ''}{comp !== null ? (comp ? ' · 校正後' : ' · 原本敲的時間') : ''}</small></span>
                {comp !== null && <IBtn icon="clock" label={comp ? '改用原本敲的時間（不校正）' : '改用校正後的時間'} size="sm" pressed={comp} onClick={() => s.setTakeCompensation(t.id, !comp)} data="take-latency" />}
                <IBtn icon="stamp" label="收成我的印章" size="sm" onClick={() => s.stampFromTake(t.id)} data="take-stamp" />
                <IBtn icon="trash" label={`拿掉${t.label}`} size="sm" onClick={() => s.removeTake(t.id)} data="take-remove" />
              </li>
            );
          })}
        </ul>
      )}
      {s.recReplace && <p class="tool-note">下次錄音只重錄「{s.work.voices.find((v) => v.id === s.recReplace)?.name}」。<button type="button" class="link-btn" onClick={() => s.setRecReplace(null)}>取消</button></p>}
    </div>
  );
}

/** 「剛剛那段我要」: what the lookback holds now, and the button that keeps it. */
function LookbackStrip() {
  const s = useRhythm();
  const bars = s.work.settings.lookback;
  const n = s.lookbackCount(bars);
  return (
    <div class="lookback" data-lookback>
      <Icon name="capture" size={18} />
      <span class="lookback-text"><b>暫存最近 {bars} 小節</b><small>{n ? `${n} 下（只在這個頁面）` : s.playing ? '按播放後跟著敲，會先暫存起來' : '按播放後跟著敲'}</small></span>
      <button type="button" class="btn btn-sm btn-ink" disabled={!n} onClick={() => s.keepLookback()} data-act="keep-lookback">剛剛那段我要</button>
    </div>
  );
}

export function App() {
  const s = useRhythm();
  useKeyboard();
  useEffect(() => { void s.init().then(() => s.receiveHandoff()); }, []);
  // leaving the page stops cleanly (a recording keeps what was played); Play continues from the chosen bar
  useEffect(() => {
    const vis = () => { if (document.hidden && (rhythm.playing || rhythm.recording)) { rhythm.stop(); rhythm.say('離開頁面時先停下來了：按播放繼續', 'info', 5000); } };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  if (!s.ready) return <div class="rs-loading">RHYTHM STAMP</div>;
  return (
    <>
      {s.view === 'start' ? <StartPage /> : <Studio />}
      <AskDialog />
      <Toast />
    </>
  );
}
