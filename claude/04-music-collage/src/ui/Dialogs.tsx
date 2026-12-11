/** Custom dialogs: questions (never native confirm), works & versions, export, send to 01 / 02. */
import { useEffect, useState } from 'preact/hooks';
import { Dialog } from '@core/ui/controls';
import { collage, download, useCollage, type PlayScope } from '../app/store';
import type { VersionRecord } from '../app/db';
import { spanOf } from '../model/song';
import { BAR, MAX_TO_01 } from '../model/types';
import { Icon } from './icons';
import { RoleDot } from './util';

export function AskDialog() {
  const s = useCollage();
  const q = s.askReq;
  if (!q) return null;
  return (
    <Dialog open title={q.title} onClose={() => q.resolve(null)}>
      {q.body && <p class="dlg-text">{q.body}</p>}
      <div class="ask-opts">
        {q.options.map((o) => (
          <button type="button" class={`ask-opt${o.primary ? ' is-primary' : ''}${o.danger ? ' is-danger' : ''}`} onClick={() => q.resolve(o.id)} data-ask={o.id} data-autofocus={o.primary ? '' : undefined}>
            <span class="ask-label">{o.label}</span>
            {o.hint && <span class="ask-hint">{o.hint}</span>}
          </button>
        ))}
      </div>
    </Dialog>
  );
}

export function WorksDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useCollage();
  const [versions, setVersions] = useState<VersionRecord[]>([]);
  useEffect(() => { if (open) void collage.listVersions().then(setVersions).catch(() => setVersions([])); }, [open, s.key]);
  return (
    <Dialog open={open} title="作品" onClose={onClose} wide actions={<button type="button" class="btn" onClick={onClose}>關閉</button>}>
      <div class="tool-acts">
        <button type="button" class="btn btn-ink" onClick={() => { void collage.newSongNow(); onClose(); }} data-act="new-song"><Icon name="plus" size={18} /><span>新作品</span></button>
        <button type="button" class="btn" onClick={() => void collage.saveAsNew()} data-act="save-as"><Icon name="copy" size={18} /><span>另存成新作品</span></button>
        <button type="button" class="btn" onClick={() => void collage.saveVersion().then(() => collage.listVersions().then(setVersions))} data-act="save-version-dlg"><Icon name="save" size={18} /><span>另存版本</span></button>
      </div>
      <ul class="works">
        {s.songs.map((w) => (
          <li class={`work${w.key === s.key ? ' is-current' : ''}`}>
            <button type="button" class="work-open" onClick={() => { void collage.openSong(w.key); onClose(); }} disabled={w.key === s.key}>
              <span class="work-title">{w.title}</span>
              <span class="work-meta">{w.bars} 小節・{new Date(w.updatedAt).toLocaleString('zh-TW', { hour12: false })}</span>
            </button>
            <button type="button" class="ibtn ibtn-sm" aria-label={`刪除「${w.title}」`} title="刪除" onClick={() => void collage.removeSong(w.key)}><Icon name="trash" size={18} /></button>
          </li>
        ))}
        {!s.songs.length && <li class="lib-empty">還沒有存過作品。</li>}
      </ul>
      {versions.length > 0 && (
        <>
          <h3 class="tool-h">這首的版本</h3>
          <ul class="works">
            {versions.map((v) => (
              <li class="work">
                <button type="button" class="work-open" onClick={() => { void collage.openVersion(v); onClose(); }}>
                  <span class="work-title">{v.label}</span>
                  <span class="work-meta">打開成一首新作品（不會蓋掉現在的）</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p class="dlg-note">作品存在這台裝置的瀏覽器裡。清除瀏覽器資料會一起清掉：重要的作品請用「匯出 → 完整備份」。</p>
    </Dialog>
  );
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useCollage();
  const [scope, setScope] = useState<PlayScope>('song');
  const [msg, setMsg] = useState<string[]>([]);
  const canSec = !!s.sel.sectionId;
  const canSel = s.sel.clipIds.length > 0;
  const tail = s.song.tail;
  const wav = async () => {
    const r = await collage.renderWav(scope, tail);
    if (!r) return;
    download(r.name, r.blob);
    setMsg([`WAV：${r.seconds.toFixed(1)} 秒，最大音量 ${(20 * Math.log10(Math.max(1e-6, r.peak))).toFixed(1)} dBFS${r.peak > 0.99 ? '（有削波，建議把主音量調小）' : ''}`]);
  };
  const stems = async () => {
    const r = await collage.renderStems(scope, tail);
    if (!r) return;
    r.forEach((f, i) => setTimeout(() => download(f.name, f.blob), i * 400));
    setMsg([`分軌 WAV：${r.length} 個檔（${r.map((f) => f.lane).join('、')}），長度相同，可以在其他軟體對齊疊回去。`, '每軌都經過同一個房間與主音量保護，疊起來會很接近整首，但不保證完全相同。']);
  };
  return (
    <Dialog open={open} title="匯出" onClose={onClose} wide actions={<button type="button" class="btn" onClick={onClose}>關閉</button>}>
      <div class="seg" role="radiogroup" aria-label="範圍">
        {([['song', '整首', true], ['section', '選中的段落', canSec], ['selection', '選中的片段', canSel]] as const).map(([id, name, ok]) => (
          <button type="button" role="radio" aria-checked={scope === id} class={`seg-btn${scope === id ? ' is-active' : ''}`} disabled={!ok} onClick={() => setScope(id)}>{name}</button>
        ))}
      </div>
      <p class="dlg-note">結尾：{tail === 'natural' ? '讓聲音自然消失（最多多 6 秒）' : '剛好停在最後一拍'}（在「樂手」分頁可以改）。</p>
      <div class="export-grid">
        <button type="button" class="export-card" disabled={!!s.busy} onClick={() => void wav()} data-export="wav">
          <Icon name="wave" size={22} /><span class="ex-name">{s.busy ?? 'WAV 聲音檔'}</span><span class="ex-hint">聽到的就是輸出的：鼓、轉場、音量都在</span>
        </button>
        <button type="button" class="export-card" disabled={!!s.busy} onClick={() => void stems()} data-export="stems">
          <Icon name="layers" size={22} /><span class="ex-name">分軌 WAV</span><span class="ex-hint">每位樂手一個檔，起點、長度、結尾都和整首一樣</span>
        </button>
        <button type="button" class="export-card" onClick={() => { const r = collage.exportWmfFiles(scope); r.files.forEach((f, i) => setTimeout(() => download(f.name, f.blob), i * 300)); setMsg(r.notes); }} data-export="wmf">
          <Icon name="download" size={22} /><span class="ex-name">WMF（.wild.json）</span><span class="ex-hint">01、02 和另一軌都能開；鼓和效果不在共通格式裡</span>
        </button>
        <button type="button" class="export-card" onClick={() => { const r = collage.exportMidiFile(scope, true); download(r.name, r.blob); setMsg(r.notes); }} data-export="midi">
          <Icon name="chords" size={22} /><span class="ex-name">MIDI</span><span class="ex-hint">給其他音樂軟體；鼓在第 10 軌</span>
        </button>
        <button type="button" class="export-card" onClick={() => void collage.exportBackupFile().then((f) => { download(f.name, f.blob); setMsg(['完整備份：素材、編排、鼓點、轉場、版本都在裡面。用「匯入」還原會另開一首。']); })} data-export="backup">
          <Icon name="save" size={22} /><span class="ex-name">完整備份</span><span class="ex-hint">本工具專用，可以完整還原</span>
        </button>
      </div>
      {msg.length > 0 && <ul class="dlg-msgs" role="status">{msg.map((m) => <li>{m}</li>)}</ul>}
    </Dialog>
  );
}

/** Choose the players (and for 01, an 8-bar window) to send; nothing in 04 changes. */
export function SendDialog({ tool, onClose }: { tool: '01' | '02' | '05' | null; onClose: () => void }) {
  const s = useCollage();
  const secId = s.sel.sectionId;
  const sp = secId ? spanOf(s.song, secId) : null;
  const [lanes, setLanes] = useState<string[]>([]);
  const [win, setWin] = useState(0);
  useEffect(() => { if (tool && secId) { setLanes(collage.defaultSendLanes(tool, secId)); setWin(0); } }, [tool, secId]);
  if (!tool || !secId || !sp) return null;
  const sec = s.song.sections.find((x) => x.id === secId)!;
  const len = sp.end - sp.start;
  const maxLen = tool !== '02' ? MAX_TO_01 : len;
  const windows = Math.max(1, Math.ceil(len / maxLen));
  const a = sp.start + win * maxLen;
  const b = Math.min(sp.end, a + maxLen);
  const used = new Set(s.song.clips.filter((c) => c.sectionId === secId).map((c) => c.laneId));
  const choices = s.song.lanes.filter((l) => used.has(l.id) && l.role !== 'drums');
  const go = async () => {
    const r = await collage.sendTo(tool, secId, lanes, { a, b });
    if (r && !r.opened && r.file) {
      download(r.file.name, r.file.blob);
      collage.say(`已存成 ${r.file.name}：在 ${tool} 匯入它，${tool === '01' ? '畫好旋律' : tool === '05' ? '育種好旋律' : '換好和聲'}後按「帶回 04」，或匯出檔案再回到這裡匯入`, 'info', 9000);
    }
    onClose();
  };
  return (
    <Dialog open title={tool === '01' ? `把「${sec.title}」帶去 01 畫旋律` : tool === '05' ? `把「${sec.title}」帶去 05 育種旋律` : `把「${sec.title}」帶去 02 換和聲`} onClose={onClose}
      actions={<><button type="button" class="btn" onClick={onClose}>取消</button><button type="button" class="btn btn-ink" disabled={!lanes.length} onClick={() => void go()} data-act="send-go"><Icon name="send" size={18} /><span>帶過去</span></button></>}>
      <p class="dlg-text">{tool === '05' ? '帶過去的旋律在 05 變成一顆種子，其他樂手變成它生長的世界。在 05 育種、親手改好後，按「帶去 04」就會問你要怎麼放回這一段。' : tool === '01' ? '帶過去的樂手會在 01 變成鎖住的伴奏，你在上面畫旋律。畫好按「帶回 04」，只有新畫的旋律會回來。' : '帶過去的旋律在 02 配上新的和聲。按「帶回 04」時，只會換掉這一段的和聲和低音。'}</p>
      <h3 class="tool-h">要帶哪些樂手</h3>
      <div class="send-lanes">
        {choices.map((l) => (
          <button type="button" class={`part-chip${lanes.includes(l.id) ? ' is-on' : ''}`} aria-pressed={lanes.includes(l.id)} onClick={() => setLanes((x) => (x.includes(l.id) ? x.filter((y) => y !== l.id) : [...x, l.id]))} data-send-lane={l.id}>
            <RoleDot role={l.role} /><span>{l.name}</span>
          </button>
        ))}
      </div>
      {windows > 1 && (
        <>
          <h3 class="tool-h">01 一次最多 16 小節：選一段</h3>
          <div class="seg" role="radiogroup" aria-label="範圍">
            {Array.from({ length: windows }, (_, i) => (
              <button type="button" role="radio" aria-checked={win === i} class={`seg-btn${win === i ? ' is-active' : ''}`} onClick={() => setWin(i)}>第 {i * 8 + 1}–{Math.min(len / BAR, i * 8 + 8)} 小節</button>
            ))}
          </div>
        </>
      )}
      <p class="dlg-note">鼓不會帶過去（共通格式沒有鼓）。04 裡的作品不會改變。</p>
    </Dialog>
  );
}
