import { useMemo, useRef, useState } from 'preact/hooks';
import { complete, nextStep, type Piece, choose } from '../state/piece';
import { STEPS, type Step } from '../music/types';
import { matOf, SCENE_NAMES } from '../music/lib';
import { INKS } from '../scene/ink';
import { removePiece, savePiece } from '../storage/db';
import * as X from '../export/exports';
import { Dialog, Icon } from './bits';
import { Notes } from './art';

export function save(name: string, mime: string, data: BlobPart) { const u = URL.createObjectURL(new Blob([data], { type: mime })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
const give = (f: X.ExportFile) => save(f.name, f.mime, (f.bytes ?? f.text) as BlobPart);

export function LaterDialog({ step, names, piece, id, visiting, onKeep, onClear, onClose }: { step: Step; names: Record<Step, string>; piece: Piece; id: string; visiting: boolean; onKeep: () => void; onClear: () => void; onClose: () => void }) {
  const later = STEPS.slice(STEPS.indexOf(step) + 1).filter((s) => piece.picks[s]);
  const lost = useMemo(() => { const p = choose(piece, step, id, 'keep'); return later.filter((s) => !p.picks[s]); }, []);
  const stay = later.filter((s) => !lost.includes(s));
  return (
    <Dialog title={`換成「${matOf(piece.scene, step, id).name}」`} onClose={onClose}>
      <p>後面已經選好：{later.map((s) => names[s]).join('、')}。</p>
      <div class="two">
        <button class="choice" data-first onClick={onKeep}><b>沿用後面的選擇</b><small>{stay.length ? `${stay.map((s) => names[s]).join('、')}會配合新的${names[step]}重新產生。` : ''}{lost.length ? `${lost.map((s) => names[s]).join('、')}不合，需要重選。` : ''}</small></button>
        <button class="choice" onClick={onClear}><b>後面重新選</b><small>從下一步開始，看新的候選。</small></button>
      </div>
      {complete(piece) && <p class="quiet">{visiting ? '改過的會存成你的作品。' : '原本的作品會保留，改過的另存一份。'}</p>}
    </Dialog>
  );
}

/** Only when the browser neither shares nor copies: the address itself, already selected. */
export function LinkDialog({ link, onClose }: { link: string; onClose: () => void }) {
  return <Dialog title="分享" onClose={onClose}><p>長按或複製這個連結。</p><input class="address" data-first readOnly value={link} aria-label="連結" onFocus={(e) => (e.target as HTMLInputElement).select()} /></Dialog>;
}
export function BrokenLink({ why, onClose }: { why: 'broken' | 'newer'; onClose: () => void }) {
  return <Dialog title="連結打不開" onClose={onClose}><p>{why === 'newer' ? '這首是用比較新的版本做的。過十分鐘再打開一次連結。' : '可能少複製了一段。請對方再傳一次。'}</p></Dialog>;
}

const day = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export function WorksDialog({ works, current, onOpen, onClose, onChange, onGone, say }: { works: Piece[]; current?: string; onOpen: (p: Piece) => void; onClose: () => void; onChange: () => Promise<void>; onGone: (id: string) => void; say: (t: string) => void }) {
  const [ask, setAsk] = useState<string | null>(null), [bad, setBad] = useState<string | null>(null), file = useRef<HTMLInputElement>(null);
  const take = async (f?: File) => {
    if (!f) return; setBad(null);
    if (f.size > X.MAX_BACKUP_BYTES) { setBad('檔案太大，沒有匯入。'); return; }
    const r = X.readLiteBackup(await f.text().catch(() => ''));
    if (!r.ok) { setBad(r.error); return; }
    try { for (const p of r.pieces) await savePiece(p); await onChange(); say(`匯入 ${r.pieces.length} 首，都是另外的副本。`); } catch { setBad('瀏覽器空間不足，沒有存進去。'); }
  };
  return (
    <Dialog title="作品" onClose={onClose} wide>
      {works.length === 0 ? <p>還沒有作品。</p> : (
        <ul class="works">{works.map((w) => (
          <li key={w.id} class={w.id === current ? 'now' : ''} style={{ '--hot': INKS[w.scene].accent, '--paper2': INKS[w.scene].paper }}>
            {ask === w.id ? <div class="sure"><span>刪除「{w.title}」？刪除後無法復原。</span><button class="line" onClick={() => setAsk(null)}>取消</button><button class="main" data-first onClick={async () => { await removePiece(w.id); setAsk(null); onGone(w.id); await onChange(); }}>刪除</button></div> : <>
              <button class="work" onClick={() => onOpen(w)}><span class="pic">{w.music ? <Notes step="melody" pv={{ music: w.music.slice(1, 3), bpm: w.bpm, key: w.key }} /> : null}</span><span><b>{w.title || '未命名'}</b><small>{SCENE_NAMES[w.scene]}・{complete(w) ? '完成' : `選到第 ${STEPS.indexOf(nextStep(w)!) + 1} 步`}・{day(w.updatedAt)}</small></span></button>
              <button class="round" aria-label={`刪除 ${w.title}`} onClick={() => setAsk(w.id)}><Icon name="trash" size={19} /></button></>}
          </li>))}</ul>)}
      {bad && <p class="bad" role="alert">{bad}</p>}
      <div class="row"><button class="line" onClick={() => file.current?.click()}><Icon name="upload" size={18} />匯入備份</button><button class="line" disabled={!works.length} onClick={() => give(X.exportBackup(works))}><Icon name="download" size={18} />下載全部備份</button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const t = e.target as HTMLInputElement; void take(t.files?.[0]); t.value = ''; }} />
      <p class="quiet">作品存在這個瀏覽器裡。換裝置或清除瀏覽資料前，請先下載備份。</p>
    </Dialog>
  );
}

export function ExportDialog({ piece, onClose, say }: { piece: Piece; onClose: () => void; say: (t: string) => void }) {
  const [wav, setWav] = useState<number | null>(null), stop = useRef<AbortController | null>(null), notes = useMemo(() => X.notices(piece), [piece]), [more, setMore] = useState(false);
  const make = async () => {
    if (wav !== null) { stop.current?.abort(); return; }
    const a = (stop.current = new AbortController()); setWav(0);
    try { give(await X.exportWav(piece, { onProgress: setWav, signal: a.signal })); } catch { if (!a.signal.aborted) say('音檔沒有做成，請再試一次。'); } finally { setWav(null); }
  };
  const row = (name: string, use: string, f: () => void, k?: string) => <button class="file" key={name} data-file={k} onClick={f}><b>{name}</b><small>{use}</small><Icon name="download" size={19} /></button>;
  const safe = (f: () => X.ExportFile) => () => { try { give(f()); } catch (e) { console.error(e); say('這個檔案沒有做成，請再試一次。'); } };
  return (
    <Dialog title="匯出" onClose={() => { stop.current?.abort(); onClose(); }} wide>
      <div class="files">
        <button class="file" data-file="wav" data-first onClick={make}><b>{wav === null ? '音檔' : '取消'}</b><small>{wav === null ? 'WAV，整首' : `製作中 ${Math.round(wav * 100)}%`}</small><Icon name={wav === null ? 'download' : 'close'} size={19} />{wav !== null && <span class="bar2" style={{ width: `${wav * 100}%` }} />}</button>
        {row('封面', 'SVG 圖片', safe(() => X.exportCover(piece)), 'cover')}
        {row('完整備份', '之後可以匯入這裡繼續改', safe(() => X.exportBackup([piece])), 'backup')}
      </div>
      <h3>到其他工具繼續編輯</h3>
      <div class="files">
        {row('主旋律', '01 MELODY PAINT、05 MELODY GARDEN', safe(() => X.exportMelody(piece)), 'melody')}
        {row('第二段旋律', '01 MELODY PAINT、05 MELODY GARDEN', safe(() => X.exportSecond(piece)), 'second')}
        {row('和聲', '02 CHORD PALETTE', safe(() => X.exportHarmony(piece)), 'harmony')}
        {row('節奏', '03 RHYTHM STAMP', safe(() => X.exportRhythm(piece)), 'rhythm')}
        {row('整首編排', '04 MUSIC COLLAGE', safe(() => X.exportCollage(piece)), 'collage')}
      </div>
      {notes.length > 0 && <><button class="text more" aria-expanded={more} onClick={() => setMore(!more)}>打開檔案前要知道的事</button>{more && <ul class="quiet">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}</>}
    </Dialog>
  );
}
