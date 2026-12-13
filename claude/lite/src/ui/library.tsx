import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { player } from '../audio/player';
import { cardRequest } from '../audio/previews';
import { GENRES, PUBLIC_ORDER, materials } from '../music/genres';
import { STEPS, type GenreId, type StepId } from '../music/types';
import { deleteWork, listWorks, makeLiteBackup, readLiteBackup, saveWork } from '../store/db';
import { APP_REV, choose, createWork, ensureDeck, makeCandidate, refreshScore, type Candidate, type Work } from '../store/work';
import { exportFile, readFileText, saveBlob, type ExportKind } from '../io/files';
import { Radio, Select } from './parts';
import { ask, go, say, usePlayer } from './state';
import { STEP_TITLE } from './wizard';
import { mmss } from './parts';
import { workSeconds } from '../store/work';

export function WorksPage() {
  const [works, setWorks] = useState<Work[] | null>(null);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const load = () => listWorks().then(setWorks, () => { setWorks([]); setErr('這個瀏覽器無法讀取已存的作品。'); });
  useEffect(() => { void load(); }, []);
  const del = async (w: Work) => {
    const ok = await ask('刪除這首作品？', `「${w.name || GENRES[w.genre].scene + '的作品'}」會從這個瀏覽器刪除，無法復原。其他版本不受影響。`, '刪除', '取消', true);
    if (!ok) return;
    await deleteWork(w.id);
    say('已刪除。');
    void load();
  };
  const backupAll = () => {
    if (!works?.length) return;
    saveBlob(new Blob([makeLiteBackup(works, `CLAUDE LITE ${APP_REV}`)], { type: 'application/json' }), `CLAUDE-LITE-全部作品.lite-backup.json`);
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = readLiteBackup(await readFileText(f));
      if (!r.ok) { say(r.errors[0]); return; }
      for (const w of r.works) await saveWork(w);
      say(`已匯入 ${r.works.length} 首（另存成新的作品，原有作品不變）${r.skipped ? `，${r.skipped} 首無法讀取已略過` : ''}。`);
      void load();
    } catch (e) {
      say(`無法匯入：${String((e as Error).message ?? e)}`);
    } finally { if (file.current) file.current.value = ''; }
  };
  return (
    <section class="page">
      <h1>我的作品</h1>
      <p class="note">作品只存在這個瀏覽器。換裝置或清除瀏覽資料前，請先下載完整備份。</p>
      <div class="row wrap">
        <a class="btn primary" href="#/new">開始創作</a>
        <button class="btn" onClick={backupAll} disabled={!works?.length} data-testid="backup-all">下載全部備份</button>
        <label class="btn file">
          匯入備份
          <input ref={file} type="file" accept=".json,application/json" onChange={(e) => importFile((e.target as HTMLInputElement).files?.[0])} data-testid="import" />
        </label>
      </div>
      {err && <p class="notice">{err}</p>}
      {works === null ? <p class="muted">讀取中…</p> : works.length === 0 ? <p class="muted">還沒有作品。</p> : (
        <ul class="works" data-testid="works">
          {works.map((w) => (
            <li key={w.id} class="work">
              <div>
                <b>{w.name || `${GENRES[w.genre].scene}的作品`}</b>
                <span class="muted small"> {GENRES[w.genre].scene}・第 {w.version} 版・{w.status === 'done' ? `完成・${mmss(workSeconds(w))}` : `做到第 ${Math.min(6, Math.max(1, firstOpen(w)))} 步`}・{new Date(w.updatedAt).toLocaleString('zh-TW', { dateStyle: 'short', timeStyle: 'short' })}</span>
              </div>
              <div class="row">
                <button class="btn small" onClick={() => go(w.status === 'done' ? `#/w/${w.id}/done` : `#/w/${w.id}/step/${Math.min(6, firstOpen(w))}`)}>開啟</button>
                <button class="btn small ghost" onClick={() => del(w)}>刪除</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
const firstOpen = (w: Work) => { const i = STEPS.findIndex((s) => !w.picks[s]); return i < 0 ? 6 : i + 1; };

// ── lab ─────────────────────────────────────────────────────────────────

const LAB_SEED = 20260520;

/** The fixed conditions: one key, the first material of every other step (catalog order). Never saved. */
function labWork(gid: GenreId): Work {
  const w = createWork(gid, LAB_SEED, 'wizard', `lab-${gid}`);
  for (const s of STEPS) {
    const first = materials(GENRES[gid], s)[0].id;
    ensureDeck(w, s);
    const c = makeCandidate(w, s, first, 0);
    w.decks[s]!.shown[0] = c;
    choose(w, s, c.id);
  }
  return w;
}

function labItem(base: Work, step: StepId, materialId: string): { w: Work; c: Candidate } {
  const w = structuredClone(base);
  const c = makeCandidate(w, step, materialId, 0);
  w.decks[step]!.shown[0] = c;
  choose(w, step, c.id);
  refreshScore(w);
  w.name = `實驗室-${GENRES[w.genre].scene}-${materialId}`;
  return { w, c };
}

const LAB_EXPORT: Record<StepId, { kind: ExportKind; label: string }> = {
  harmony: { kind: 'harmony', label: 'WMF' }, rhythm: { kind: 'rhythm', label: 'WRF' }, melodyA: { kind: 'melodyA', label: 'WMF' },
  melodyB: { kind: 'melodyB', label: 'WMF' }, arrange: { kind: 'collage', label: '04 專案' }, ending: { kind: 'collage', label: '04 專案' },
};

export function LabPage() {
  const [gid, setGid] = useState<GenreId>('jazz');
  const [step, setStep] = useState<StepId>('harmony');
  const [busy, setBusy] = useState('');
  const ps = usePlayer();
  const base = useMemo(() => labWork(gid), [gid]);
  const items = useMemo(() => materials(GENRES[gid], step).map((m) => ({ m, ...labItem(base, step, m.id) })), [base, step]);
  const dl = async (w: Work, kind: ExportKind, key: string) => {
    setBusy(key);
    try { const f = await exportFile(w, kind); saveBlob(f.blob, f.name); } catch (e) { say(`下載失敗：${String((e as Error).message ?? e)}`); } finally { setBusy(''); }
  };
  return (
    <section class="page lab">
      <h1>實驗室</h1>
      <p class="lead">同一個場景、同一步的 9 種素材，一次聽完。其他步驟固定用第一種，調也固定。這裡不會存進「我的作品」。</p>
      <div class="row wrap lab-controls">
        <Select label="場景" value={gid} onChange={(v) => { player.stop(); setGid(v); }} options={PUBLIC_ORDER.map((g) => ({ value: g, label: GENRES[g].scene }))} />
        <div class="radios" role="radiogroup" aria-label="步驟">
          {STEPS.map((s) => <Radio key={s} name="lab-step" checked={step === s} onChange={() => { player.stop(); setStep(s); }} label={STEP_TITLE[s].replace('選擇', '')} />)}
        </div>
      </div>
      <ol class="lab-list" data-testid="lab-list">
        {items.map(({ m, w, c }, i) => {
          const owner = `lab:${gid}:${step}:${m.id}`;
          const playing = ps.owner === owner && ps.state !== 'idle';
          return (
            <li key={m.id} class={playing ? 'playing' : ''}>
              <span class="num">{i + 1}</span>
              <div class="grow"><b>{m.name}</b><span class="muted small"> {m.desc}</span><br /><span class="muted tiny">{m.id}・{m.basis}</span></div>
              <div class="row">
                <button class="btn small" onClick={() => (playing ? player.stop() : player.play(cardRequest(w, step, c, owner)))} data-testid="lab-play">{playing ? (ps.state === 'loading' ? '準備中…' : '停止播放') : '試聽'}</button>
                <button class="btn small ghost" disabled={!!busy} onClick={() => dl(w, 'wav', `${m.id}-wav`)}>{busy === `${m.id}-wav` ? '準備中…' : 'WAV'}</button>
                <button class="btn small ghost" disabled={!!busy} onClick={() => dl(w, LAB_EXPORT[step].kind, `${m.id}-x`)}>{busy === `${m.id}-x` ? '準備中…' : LAB_EXPORT[step].label}</button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
