import { useEffect, useState } from 'preact/hooks';
import { player } from '../audio/player';
import { cardRequest, songRequest } from '../audio/previews';
import { genre, materials } from '../music/genres';
import { STEPS, type StepId } from '../music/types';
import { listWorks, saveWork } from '../store/db';
import { choose, complete, ensureDeck, firstOpenStep, newVersion, redraw, toggleKeep, MAX_KEEP, type Candidate, type Work } from '../store/work';
import { exportFile, saveBlob, type ExportKind } from '../io/files';
import { feelName } from '../music/feel';
import { tickSec } from '../audio/render';
import { Check, Radio, SceneCanvas, TimeBar, mmss } from './parts';
import { commit, go, say, saveState, usePlayer } from './state';

export const STEP_TITLE: Record<StepId, string> = {
  harmony: '選擇伴奏', rhythm: '選擇節奏', melodyA: '選擇主旋律', melodyB: '選擇第二段旋律', arrange: '選擇整首安排', ending: '選擇結尾',
};
const STEP_SHORT: Record<StepId, string> = { harmony: '伴奏', rhythm: '節奏', melodyA: '主旋律', melodyB: '第二段', arrange: '整首安排', ending: '結尾' };
const STEP_LINE: Record<StepId, string> = {
  harmony: '和弦與低音的走法。',
  rhythm: '鼓的打法和速度。',
  melodyA: '整首最常出現的一句。',
  melodyB: '接在主旋律後面的一句。試聽會先放主旋律的最後一小節。',
  arrange: '八段怎麼排：哪裡變少、哪裡變滿。試聽是中間三段。',
  ending: '只改最後一段，前面都不變。',
};

function SaveBadge() {
  const s = saveState.use();
  const text = s === 'saving' ? '儲存中…' : s === 'saved' ? '已自動儲存' : s === 'failed' ? '儲存失敗，請下載完整備份' : '';
  return <span class={`save ${s}`} role="status" aria-live="polite">{text}</span>;
}

function StepBar(props: { w: Work; at: number }) {
  const reach = firstOpenStep(props.w);
  return (
    <nav class="steps" aria-label="步驟">
      <ol>
        {STEPS.map((s, i) => {
          const n = i + 1;
          const can = i <= reach;
          const cls = `${n === props.at ? 'now' : ''} ${props.w.picks[s] ? 'done' : ''}`;
          return (
            <li key={s} class={cls}>
              {can ? <a href={`#/w/${props.w.id}/step/${n}`} aria-current={n === props.at ? 'step' : undefined}><b>{n}</b><span>{STEP_SHORT[s]}</span></a>
                : <span class="locked" aria-disabled="true"><b>{n}</b><span>{STEP_SHORT[s]}</span></span>}
            </li>
          );
        })}
        <li class={complete(props.w) ? 'done' : ''}>
          {complete(props.w) ? <a href={`#/w/${props.w.id}/done`}><b>✓</b><span>完成</span></a> : <span class="locked" aria-disabled="true"><b>✓</b><span>完成</span></span>}
        </li>
      </ol>
    </nav>
  );
}

/** Facts you can hear, shown under the card text. */
function facts(step: StepId, c: Candidate): string {
  if (step === 'rhythm') {
    const r = c.pick as NonNullable<Work['picks']['rhythm']>;
    return `每分鐘 ${r.tempo} 拍・${feelName(r.feel)}`;
  }
  return '';
}

export function WizardPage(props: { work: Work; step: number }) {
  const w = props.work;
  const n = props.step;
  const step = STEPS[n - 1];
  const ps = usePlayer();
  const [sel, setSel] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const reach = firstOpenStep(w);

  // a finished work is never changed in place
  useEffect(() => {
    if (w.status === 'done') go(`#/w/${w.id}/done`);
    else if (n - 1 > reach) go(`#/w/${w.id}/step/${reach + 1}`);
  }, [w.id, n]);

  let deck = w.decks[step];
  if (!deck || (step === 'melodyA' && deck.basis !== w.chosen.harmony) || (step === 'melodyB' && deck.basis !== `${w.chosen.harmony}|${w.chosen.melodyA}`)) {
    const copy = structuredClone(w);
    deck = ensureDeck(copy, step) ?? undefined;
    if (deck) { commit(copy); }
  }
  useEffect(() => { setSel(w.chosen[step] && deck?.shown.some((c) => c.id === w.chosen[step]) ? w.chosen[step]! : null); setNotice(''); }, [step, w.id]);
  if (!deck) return <section class="page narrow"><p class="muted">請先完成前面的步驟。</p></section>;

  const g = genre(w.genre);
  const owner = (c: Candidate) => `card:${c.id}`;
  const preview = (c: Candidate) => {
    setSel(c.id);
    const o = owner(c);
    if (ps.owner === o && ps.state !== 'idle') { player.stop(); return; }
    void player.play(cardRequest(w, step, c, o));
  };
  const doRedraw = () => {
    const copy = structuredClone(w);
    const before = new Set(deck!.shown.map((c) => c.id));
    redraw(copy, step);
    const d = copy.decks[step]!;
    if (sel && !d.shown.some((c) => c.id === sel)) setSel(null);
    if (ps.owner && ps.owner.startsWith('card:') && !d.shown.some((c) => `card:${c.id}` === ps.owner)) player.stop();
    commit(copy);
    const fresh = d.shown.filter((c) => !before.has(c.id)).length;
    say(`換了 ${fresh} 張新的。已聽過 ${d.seen.length}／9 種。`);
  };
  const doRandom = () => {
    const pool = deck!.shown;
    const c = pool[Math.floor(Math.random() * pool.length)];
    preview(c);
  };
  const doKeep = (c: Candidate) => {
    const copy = structuredClone(w);
    if (!toggleKeep(copy, step, c.id)) { say(`最多保留 ${MAX_KEEP} 張，重新抽選時才會有新的。`); return; }
    commit(copy);
  };
  const doChoose = () => {
    if (!sel) return;
    player.stop();
    const copy = structuredClone(w);
    const changed = choose(copy, step, sel);
    if (n === 6) copy.status = 'done';
    commit(copy);
    if (changed.length) say('伴奏或主旋律換了，後面的旋律已照新的和弦重新寫過。');
    if (n === 6) go(`#/w/${w.id}/done`);
    else go(`#/w/${w.id}/step/${n + 1}`);
  };
  const back = () => go(n > 1 ? `#/w/${w.id}/step/${n - 1}` : '#/new');

  return (
    <section class="page wizard">
      <div class="wiz-head">
        <StepBar w={w} at={n} />
        <SaveBadge />
      </div>
      <h1><span class="stepno">{n}／6</span>{STEP_TITLE[step]}</h1>
      <p class="lead">{STEP_LINE[step]}</p>
      {notice && <p class="notice">{notice}</p>}
      <div class="cards" role="radiogroup" aria-label={STEP_TITLE[step]}>
        {deck.shown.map((c, i) => {
          const m = materials(g, step).find((x) => x.id === c.materialId)!;
          const o = owner(c);
          const playing = ps.owner === o && ps.state !== 'idle';
          const kept = deck!.kept.includes(c.id);
          const chosen = w.chosen[step] === c.id;
          const tempo = step === 'rhythm' ? (c.pick as { tempo: number }).tempo : w.picks.rhythm?.tempo ?? g.rhythm[0].tempo;
          return (
            <article key={c.id} class={`card ${sel === c.id ? 'sel' : ''} ${playing ? 'playing' : ''}`} data-testid="card" data-material={c.materialId}>
              <button class="card-art" onClick={() => preview(c)} aria-label={`試聽：${m.name}`} tabIndex={-1}>
                <SceneCanvas scene={w.genre} owner={o} tempo={tempo} label="" variant={i} />
                {playing && <span class="playing-tag">{ps.state === 'loading' ? '準備中…' : '播放中'}</span>}
              </button>
              <div class="card-body">
                <Radio name={`pick-${step}`} checked={sel === c.id} onChange={() => preview(c)} label={m.name}>
                  <h2>{m.name}{chosen && <span class="tag">目前選擇</span>}</h2>
                </Radio>
                <p>{m.desc}</p>
                {facts(step, c) && <p class="facts">{facts(step, c)}</p>}
                <div class="row">
                  <button class="btn small" onClick={() => preview(c)} aria-pressed={playing} data-testid="preview">{playing ? (ps.state === 'loading' ? '準備中…' : '停止播放') : '試聽'}</button>
                  {(step === 'arrange') && (
                    <button class="btn small ghost" onClick={() => { setSel(c.id); const o2 = `${o}:full`; if (ps.owner === o2) player.stop(); else void player.play(cardRequest(w, step, c, o2, true)); }}>{ps.owner === `${o}:full` && ps.state !== 'idle' ? '停止播放' : '播放整首'}</button>
                  )}
                  <Check checked={kept} onChange={() => doKeep(c)} label="保留" />
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <p class="muted small">已聽過 {deck.seen.length}／9 種。點卡片只會試聽，按「選擇並繼續」才會採用。樂器聲音都是用程式合成的。</p>
      <div class="actions">
        <button class="btn ghost" onClick={back}>上一步</button>
        <div class="row">
          <button class="btn" onClick={doRedraw} data-testid="redraw">重新抽選</button>
          <button class="btn" onClick={doRandom} data-testid="random">隨機選一個</button>
        </div>
        <button class="btn primary" disabled={!sel} onClick={doChoose} data-testid="choose">選擇並繼續</button>
      </div>
    </section>
  );
}

// ── done page ───────────────────────────────────────────────────────────

const EXPORTS: Array<{ kind: ExportKind; label: string; hint: string }> = [
  { kind: 'wav', label: '整首聲音（WAV）', hint: '和這裡播放的一樣。' },
  { kind: 'backup', label: '完整備份', hint: '可以再匯入 CLAUDE LITE。' },
  { kind: 'cover', label: '封面圖（SVG）', hint: '' },
  { kind: 'melodyA', label: '主旋律（WMF）', hint: '可在 01、02、05 開啟。' },
  { kind: 'melodyB', label: '第二段旋律（WMF）', hint: '可在 01、02、05 開啟。' },
  { kind: 'harmony', label: '和聲（WMF）', hint: '可在 02 開啟。' },
  { kind: 'rhythm', label: '節奏（WRF）', hint: '可在 03 開啟。' },
  { kind: 'collage', label: '整首安排（04 專案）', hint: '在 04 用「匯入備份」開啟。' },
];

export function DonePage(props: { work: Work }) {
  const w = props.work;
  const ps = usePlayer();
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [showExport, setShowExport] = useState(false);
  // start rendering the whole piece as soon as the page opens, so 播放整首 starts quickly
  useEffect(() => { if (w.score) { const r = songRequest(w); void player.buffer(r.key, r.make).catch(() => undefined); } }, [w.id, w.updatedAt]);
  useEffect(() => {
    if (!complete(w)) { go(`#/w/${w.id}/step/${firstOpenStep(w) + 1}`); return; }
    if (w.status !== 'done') { const c = structuredClone(w); c.status = 'done'; commit(c); }
  }, [w.id]);
  if (!w.score) return <section class="page narrow"><p class="muted">讀取中…</p></section>;
  const s = w.score;
  const len = tickSec(s.lengthTicks, s.tempo);
  const playing = ps.owner === 'song' && ps.state !== 'idle';
  const marks = s.sections.map((x) => ({ at: tickSec(x.at, s.tempo), label: x.label }));
  const play = (offset = 0) => void player.play(songRequest(w, 'song', offset));
  const g = genre(w.genre);
  const secNow = playing ? marks.reduce((k, m, i) => (ps.pos >= m.at ? i : k), 0) : -1;
  const energy = secNow >= 0 ? s.sections[secNow].level : 0.6;
  const rename = (v: string) => { const c = structuredClone(w); c.name = v.slice(0, 40); commit(c); };
  const modify = async () => {
    player.stop();
    const all = await listWorks().catch(() => [] as Work[]);
    const v = newVersion(w, all);
    try { await saveWork(v); } catch { say('這個瀏覽器無法儲存，修改後請下載備份。'); }
    commit(v, false);
    say(`原本的作品留著；這是第 ${v.version} 版。`);
    go(`#/w/${v.id}/step/1`);
  };
  const doExport = async (k: ExportKind) => {
    if (busy) return;
    setBusy(k);
    try {
      const f = await exportFile(w, k);
      saveBlob(f.blob, f.name);
    } catch (e) {
      say(`匯出失敗：${String((e as Error).message ?? e)}`);
    } finally { setBusy(null); }
  };
  const status = playing ? (ps.state === 'loading' ? '準備中…' : '播放中') : ps.lastEndOwner === 'song' ? (ps.lastEnd === 'ended' ? '已播完' : ps.lastEnd === 'stopped' ? '已停止' : '') : '';
  return (
    <section class="page done">
      <div class="wiz-head"><StepBar w={w} at={7} /><SaveBadge /></div>
      <h1>作品完成</h1>
      <label class="field">
        <span>作品名稱</span>
        <input type="text" value={w.name} placeholder={`${g.scene}的作品`} maxLength={40} onInput={(e) => rename((e.target as HTMLInputElement).value)} data-testid="name" />
      </label>
      <div class="done-art">
        <SceneCanvas scene={w.genre} owner="song" tempo={s.tempo} energy={energy} label={`${g.scene}的插畫，播放時會跟著音樂動`} />
      </div>
      <div class="player" data-testid="player">
        <button class="btn primary" onClick={() => (playing ? player.stop() : play(0))} data-testid="play-song">{playing ? '停止播放' : '播放整首'}</button>
        <TimeBar owner="song" length={len} onSeek={(t) => play(t)} marks={marks} />
        <span class="muted small" data-testid="play-status">{status}</span>
      </div>
      <div class="sections" role="group" aria-label="從某一段開始播">
        {marks.map((m, i) => (
          <button key={i} class={`chip ${secNow === i ? 'on' : ''}`} onClick={() => play(m.at)} data-testid="section">
            <b>{i + 1}</b> {m.label} <span class="muted">{mmss(m.at)}</span>
          </button>
        ))}
      </div>
      <div class="row wrap">
        <button class="btn" onClick={modify} data-testid="modify">修改作品</button>
        <button class="btn" aria-expanded={showExport} onClick={() => setShowExport(!showExport)} data-testid="export-toggle">匯出到其他工具</button>
        <button class="btn" onClick={() => doExport('backup')} disabled={!!busy}>下載完整備份</button>
        <a class="btn ghost" href="#/new">再做一首</a>
      </div>
      {showExport && (
        <ul class="exports" data-testid="exports">
          {EXPORTS.map((x) => (
            <li key={x.kind}>
              <button class="btn small" disabled={!!busy} onClick={() => doExport(x.kind)} data-testid={`export-${x.kind}`}>{busy === x.kind ? '準備中…' : '下載'}</button>
              <span><b>{x.label}</b>{x.hint && <span class="muted"> {x.hint}</span>}</span>
            </li>
          ))}
        </ul>
      )}
      <p class="note">第 {w.version} 版・{g.scene}・每分鐘 {s.tempo} 拍・{mmss(len)}。作品只存在這個瀏覽器，換裝置前請先下載完整備份。</p>
    </section>
  );
}
