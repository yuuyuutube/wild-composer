/** Export / works / ask dialogs (custom dialogs only: no confirm / alert). */
import { useState } from 'preact/hooks';
import { Dialog, Segmented, Switch } from '@core/ui/controls';
import { download, useRhythm } from '../app/store';
import { wavSeconds } from '../audio/render';
import { makePlan, drumSource } from '../audio/plan';
import { Icon } from './glyphs';

export function AskDialog() {
  const s = useRhythm();
  const a = s.askReq;
  if (!a) return null;
  return (
    <Dialog open title={a.title} onClose={() => a.resolve(null)}
      actions={<>{a.options.map((o) => <button type="button" class={`btn${o.primary ? ' btn-ink' : ''}${o.danger ? ' btn-danger' : ''}`} onClick={() => a.resolve(o.id)} data-ask={o.id} title={o.hint}>{o.label}</button>)}</>}>
      {a.body && <p>{a.body}</p>}
      {a.options.some((o) => o.hint) && <ul class="ask-hints">{a.options.filter((o) => o.hint).map((o) => <li><b>{o.label}</b>：{o.hint}</li>)}</ul>}
    </Dialog>
  );
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useRhythm();
  const [withMusic, setWithMusic] = useState(false);
  const [repeats, setRepeats] = useState(2);
  const [tail, setTail] = useState<'exact' | 'natural'>('natural');
  const [msg, setMsg] = useState<string[]>([]);
  const p = s.pattern;
  const acc = s.work.accompaniment;
  const plan = makePlan(s.work.tempoBpm, drumSource(p, s.work.voices), withMusic ? acc : null);
  const sec = wavSeconds(s.work.tempoBpm, plan.cycle, { repeats, tail });
  const done = (lines: string[]) => setMsg(lines);
  const back = s.backTool;
  const send = async (tool: '01' | '02' | '04') => {
    const r = await s.sendBack(tool);
    if (!r.opened) {
      for (const f of r.files) download(f.name, f.blob);
      done([`已存成檔案：${r.files.map((f) => f.name).join('、')}`, tool === '04' ? '在 04 按「匯入」打開 .wild-rhythm.json，會變成素材庫裡的一段鼓。' : `在 ${tool} 的「律動 → 我的節奏 → 匯入自己的節奏」打開 .wild-rhythm.json；或匯入 .wild.json（音樂和這段鼓一起）。`]);
    }
  };
  return (
    <Dialog open={open} title="匯出與帶回" onClose={() => { setMsg([]); onClose(); }} wide
      actions={<button type="button" class="btn" onClick={() => { setMsg([]); onClose(); }}>完成</button>}>
      <p class="tool-note">目前這段：「{p.name}」 · {p.lengthTicks / 3840} 小節 · {p.hits.length} 下 · {s.work.tempoBpm} BPM</p>
      <div class="rs-export-grid">
        <section class="rs-export-card" data-export="wrf">
          <h3><Icon name="drum" size={18} />節奏檔（WRF）</h3>
          <p>所有 WILD COMPOSER 工具都讀得懂的節奏：每一下的時間、力度、角色都原樣保存，也包含沒有對齊格子的細節。</p>
          <button type="button" class="btn btn-ink" onClick={() => { const f = s.exportWrf(); download(f.name, f.blob); done([`已匯出 ${f.name}`]); }} data-act="export-wrf">匯出 .wild-rhythm.json</button>
          {s.work.patterns.length > 1 && <button type="button" class="link-btn" onClick={() => { for (const x of s.work.patterns) { const f = s.exportWrf(x); download(f.name, f.blob); } done([`已匯出 ${s.work.patterns.length} 個節奏檔（整個家族）`]); }}>整個家族各存一個</button>}
        </section>
        <section class="rs-export-card" data-export="wav">
          <h3><Icon name="wave" size={18} />聲音檔（WAV）</h3>
          <p>和播放時一樣的聲音（不含節拍器）。</p>
          {acc && <Switch checked={withMusic} label="連音樂一起" hint={withMusic ? '鼓和伴奏混在一起' : '只有鼓'} onChange={setWithMusic} />}
          <Segmented label="繞幾圈" value={repeats} onChange={setRepeats} options={[1, 2, 4, 8].map((n) => ({ value: n, label: `${n} 圈` }))} />
          <Segmented label="結尾" value={tail} onChange={setTail} options={[{ value: 'natural', label: '自然收尾' }, { value: 'exact', label: '剛好可以循環' }]} />
          <button type="button" class="btn btn-ink" disabled={!!s.busy || sec > 360} onClick={() => void s.exportWav({ withMusic, repeats, tail }).then((f) => { download(f.name, f.blob); done([`已匯出 ${f.name}（${f.seconds.toFixed(1)} 秒）`]); }).catch((e: Error) => done([`沒有匯出：${e.message}`]))} data-act="export-wav">
            {s.busy === 'wav' ? '產生中…' : `匯出 WAV（${sec.toFixed(1)} 秒）`}
          </button>
        </section>
        <section class="rs-export-card" data-export="stems">
          <h3><Icon name="layers" size={18} />分軌（.zip）</h3>
          <p>每個聲音各一個 WAV{withMusic && acc ? '，加上音樂一軌' : ''}，同樣的長度、同一個起點，可以在別的軟體重新混音。圈數和結尾照上面的 WAV 設定。</p>
          <p class="tool-note">每一軌都單獨經過同一個限幅器：全部疊回去會很接近完整的 WAV，但大聲的地方不會一模一樣。殘響各軌各自帶著。</p>
          <button type="button" class="btn" disabled={!!s.busy || sec > 360 || !p.hits.length} onClick={() => void s.exportStems({ withMusic, repeats, tail }).then((f) => { download(f.name, f.blob); done([`已匯出 ${f.name}`, `裡面有：${f.files.join('、')}`]); }).catch((e: Error) => done([`沒有匯出：${e.message}`]))} data-act="export-stems">{s.busy === 'wav' ? '產生中…' : '匯出分軌'}</button>
        </section>
        <section class="rs-export-card" data-export="midi">
          <h3><Icon name="piano" size={18} />MIDI 鼓譜</h3>
          <p>第 10 軌的 General MIDI 打擊樂，可以放進別的音樂軟體。</p>
          <button type="button" class="btn" onClick={() => { const f = s.exportMidi(); download(f.name, f.blob); done([`已匯出 ${f.name}`, ...f.notes]); }} data-act="export-midi">匯出 .mid</button>
        </section>
        <section class="rs-export-card" data-export="backup">
          <h3><Icon name="save" size={18} />完整備份</h3>
          <p>整個作品（所有節奏、錄音的原始時間、伴奏、鼓墊設定），只有 03 打得開。</p>
          <button type="button" class="btn" onClick={() => { const f = s.exportBackup(); download(f.name, f.blob); done([`已匯出 ${f.name}`]); }} data-act="export-backup">匯出備份</button>
        </section>
      </div>
      <section class="export-send">
        <h3>帶回去完成你的音樂</h3>
        <p class="tool-note">{back ? `這段節奏是從 ${back} 帶來的：按「帶回 ${back}」只會換掉那邊的鼓${back === '04' ? '（先預覽，你決定才放進去）' : '（可以復原）'}。` : '帶去 01／02 當作品的鼓（另開一首，不會改到原本的作品），或放進 04 的素材庫。'}</p>
        <div class="row-wrap">
          {(['01', '02', '04'] as const).map((t) => <button type="button" class={`btn${back === t ? ' btn-ink' : ''}`} onClick={() => void send(t)} data-send={t}><Icon name="send" size={16} /><span>{back === t ? `帶回 ${t}` : `帶去 ${t}`}</span></button>)}
        </div>
      </section>
      {msg.length > 0 && <div class="rs-export-result" role="status">{msg.map((m) => <p>{m}</p>)}</div>}
    </Dialog>
  );
}

export function WorksDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useRhythm();
  return (
    <Dialog open={open} title="我的節奏作品" onClose={onClose} actions={<><button type="button" class="btn" onClick={() => void s.saveAsNew().then(onClose)}>另存一份</button><button type="button" class="btn btn-ink" onClick={onClose}>關閉</button></>}>
      {!s.works.length && <p>還沒有作品。</p>}
      <ul class="rs-works-list">
        {s.works.map((w) => (
          <li class={`work-row${w.key === s.key ? ' is-current' : ''}`}>
            <button type="button" class="rs-work-open" onClick={() => void s.openKey(w.key).then(onClose)}>
              <b>{w.title}</b><small>{w.bars} 小節 · {w.patterns} 段節奏{w.withMusic ? ' · 有伴奏' : ''} · {new Date(w.updatedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
            </button>
            <button type="button" class="ibtn ibtn-sm" aria-label="刪除" title="刪除" onClick={() => void s.removeWork(w.key)}><Icon name="trash" size={18} /></button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** Tap along to the clicks; the median offset becomes the recording latency (only if you choose it). */
export function CalibrationDialog() {
  const s = useRhythm();
  const c = s.calib;
  if (!c) return null;
  const r = c.result;
  return (
    <Dialog open title="校正延遲" onClose={() => s.closeCalibration(false)}
      actions={<>
        <button type="button" class="btn" onClick={() => s.closeCalibration(false)} data-act="calib-cancel">{r ? '不用' : '取消'}</button>
        {r && <button type="button" class="btn" onClick={() => void s.startCalibration()} data-act="calib-again">再試一次</button>}
        {r?.ok && <button type="button" class="btn btn-ink" onClick={() => s.closeCalibration(true)} data-act="calib-use">用這個（{r.offsetMs} ms）</button>}
      </>}>
      {c.running ? (
        <>
          <p>會響 12 下（100 BPM）。從第三下開始，跟著聲音敲：按下面的大按鈕、空白鍵、任何鍵或鼓墊都可以。</p>
          <button type="button" class="calib-tap" onPointerDown={(e) => { e.preventDefault(); s.calibTap(); }} data-act="calib-tap">敲 <small>{c.taps.length} 下</small></button>
        </>
      ) : r && (
        <div role="status" data-calib-result>
          {r.ok ? <p>你的敲擊平均比聽到的聲音晚 <b>{r.offsetMs} ms</b>（每一下差大約 ±{r.spreadMs} ms，用了 {r.used} 下）。</p> : <p>沒有量出來：{r.why}。</p>}
          <p class="tool-note">這是你在這台裝置上「聽到聲音 → 按下去」的時間差（含輸出延遲和反應），不是硬體的完整延遲，也不代表沒有延遲。用了以後只影響之後的錄音，每次錄音都還留著原本敲的時間。</p>
        </div>
      )}
    </Dialog>
  );
}
