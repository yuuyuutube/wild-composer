/** Works, import, export, save-swatch and confirm dialogs (custom; no native dialogs). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Dialog, IconButton, Segmented, Switch, TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { ExportGlyph } from '@core/ui/artGlyphs';
import type { Project } from '@core/domain/types';
import type { ImportResult } from '@core/storage/wmf';
import { harmonyOf } from '@core/harmony/model';
import { download, palette, usePalette } from '../app/palette';
import { sendTo01, sendTo05 } from '../app/handoff';
import { ChordGlyph } from './glyphs';

export function ConfirmDialog() {
  const s = usePalette();
  const c = s.confirmReq;
  return (
    <Dialog open={!!c} title={c?.title ?? ''} onClose={() => c?.resolve(false)} actions={c ? <>
      <button type="button" class="pill" onClick={() => c.resolve(false)}>取消</button>
      <button type="button" class={`pill pill-solid${c.danger ? ' pill-danger' : ''}`} onClick={() => c.resolve(true)}>{c.confirm}</button>
    </> : undefined}>
      <p>{c?.body}</p>
    </Dialog>
  );
}

const SWATCH_COLORS = ['#F2C14E', '#E8B37A', '#D9A9A0', '#C46BA8', '#A88FB0', '#9C8FD6', '#7F9BB5', '#3F6E9E', '#9FD3D6', '#7FA38C', '#B9D98B', '#8A3B3B', '#5E8C8A', '#8C8577'];

export function SaveSwatchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = usePalette();
  const r = s.selected;
  const [name, setName] = useState('');
  const [color, setColor] = useState(SWATCH_COLORS[0]);
  const [mode, setMode] = useState<'template' | 'fixed'>('template');
  useEffect(() => { if (open && r) { setName(`${r.swatch.name}${r.custom ? '・調過' : ''}`); setColor(r.swatch.color); } }, [open]);
  if (!r) return null;
  return (
    <Dialog open={open} title="收藏成我的色票" onClose={onClose} actions={<>
      <button type="button" class="pill" onClick={onClose}>取消</button>
      <button type="button" class="pill pill-solid" onClick={() => { void s.saveSwatch(name, color, mode); onClose(); }}>收藏</button>
    </>}>
      <div class="save-sw">
        <span class="save-sw-chip" style={{ background: color }}><ChordGlyph upper={r.upper} bass={r.bass} w={48} h={48} /></span>
        <TextField value={name} label="色票名稱" maxLength={24} onCommit={setName} autoFocus />
      </div>
      <div class="color-row" role="radiogroup" aria-label="顏色">
        {SWATCH_COLORS.map((c) => <button type="button" role="radio" aria-checked={c === color} aria-label={c} class={`color-dot${c === color ? ' is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}
      </div>
      <Segmented label="怎麼收藏" value={mode} onChange={setMode} options={[
        { value: 'template', label: '跟著位置移動', hint: '放到別的地方時，整組聲音一起找合適的高度' },
        { value: 'fixed', label: '固定這幾個音', hint: '每次都放進一模一樣的音' },
      ]} />
    </Dialog>
  );
}

export function WorksDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = usePalette();
  const [list, setList] = useState<Array<{ key: string; title: string; updatedAt: number; regionCount: number }>>([]);
  const refresh = () => { void s.listWorks().then(setList).catch(() => setList([])); };
  useEffect(() => { if (open) refresh(); }, [open, s.saveState]);
  return (
    <Dialog open={open} title="作品" onClose={onClose} wide actions={<button type="button" class="pill" onClick={onClose}>關閉</button>}>
      <div class="works-acts">
        <button type="button" class="big-act" onClick={() => { void s.newWork(); onClose(); }}><Icon name="plus" size={22} /><span>新的和聲</span></button>
        <button type="button" class="big-act" onClick={() => { void s.duplicateWork(); onClose(); }}><Icon name="copy" size={22} /><span>複製成新版本</span></button>
      </div>
      <ul class="works-list">
        {list.map((w) => (
          <li class={w.key === s.localKey ? 'is-current' : ''}>
            <button type="button" class="work-open" onClick={() => { void s.openWork(w.key); onClose(); }}>
              <strong>{w.title}</strong>
              <small>{w.regionCount} 格 · {new Date(w.updatedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
            </button>
            <IconButton icon="trash" label={`刪除「${w.title}」`} size="sm" onClick={async () => {
              const ok = await s.confirm({ title: `刪除「${w.title}」？`, body: '刪除後無法復原。收藏的色票不受影響。', confirm: '刪除', danger: true });
              if (ok) { await s.deleteWork(w.key); refresh(); }
            }} />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = usePalette();
  const input = useRef<HTMLInputElement>(null);
  const [res, setRes] = useState<(ImportResult & { kind?: 'harmony' | 'melody' }) | null>(null);
  const [name, setName] = useState('');
  useEffect(() => { if (!open) { setRes(null); setName(''); } }, [open]);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setName(f.name);
    if (f.name.endsWith('.json') && !f.name.endsWith('.wild.json')) {
      const text = await f.text();
      try {
        const j = JSON.parse(text) as { format?: string };
        if (j.format === 'claude.wild-composer/chord-palette-backup') { await s.restoreBackup(text); onClose(); return; }
        if (j.format === 'claude.wild-composer/swatch-library') { const n = await s.importSwatchLibrary(text); s.say(`加入了 ${n} 張色票`, 'info'); onClose(); return; }
      } catch { /* fall through to WMF */ }
    }
    setRes(s.inspectImport(await f.arrayBuffer()));
  };
  const p: Project | undefined = res?.project;
  const h = p ? harmonyOf(p) : null;
  const cancel = () => { s.pendingWizard = false; onClose(); };
  return (
    <Dialog open={open} title={s.pendingWizard ? '帶入你的旋律' : '匯入'} onClose={cancel} wide actions={<>
      <button type="button" class="pill" onClick={cancel}>取消</button>
      {p && h && <button type="button" class="pill" onClick={async () => { if (await s.mergeHarmonyFrom(p)) onClose(); }}>只把和聲放進目前作品</button>}
      {p && <button type="button" class="pill pill-solid" onClick={() => { void s.openImported(p); onClose(); }}>開成新作品</button>}
    </>}>
      <button type="button" class="drop" onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void onFile(e.dataTransfer?.files[0]); }}>
        <Icon name="upload" size={28} />
        <span>{name || '選一個 .wild.json（01 的旋律、02 的和聲），或本工具的備份檔'}</span>
      </button>
      <input ref={input} type="file" accept=".json,application/json" class="sr-only" onChange={(e) => void onFile((e.currentTarget as HTMLInputElement).files?.[0])} />
      {res && !res.ok && <div class="import-errors" role="alert"><strong>不能開啟</strong><ul>{res.errors.slice(0, 6).map((e) => <li>{e}</li>)}</ul><p>目前的作品沒有被改動。</p></div>}
      {p && (
        <div class="import-preview">
          <p><strong>{p.title}</strong></p>
          <p>{p.tracks.length} 個聲部 · {p.notes.length} 個音 · {p.tempoBpm} BPM · {Math.round((p.lengthTicks / 3840) * 100) / 100} 小節{h ? ` · ${h.regions.length} 格和聲` : ''}</p>
          {p.notes.some((n) => n.pitchCurve?.length || Math.abs(n.pitch - Math.round(n.pitch)) > 1e-6) && <p>有滑音或落在半音之間的音：都會照原樣播放和保留。</p>}
          {res!.warnings.map((w) => <p class="warn">{w}</p>)}
          {!h && <p>旋律會當作參考層，原本的音、聲部、音色和設定都不會被改動。</p>}
        </div>
      )}
    </Dialog>
  );
}

type What = 'mix' | 'harmony' | 'melody';
export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = usePalette();
  const [what, setWhat] = useState<What>('mix');
  const [drums, setDrums] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [result, setResult] = useState('');
  const hasHarmony = !!harmonyOf(s.project);
  useEffect(() => { if (!open) { setBusy(null); setResult(''); } }, [open]);
  const wav = async () => {
    setBusy(0);
    try {
      const r = await s.exportWavFile(what, drums, (f) => setBusy(f));
      download(r.name, r.blob);
      setResult(`已產生 ${r.seconds.toFixed(1)} 秒的 WAV，最大音量 ${(20 * Math.log10(Math.max(1e-6, r.peak))).toFixed(1)} dBFS${r.scaled < 1 ? '（已自動降低音量避免破音）' : ''}`);
    } catch (e) { setResult(`匯出失敗：${(e as Error).message}`); }
    setBusy(null);
  };
  const losses = s.midiWarnings(what);
  return (
    <Dialog open={open} title="匯出" onClose={onClose} wide actions={<button type="button" class="pill" onClick={onClose}>關閉</button>}>
      <Segmented<What> label="要匯出什麼" value={what} onChange={setWhat} options={[
        { value: 'mix', label: '旋律＋和聲' },
        { value: 'harmony', label: '只有和聲' },
        { value: 'melody', label: '只有原旋律' },
      ]} />
      <div class="export-grid">
        <button type="button" class="export-card" disabled={what === 'harmony' && !hasHarmony} onClick={() => {
          const f = what === 'harmony' ? s.exportHarmonyOnly() : s.exportMerged();
          if (f) download(f.name, f.blob);
          setResult(what === 'harmony' ? '和聲單獨的 .wild.json：可以在 01 開啟，在上面畫旋律。' : '完整的 .wild.json：所有聲部與音都在裡面，01 可以開啟繼續畫。');
        }}>
          <ExportGlyph kind="wild" /><strong>WMF</strong><small>{what === 'melody' ? '同「旋律＋和聲」' : '可以帶回 01'}</small>
        </button>
        <button type="button" class="export-card" disabled={busy !== null} onClick={() => void wav()}>
          <ExportGlyph kind="wav" /><strong>WAV</strong><small>{busy !== null ? `${Math.round(busy * 100)}%` : '聲音檔'}</small>
        </button>
        <button type="button" class="export-card" onClick={() => { const f = s.exportMidiFile(what); download(f.name, f.blob); setResult('MIDI 已下載。'); }}>
          <ExportGlyph kind="midi" /><strong>MIDI</strong><small>給其他音樂軟體</small>
        </button>
      </div>
      <Switch checked={drums} onChange={setDrums} label="WAV 包含目前鼓點" hint="節拍器和還沒採用的預覽永遠不會匯出" />
      {losses.length > 0 && <div class="export-losses"><strong>MIDI 會失真的地方</strong><ul>{losses.slice(0, 4).map((l) => <li>{l}</li>)}</ul><p>.wild.json 會完整保留。</p></div>}
      <button type="button" class="wide-act" disabled={!hasHarmony} onClick={() => { onClose(); void sendTo01(s, 'free'); }} data-send01="export"><Icon name="arrowIn" size={18} /><span>帶去 01 畫旋律（這裡的作品不會變）</span></button>
      <button type="button" class="wide-act" disabled={!hasHarmony} onClick={() => { onClose(); void sendTo05(s); }} data-send05="export"><Icon name="arrowIn" size={18} /><span>帶去 05 在這個和聲上育種旋律</span></button>
      <div class="export-more">
        <button type="button" class="pill" onClick={() => { const f = s.exportBackup(); download(f.name, f.blob); setResult('備份檔包含整個作品和你的色票，只有本工具能還原。'); }}><Icon name="save" size={16} /> 本工具備份</button>
        <button type="button" class="pill" disabled={!s.privates.length} onClick={() => { const f = palette.exportSwatchLibrary(); download(f.name, f.blob); setResult(`匯出了 ${s.privates.length} 張色票。`); }}><Icon name="library" size={16} /> 我的色票庫</button>
      </div>
      {result && <p class="export-result" role="status">{result}</p>}
    </Dialog>
  );
}
