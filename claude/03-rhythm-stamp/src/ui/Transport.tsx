/** Transport + recording + compare (PARALLEL GROOVES) + the candidate A/B bar. One clock for all of it. */
import { Segmented, Switch } from '@core/ui/controls';
import { METRONOME_SOUNDS } from '@core/domain/grooves';
import { GRID_NAMES, type GridId, type VelocityMode } from '../model/types';
import { PAD_CODES } from '../model/kits';
import { useRhythm } from '../app/store';
import { IBtn, Icon } from './glyphs';
import { useState } from 'preact/hooks';
import { Panel } from '@core/ui/controls';

export function TransportBar() {
  const s = useRhythm();
  const st = s.work.settings;
  const [opts, setOpts] = useState(false);
  return (
    <div class="rs-transport" role="toolbar" aria-label="播放與錄音">
      <button type="button" class={`rs-play-btn${s.playing ? ' is-on' : ''}`} onClick={() => void s.togglePlay()} aria-label={s.playing ? '停止' : '播放'} title={s.playing ? '停止（空白鍵）' : '播放（空白鍵）'} data-act="play">
        <Icon name={s.playing ? 'stop' : 'play'} size={26} />
      </button>
      <button type="button" class={`rec-btn${s.recording ? ' is-on' : ''}`} onClick={() => void s.toggleRecord()} aria-label={s.recording ? '停止錄音' : '錄音'} title={s.recording ? '停止錄音（Enter）' : `錄音（Enter）${s.recReplace ? '：只重錄一個聲音' : ''}`} data-act="record">
        <span class="rec-dot" /><span>{s.recording ? '錄音中' : '錄音'}</span>
      </button>
      <IBtn icon="panic" label="全部停止（所有聲音）" onClick={() => s.panic()} data="panic" />
      <span class="tb-sep" />
      <div class="tempo-box" aria-label="速度">
        <IBtn icon="minus" label="慢一點" size="sm" onClick={() => s.setTempo(s.work.tempoBpm - 2)} />
        <span class="tempo-val" data-tempo>{s.work.tempoBpm}<small>BPM</small></span>
        <IBtn icon="plus" label="快一點" size="sm" onClick={() => s.setTempo(s.work.tempoBpm + 2)} />
      </div>
      <IBtn icon="metronome" label={`節拍器：${st.metronome === 'off' ? '關' : '開'}`} pressed={st.metronome !== 'off'} active={st.metronome !== 'off'} onClick={() => s.setSettings({ metronome: st.metronome === 'off' ? 'wood' : 'off' })} data="metronome" />
      <button type="button" data-panel-toggle class="ibtn ibtn-md" aria-label="錄音設定" title="錄音設定" onClick={() => setOpts(!opts)} aria-expanded={opts}><Icon name="more" /></button>
      <Panel open={opts} onClose={() => setOpts(false)} title="錄音與演奏" class="panel-rec">
        <Switch checked={st.countIn} label="先數一小節" hint="錄音前先響四下" onChange={(v) => s.setSettings({ countIn: v })} />
        <Switch checked={st.loopRecord} label="循環錄音" hint="每繞一圈存成一次，可以一層一層疊上去；關掉就只錄一圈" onChange={(v) => s.setSettings({ loopRecord: v })} />
        <Segmented label="節拍器聲音" value={st.metronome} onChange={(v) => s.setSettings({ metronome: v })} options={[{ value: 'off', label: '關' }, ...METRONOME_SOUNDS.map((m) => ({ value: m.id, label: m.name }))]} />
        <Segmented label="力度" value={st.velocity} onChange={(v: VelocityMode) => s.setSettings({ velocity: v })} options={[{ value: 'soft', label: '輕' }, { value: 'mid', label: '中' }, { value: 'strong', label: '重' }]} />
        <p class="panel-note">按住 Shift 敲是重音、按住 Option／Alt 是輕；用觸控筆時照壓力。</p>
        <Switch checked={st.roll} label="按住連打" hint="按住鼓墊會照格子一直敲（預設關）" onChange={(v) => s.setSettings({ roll: v })} />
        <Switch checked={st.keys} label="用鍵盤敲" hint={s.keyCodes.map((_, i) => s.keyLabel(i)).join(' ').replace(/(\S+ \S+ \S+ \S+) /g, '$1 / ')} onChange={(v) => s.setSettings({ keys: v })} />
        {st.keys && (
          <div class="row-wrap">
            <button type="button" class="pill" onClick={() => { setOpts(false); s.startRemap(); }} data-act="remap">改鍵位</button>
            {s.remapAt === null && s.keyCodes.join() !== PAD_CODES.join() && <button type="button" class="pill" onClick={() => s.resetKeys()} data-act="remap-reset">回到 1234／QWER</button>}
          </div>
        )}
        <h4 class="panel-h">即興與延遲</h4>
        <Switch checked={s.jam} label="即興模式" hint="播放時先暫存最近幾小節你敲的鼓墊，按「剛剛那段我要」再存下來（只在這個頁面，不錄麥克風）" onChange={(v) => s.setJam(v)} />
        {s.jam && <Segmented label="暫存幾小節" value={st.lookback} onChange={(v: 1 | 2 | 4 | 8) => s.setSettings({ lookback: v })} options={([1, 2, 4, 8] as const).map((n) => ({ value: n, label: `${n} 小節` }))} />}
        <div class="row-wrap">
          <button type="button" class="pill" onClick={() => { setOpts(false); void s.startCalibration(); }} data-act="calibrate"><Icon name="clock" size={14} />校正延遲</button>
        </div>
        {s.settings.latencyMs ? <Switch checked={!!s.settings.latencyOn} label={`錄音時提早 ${s.settings.latencyMs} ms`} hint="這台裝置的設定，用在之後的錄音；每次錄音也留著原本敲的時間" onChange={(v) => s.setPref({ latencyOn: v })} /> : <p class="panel-note">還沒有校正過：錄音照你按下的時間。</p>}
        <h4 class="panel-h">外接鼓墊</h4>
        <Hardware />
      </Panel>
      <span class="tb-sep" />
      <Segmented label="聽什麼" class="seg-listen" value={s.listen} onChange={(v) => s.setListen(v)} options={[{ value: 'both', label: '鼓＋音樂' }, { value: 'drums', label: '只聽鼓' }, { value: 'music', label: '只聽音樂' }]} />
      <Compare />
      <span class="tb-grow" />
      <span class={`rs-save-state is-${s.saveState}`} title={s.saveError || undefined}>{s.saveState === 'saving' ? '儲存中' : s.saveState === 'error' ? '沒有存到' : '已存在這台裝置'}</span>
    </div>
  );
}

function Compare() {
  const s = useRhythm();
  const a = s.work.accompaniment;
  const fam = s.work.patterns;
  if (!a?.groove && fam.length < 2) return null;
  const d = s.drums;
  return (
    <div class="compare" role="radiogroup" aria-label="比較：聽哪一組鼓">
      <span class="compare-label">比較</span>
      <button type="button" role="radio" aria-checked={d.kind === 'mine'} class={`rs-chip${d.kind === 'mine' ? ' is-on' : ''}`} onClick={() => s.pickDrums({ kind: 'mine' })} data-drums="mine">我的</button>
      {a?.groove && <button type="button" role="radio" aria-checked={d.kind === 'orig'} class={`rs-chip${d.kind === 'orig' ? ' is-on' : ''}`} onClick={() => s.pickDrums({ kind: 'orig' })} data-drums="orig">原本的鼓</button>}
      {fam.filter((p) => p.id !== s.work.activeId).slice(0, 5).map((p) => <button type="button" role="radio" aria-checked={d.kind === 'pattern' && d.id === p.id} class={`rs-chip${d.kind === 'pattern' && d.id === p.id ? ' is-on' : ''}`} onClick={() => s.pickDrums({ kind: 'pattern', id: p.id })} data-drums={p.id}>{p.name}</button>)}
    </div>
  );
}

/** Editing toolbar over the canvas: tool, grid, length, selection actions. */
export function EditBar() {
  const s = useRhythm();
  const p = s.pattern;
  const n = s.sel.size;
  const grids: GridId[] = ['8', '16', '8t', '16t', '32', 'free'];
  return (
    <div class="editbar" role="toolbar" aria-label="編輯">
      <Segmented label="工具" value={s.tool} onChange={(v) => { s.tool = v; s.emit(); }} options={[{ value: 'draw', label: '畫筆', icon: 'pencil' }, { value: 'select', label: '選取', icon: 'select' }]} />
      <Segmented label="格子" class="seg-grid" value={s.work.settings.grid} onChange={(v: GridId) => s.setSettings({ grid: v })} options={grids.map((g) => ({ value: g, label: GRID_NAMES[g] }))} />
      <Segmented label="長度" value={p.lengthTicks / 3840} onChange={(v: number) => s.setBars(v)} options={[1, 2, 4, 8].map((b) => ({ value: b, label: `${b} 小節` }))} />
      <IBtn icon="minus" label="縮小" size="sm" disabled={s.zoom <= 0.5} onClick={() => { s.zoom = Math.max(0.5, s.zoom / 1.25); s.emit(); }} />
      <IBtn icon="plus" label="放大" size="sm" disabled={s.zoom >= 4} onClick={() => { s.zoom = Math.min(4, s.zoom * 1.25); s.emit(); }} />
      <span class="tb-grow" />
      <IBtn icon="undo" label={s.canUndo ? `復原：${s.undoLabel}` : '復原'} disabled={!s.canUndo && !s.candidate} onClick={() => s.undo()} data="undo" />
      <IBtn icon="redo" label={s.canRedo ? `重做：${s.redoLabel}` : '重做'} disabled={!s.canRedo} onClick={() => s.redo()} data="redo" />
      {n > 0 && (
        <div class="rs-selbar" data-selbar>
          <span class="rs-selbar-label">選了 {n} 下</span>
          <IBtn icon="accent" label="重音" size="sm" onClick={() => s.accentSel()} data="accent" />
          <IBtn icon="mute" label="靜音／取消" size="sm" onClick={() => s.muteSel()} data="mute-sel" />
          <IBtn icon="lock" label="鎖定／解除" size="sm" onClick={() => s.lockSel()} data="lock-sel" />
          <IBtn icon="rewind" label="回到原本敲的時間" size="sm" onClick={() => s.restoreSel()} />
          <IBtn icon="copy" label="複製" size="sm" onClick={() => s.copySel()} data="copy" />
          <IBtn icon="paste" label={`貼到第 ${s.cursorBar + 1} 小節`} size="sm" disabled={!s.clip} onClick={() => s.paste()} data="paste" />
          <IBtn icon="trash" label="刪掉" size="sm" onClick={() => s.deleteSel()} data="delete-sel" />
        </div>
      )}
    </div>
  );
}

export function CandidateBar() {
  const s = useRhythm();
  const c = s.candidate;
  if (!c) return null;
  const o = c.options[c.index];
  return (
    <div class="rs-candbar" role="region" aria-label="候選" data-candidate={c.kind}>
      <div class="rs-candbar-head">
        <b>{c.title}</b>
        <div class="ab" role="radiogroup" aria-label="A 或 B">
          <button type="button" role="radio" aria-checked={c.listen === 'A'} class={`ab-btn${c.listen === 'A' ? ' is-on' : ''}`} onClick={() => s.setCandListen('A')} data-ab="A">A 原本</button>
          <button type="button" role="radio" aria-checked={c.listen === 'B'} class={`ab-btn${c.listen === 'B' ? ' is-on' : ''}`} onClick={() => s.setCandListen('B')} data-ab="B">B {o?.label ?? ''}</button>
        </div>
        {!s.playing && <IBtn icon="play" label="播放來聽" size="sm" onClick={() => void s.play()} />}
      </div>
      {c.options.length > 1 && (
        <div class="cand-opts" role="radiogroup" aria-label="選項">
          {c.options.map((x, i) => <button type="button" role="radio" aria-checked={i === c.index} class={`rs-chip${i === c.index ? ' is-on' : ''}`} onClick={() => s.pickOption(i)} data-opt={x.id}>{x.label}</button>)}
        </div>
      )}
      {o?.note && <p class="rs-candbar-note">{o.note}</p>}
      {s.candStale && <p class="rs-candbar-note warn">換了一段節奏，這個候選不適用了。</p>}
      <div class="rs-candbar-actions">
        <button type="button" class="btn" onClick={() => s.cancelCandidate()} data-act="cand-no">不要</button>
        <button type="button" class="btn btn-ink" disabled={s.candStale} onClick={() => s.acceptCandidate()} data-act="cand-yes"><Icon name="check" size={18} /><span>{c.kind === 'stamp' ? `${o?.label ?? '蓋上'}` : '採用 B'}</span></button>
      </div>
    </div>
  );
}

/** MIDI / Gamepad: only when the browser and a device support it, only after you press 連接. */
function Hardware() {
  const s = useRhythm();
  const h = s.hw.status;
  const pads = [...s.work.voices].filter((v) => v.pad >= 0).sort((a, b) => a.pad - b.pad);
  const learned = Object.keys(s.settings.midiMap ?? {}).length;
  return (
    <div class="hw" data-hw>
      {h.midi === 'unsupported'
        ? <p class="panel-note">這個瀏覽器沒有 Web MIDI（Chrome、Edge 有）。</p>
        : (
          <div class="row-wrap">
            <button type="button" class="pill" disabled={h.midi === 'asking' || h.midi === 'on'} onClick={() => void s.hw.connectMidi()} data-act="midi-connect"><Icon name="piano" size={14} />{h.midi === 'on' ? 'MIDI 已連接' : h.midi === 'asking' ? '等瀏覽器允許…' : '連接 MIDI 裝置'}</button>
            {h.midi === 'denied' && <span class="panel-note">瀏覽器沒有允許，或沒有裝置。</span>}
          </div>
        )}
      {h.midi === 'on' && <p class="panel-note" data-midi-devices>{h.midiDevices.length ? `裝置：${h.midiDevices.join('、')}。` : '還沒有偵測到裝置：插上後會自動出現。'}預設照 General MIDI 鼓的音符（大鼓 36、小鼓 38、閉合鈸 42…），力度照裝置送來的。</p>}
      {h.midi === 'on' && (
        <>
          <p class="panel-note">{h.learnPad !== null ? `敲一下裝置上要給「${pads[h.learnPad]?.name ?? ''}」的鍵` : '要換對應：先點一個鼓墊名字，再敲裝置上的鍵。'}</p>
          <div class="row-wrap">
            {pads.map((v) => <button type="button" class={`rs-chip${h.learnPad === v.pad ? ' is-on' : ''}`} onClick={() => s.hw.startLearn(h.learnPad === v.pad ? null : v.pad)} data-learn={v.pad}>{v.name}</button>)}
          </div>
          {learned > 0 && <button type="button" class="link-btn" onClick={() => s.setPref({ midiMap: undefined })}>清掉 {learned} 個自己教的鍵</button>}
        </>
      )}
      <p class="panel-note"><Icon name="gamepad" size={14} />{h.gamepads.length ? `遊戲手把：${h.gamepads.join('、')}（按鈕 1–16 對應鼓墊 1–16）` : '接上遊戲手把後按任一個鈕，就會出現在這裡。'}</p>
    </div>
  );
}
