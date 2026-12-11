/** The greenhouse: top bar (garden, modes, freedom, world), the mode, and an always-visible transport. */
import { useEffect, useState } from 'preact/hooks';
import { Dialog, Segmented, Switch, Slider } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { download, garden, useGarden } from '../app/store';
import { tracksOf, guessMelodyTrack } from '../engine/io';
import { revById } from '../engine/garden';
import type { Mode } from '@core/domain/types';
import type { WorkMode } from '../engine/types';
import type { PitchPath, Contour, Gate } from '@rhythm/model/melody';
import { Btn, Ico, pickFile } from './parts';
import { Studio } from './Studio';
import { Wizard, WizardStart, WorldCards } from './Wizard';
import { Lab } from './Lab';
import { Herbarium } from './Herbarium';

const MODES: Array<{ id: WorkMode; name: string; icon: string }> = [
  { id: 'wizard', name: '嚮導', icon: 'compass2' },
  { id: 'studio', name: '工作室', icon: 'sprout' },
  { id: 'lab', name: '實驗室', icon: 'flask' },
  { id: 'herbarium', name: '標本館', icon: 'book' },
];

export function App() {
  const s = useGarden();
  const [entry, setEntry] = useState(true);
  const [mobileTab, setMobileTab] = useState<'left' | 'center' | 'right'>('center');
  const [menu, setMenu] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  useEffect(() => {
    void (async () => {
      await s.init();
      const got = await s.receiveHandoff();
      if (got) setEntry(false);
    })();
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) garden.redo(); else garden.undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); garden.redo(); }
      else if (e.key === 'Escape' && garden.playing) garden.stop();
      else if (e.key === ' ' && !t.closest('button')) { e.preventDefault(); const c = garden.current; if (garden.playing) garden.stop(); else if (c) void garden.play({ kind: 'rev', id: c.id }); }
    };
    window.addEventListener('keydown', onKey);
    const onHide = () => { void garden.saveNow(); };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('beforeunload', onHide);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pagehide', onHide); };
  }, []);
  if (!s.ready) return <div class="boot">溫室開燈中…</div>;
  const g = s.garden;
  const showEntry = entry && !(g.mode === 'wizard' && g.wizard) && !s.pendingImport && !s.pendingRhythm;
  return (
    <div class={`gh ${s.settings.blind ? 'is-blind' : ''}`}>
      <header class="gh-top">
        <div class="g-brand" aria-label="WILD COMPOSER 05 MELODY GARDEN">
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9" stroke="currentColor" stroke-width="1.7" fill="none" /><path d="M12 13c-4 0-6-2-6-6 4 0 6 2 6 6zM12 10c0-3 2-6 6-6 0 4-2 6-6 6z" fill="currentColor" opacity=".85" /></svg>
          <span><b>MELODY GARDEN</b><small>旋律育種花園</small></span>
        </div>
        <input class="g-title" value={g.title} aria-label="花園的名字" onChange={(e) => s.rename((e.target as HTMLInputElement).value)} />
        <nav class="modes" aria-label="模式">
          {MODES.map((m) => (
            <button type="button" class={`mode ${!showEntry && g.mode === m.id ? 'is-active' : ''}`} aria-current={!showEntry && g.mode === m.id ? 'page' : undefined} onClick={() => { setEntry(false); s.setMode(m.id); }}>
              <Ico name={m.icon} size={18} /><span>{m.name}</span>
            </button>
          ))}
        </nav>
        <span class="grow-sp" />
        <span class={`save s-${s.saveState}`} role="status" title={s.saveError}>{s.saveState === 'saving' ? '儲存中…' : s.saveState === 'saved' ? '已儲存' : s.saveState === 'error' ? '沒有存到' : ''}</span>
        <button type="button" class="ibtn" aria-label={s.undoLabel ? `復原：${s.undoLabel}` : '復原'} title={s.undoLabel ? `復原：${s.undoLabel}` : '復原'} disabled={!s.canUndo} onClick={() => s.undo()}><Icon name="undo" /></button>
        <button type="button" class="ibtn" aria-label={s.redoLabel ? `重做：${s.redoLabel}` : '重做'} disabled={!s.canRedo} onClick={() => s.redo()}><Icon name="redo" /></button>
        <button type="button" class="ibtn" aria-label="檔案與設定" aria-expanded={menu} data-panel-toggle onClick={() => setMenu(!menu)}><Icon name="more" /></button>
      </header>
      {!showEntry && (
        <div class="gh-sub">
          <Segmented label="自由度" value={g.freedom} onChange={(v: Mode) => s.setFreedom(v)} options={[{ value: 'greenhouse', label: '溫室', hint: '新的音都在調內' }, { value: 'wild', label: '野生', hint: '可以有調外的音' }, { value: 'zero-gravity', label: '無重力', hint: '音高連續，可以有滑音' }]} />
          <button type="button" class="world-chip" onClick={() => setWorldOpen(true)} aria-label="換世界（伴奏）"><Ico name="world" size={16} /> {s.env?.name ?? '沒有伴奏'}</button>
          <TempoField />
          {g.mode === 'studio' && (
            <div class="mob-tabs" role="tablist" aria-label="工作室的區塊">
              {([['left', '家族'], ['center', '種子'], ['right', '工具']] as const).map(([id, l]) => <button type="button" role="tab" aria-selected={mobileTab === id} class={mobileTab === id ? 'is-active' : ''} onClick={() => setMobileTab(id)}>{l}</button>)}
            </div>
          )}
        </div>
      )}
      <main class="gh-main">
        {showEntry ? <Entry onGo={() => setEntry(false)} /> :
          g.mode === 'wizard' ? <Wizard /> : g.mode === 'studio' ? <Studio mobileTab={mobileTab} /> : g.mode === 'lab' ? <Lab /> : <Herbarium />}
      </main>
      <Transport />
      {menu && <Menu onClose={() => setMenu(false)} />}
      <Dialog open={worldOpen} title="這顆種子生長的世界" onClose={() => { s.endAudition(); setWorldOpen(false); }} wide actions={<Btn kind="ink" onClick={() => { s.endAudition(); setWorldOpen(false); }}>好了</Btn>}>
        <p class="muted">世界＝伴奏、鼓和生長的傾向。換世界不會改動任何一個已有的音，只影響之後新長出來的音。</p>
        <WorldCards compare onPick={() => undefined} />
      </Dialog>
      <ImportDialog />
      <RhythmDialog />
      <AskDialog />
      {s.notice && <div class={`g-toast is-${s.notice.kind}`} role={s.notice.kind === 'error' ? 'alert' : 'status'} aria-live="polite">{s.notice.text}</div>}
    </div>
  );
}

function TempoField() {
  const s = useGarden();
  return (
    <span class="g-tempo">
      <button type="button" class="mini" aria-label="慢一點" onClick={() => s.setTempo(s.garden.tempoBpm - 4)}>−</button>
      <span aria-live="polite">♩ {s.garden.tempoBpm}</span>
      <button type="button" class="mini" aria-label="快一點" onClick={() => s.setTempo(s.garden.tempoBpm + 4)}>＋</button>
    </span>
  );
}

/** The entrances (§12.1) — moods, not features. */
function Entry({ onGo }: { onGo: () => void }) {
  const s = useGarden();
  const last = s.gardens.find((x) => x.key === s.key && x.revisions > 0);
  return (
    <div class="g-entry">
      <div class="entry-hero">
        <h1>一個音，也可以長成一段旋律。</h1>
        <p>挑一顆種子、聽它在不同的世界裡生長，保留你喜歡的特質，親手改、親手接。花園只是給你更多可以聽、可以拒絕的可能。</p>
      </div>
      <WizardStart />
      <div class="entry-more">
        {last && <Btn kind="leaf" icon="sprout" onClick={() => { onGo(); s.setMode(s.garden.mode === 'wizard' && !s.garden.wizard ? 'studio' : s.garden.mode); }}>繼續「{last.title}」（{last.revisions} 個版本）</Btn>}
        <Btn icon="sprout" onClick={() => { onGo(); s.setMode('studio'); }}>直接進工作室</Btn>
        <Btn icon="flask" onClick={() => { onGo(); s.setMode('lab'); }}>去實驗室玩一個小遊戲</Btn>
        <Btn kind="ghost" icon="upload" onClick={() => { pickFile(); onGo(); }}>打開檔案</Btn>
      </div>
    </div>
  );
}

function Transport() {
  const s = useGarden();
  const t = s.target;
  const what = !t ? '' : t.kind === 'rev' ? revById(s.garden, t.id)?.name : t.kind === 'cand' ? s.candById(t.id)?.op.label : t.kind === 'journey' ? s.garden.journeys.find((j) => j.id === t.id)?.title : t.label;
  return (
    <footer class="g-transport" aria-label="播放">
      <button type="button" class={`tp-play ${s.playing ? 'is-on' : ''}`} aria-label={s.playing ? '停止' : '播放目前的種子'} disabled={!s.playing && !s.current} onClick={() => (s.playing ? s.stop() : s.current && void s.play({ kind: 'rev', id: s.current.id }))}>
        <Icon name={s.playing ? 'stop' : 'play'} size={22} />
      </button>
      <span class="tp-what">{s.playing ? `正在聽：${what ?? ''}` : s.current ? `「${s.current.name}」` : '還沒有種子'}{s.playing && s.auditionEnvId ? `・試聽世界：${s.playEnv?.name ?? '沒有伴奏'}` : ''}</span>
      <span class="grow-sp" />
      <button type="button" role="switch" aria-checked={s.settings.withWorld !== false} class={`g-chip ${s.settings.withWorld !== false ? 'is-active' : ''}`} onClick={() => s.setSetting({ withWorld: s.settings.withWorld === false })}>伴奏</button>
      <button type="button" role="switch" aria-checked={s.settings.loop !== false} class={`g-chip ${s.settings.loop !== false ? 'is-active' : ''}`} onClick={() => s.setSetting({ loop: s.settings.loop === false })}><Icon name="loop" size={15} /> 循環</button>
      {s.audio === 'suspended' && <span class="warn-t">按播放喚醒聲音</span>}
    </footer>
  );
}

function Menu({ onClose }: { onClose: () => void }) {
  const s = useGarden();
  const r = s.current;
  const act = (fn: () => unknown) => () => { void fn(); onClose(); };
  return (
    <div class="menu" role="dialog" aria-label="檔案與設定">
      <div class="menu-head"><b>檔案與設定</b><button type="button" class="mini" aria-label="關閉" onClick={onClose}>×</button></div>
      <div class="menu-sec">
        <Btn sm icon="upload" onClick={act(() => pickFile())}>匯入（.wild.json、.wild-rhythm.json、花園備份）</Btn>
        <Btn sm icon="download" onClick={act(() => download(s.backup()))}>下載花園備份（.wild-garden.json）</Btn>
        <Btn sm icon="plus" onClick={act(() => s.newGardenAction())}>新的花園</Btn>
        <Btn sm icon="book" onClick={act(() => s.setMode('herbarium'))}>我的花園們（在標本館最下面）</Btn>
      </div>
      {r && (
        <div class="menu-sec">
          <b class="muted">「{r.name}」</b>
          <Btn sm onClick={act(() => { const f = s.exportRevisionWmf(r.id, false); if (f) download(f); })}>下載 .wild.json（只有旋律）</Btn>
          {s.env && <Btn sm onClick={act(() => { const f = s.exportRevisionWmf(r.id, true); if (f) download(f); })}>下載 .wild.json（含伴奏）</Btn>}
          <Btn sm onClick={act(async () => { const f = await s.exportWav({ kind: 'rev', id: r.id }, s.settings.withWorld !== false && !!s.env); if (f) download(f); })}>下載 WAV</Btn>
          <Btn sm onClick={act(() => { const m = s.exportMid({ kind: 'rev', id: r.id }, s.settings.withWorld !== false && !!s.env); if (m) { download(m.file); if (m.losses.length) s.say(`MIDI：${m.losses.join('；')}`, 'warn', 7000); } })}>下載 MIDI</Btn>
          <div class="row-wrap"><span class="muted">帶去</span>{(['01', '02', '03', '04'] as const).map((t) => <Btn sm onClick={act(async () => { const f = await s.sendTo(t, r.id); if (f) download(f); })}>{t}</Btn>)}</div>
        </div>
      )}
      <div class="menu-sec">
        <Switch checked={!!s.settings.portable} onChange={(v) => s.setSetting({ portable: v })} label="通用音色" hint="和其他工具、其他電腦聽起來一樣（比較樸素）" />
        <Switch checked={!!s.settings.blind} onChange={(v) => s.setSetting({ blind: v })} label="盲聽" hint="藏起植物和說明，只用耳朵選" />
        <Slider label="音量" value={s.settings.master ?? 0.8} min={0} max={1} step={0.05} onInput={(v) => s.setSetting({ master: v })} valueText={`${Math.round((s.settings.master ?? 0.8) * 100)}%`} showLabel />
      </div>
      <p class="muted menu-foot">所有東西都存在這台裝置的瀏覽器裡。換電腦或清除瀏覽器資料前，請下載花園備份。</p>
    </div>
  );
}

/** Which voice is the melody? (or: all of it is the world) */
function ImportDialog() {
  const s = useGarden();
  const pi = s.pendingImport;
  const [mel, setMel] = useState<string | null | undefined>(undefined);
  const [useWorld, setUseWorld] = useState(true);
  useEffect(() => { setMel(undefined); setUseWorld(true); }, [pi]);
  if (!pi) return null;
  const tr = tracksOf(pi.project).filter((t) => t.notes > 0);
  const guess = guessMelodyTrack(pi.project);
  const sel = mel === undefined ? guess : mel;
  return (
    <Dialog open title={`打開「${pi.project.title || '作品'}」`} onClose={() => s.cancelImport()} actions={<><Btn kind="ghost" onClick={() => s.cancelImport()}>取消</Btn><Btn kind="ink" onClick={() => s.confirmImport({ melodyTrack: sel, useWorld })}>{sel ? '種下這個旋律' : '當成我的世界'}</Btn></>}>
      <p>哪一個聲部是旋律？其他的可以變成它生長的世界（伴奏）。</p>
      <div class="g-track-pick" role="radiogroup" aria-label="旋律聲部">
        {tr.map((t) => (
          <button type="button" role="radio" aria-checked={sel === t.id} class={`track ${sel === t.id ? 'is-active' : ''}`} onClick={() => setMel(t.id)}>
            <b>{t.name || t.id}</b><small>{t.notes} 個音{t.isHarmony ? '・和聲' : t.isBacking ? '・伴奏' : ''}</small>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={sel === null} class={`track ${sel === null ? 'is-active' : ''}`} onClick={() => setMel(null)}><b>沒有旋律</b><small>全部當成伴奏</small></button>
      </div>
      {sel && tr.length > 1 && <Switch checked={useWorld} onChange={setUseWorld} label="其他聲部當成伴奏" hint="之後也可以在「世界」換掉" />}
      {!guess && <p class="muted">這份作品看起來只有和聲或伴奏：建議當成你的世界，再在上面種一顆旋律。</p>}
    </Dialog>
  );
}

/** A rhythm (WRF): the world's drums, a rhythm seed, or both. */
function RhythmDialog() {
  const s = useGarden();
  const pr = s.pendingRhythm;
  const [asDrums, setAsDrums] = useState(true);
  const [asSeed, setAsSeed] = useState(false);
  const [voices, setVoices] = useState<string[] | null>(null);
  const [path, setPath] = useState<PitchPath>('contour');
  const [contour, setContour] = useState<Contour>('arc');
  const [gate, setGate] = useState<Gate>('half');
  useEffect(() => { setAsDrums(true); setAsSeed(false); setVoices(null); }, [pr]);
  if (!pr) return null;
  const doc = pr.doc;
  const go = () => {
    if (asDrums) s.addWorldFromWrf(doc, pr.fileName);
    if (asSeed) s.plantFromRhythm(doc, { voiceIds: voices, path, contour, gate, center: 67 }, pr.fileName);
    s.cancelImport();
    if (!asDrums && !asSeed) s.say('什麼都沒有改變', 'info');
  };
  return (
    <Dialog open title={`節奏「${doc.title || '我的節奏'}」`} onClose={() => s.cancelImport()} actions={<><Btn kind="ghost" onClick={() => s.cancelImport()}>取消</Btn><Btn kind="ink" disabled={!asDrums && !asSeed} onClick={go}>好</Btn></>}>
      <p class="muted">{doc.voices.length} 個聲部・{doc.hits.length} 下・{doc.lengthTicks / 3840} 小節・速度 {doc.tempoBpm}</p>
      <Switch checked={asDrums} onChange={setAsDrums} label="當成世界裡的鼓" hint="照原樣播放；和現在的伴奏和聲放在一起" />
      <Switch checked={asSeed} onChange={setAsSeed} label="從節奏長出一顆旋律種子" hint="用 03 RHYTHM FIRST 的方法：起音照抄，音高之後自己改" />
      {asSeed && (
        <>
          <div class="chips" aria-label="用哪些聲部">
            <button type="button" class={`g-chip ${!voices ? 'is-active' : ''}`} onClick={() => setVoices(null)}>全部</button>
            {doc.voices.map((v) => <button type="button" class={`g-chip ${voices?.includes(v.id) ? 'is-active' : ''}`} onClick={() => setVoices(voices?.includes(v.id) ? (voices.length > 1 ? voices.filter((x) => x !== v.id) : null) : [...(voices ?? []), v.id])}>{v.name}</button>)}
          </div>
          <Segmented label="音高怎麼走" value={path} onChange={setPath} options={[{ value: 'same', label: '同一個音' }, { value: 'three', label: '三個音' }, { value: 'chord', label: '和弦音' }, { value: 'contour', label: '輪廓' }]} />
          {path === 'contour' && <Segmented label="輪廓" value={contour} onChange={setContour} options={[{ value: 'arc', label: '拱形' }, { value: 'rise', label: '上升' }, { value: 'fall', label: '下降' }, { value: 'wave', label: '波浪' }]} />}
          <Segmented label="音長" value={gate} onChange={setGate} options={[{ value: 'legato', label: '連起來' }, { value: 'half', label: '一半' }, { value: 'short', label: '短短的' }]} />
        </>
      )}
    </Dialog>
  );
}

function AskDialog() {
  const s = useGarden();
  const a = s.askReq;
  if (!a) return null;
  return (
    <Dialog open title={a.title} onClose={() => a.resolve(null)} actions={<>{a.options.map((o) => <Btn kind={o.danger ? 'danger' : o.primary ? 'ink' : 'ghost'} onClick={() => a.resolve(o.id)}>{o.label}</Btn>)}</>}>
      {a.body && <p>{a.body}</p>}
    </Dialog>
  );
}
