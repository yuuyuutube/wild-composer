/**
 * Wizard (§12, P0): one decision per page, on the SAME garden as Studio. Every step can be
 * left for Studio and come back; going back never throws away what was adopted later.
 */
import { useEffect, useState } from 'preact/hooks';
import { download, useGarden } from '../app/store';
import * as wiz from '../engine/wizard';
import { PRESETS } from '../engine/envs';
import { revById } from '../engine/garden';
import { BAR, NO_LOCKS, type Mel, type WizardStep } from '../engine/types';
import { Btn, Ico, PlayBtn, Plant, pickFile } from './parts';
import { Candidates, EvolvePanel, GrowPanel, Nursery, Specimen } from './Studio';
import { JourneyStrip } from './Journey';
import { Pad } from './Pad';
import { ThreeGame, ForbiddenGame, UnfinishedGame } from './Lab';

export function Wizard() {
  const s = useGarden();
  const w = s.garden.wizard;
  const step = w?.step;
  // the step works from the newest adopted line before it
  useEffect(() => {
    if (!w) return;
    const id = wiz.workingId(w);
    if (id && id !== s.garden.selectedId && revById(s.garden, id) && step !== 'seed') s.select(id);
  }, [step]);
  if (!w) return <WizardStart />;
  const st = wiz.stepsOf(w);
  const i = wiz.indexOf(w);
  const text = wiz.STEP_TEXT[w.step];
  const ok = wiz.ready(w);
  return (
    <div class="g-wizard">
      <nav class="wz-steps" aria-label="嚮導的步驟">
        <ol>
          {st.map((x, k) => (
            <li class={`${k === i ? 'is-now' : ''} ${k < i ? 'is-done' : ''} ${w.skipped.includes(x) ? 'is-skipped' : ''}`}>
              <button type="button" onClick={() => s.wizGo(x)} aria-current={k === i ? 'step' : undefined} title={wiz.STEP_TEXT[x].title}>
                <span class="wz-n">{k + 1}</span><span class="wz-t">{shortName(x)}</span>
              </button>
            </li>
          ))}
        </ol>
        <span class="grow-sp" />
        <Btn sm kind="ghost" onClick={() => s.wizExit('studio')}>到工作室（之後可以回來）</Btn>
      </nav>
      <header class="wz-head">
        <p class="wz-path">{wiz.pathOf(w.path).mood}</p>
        <h2>{text.title}</h2>
        <p class="muted">{text.hint}</p>
      </header>
      <div class="wz-body">
        {w.step === 'seed' && <SeedStep />}
        {w.step === 'world' && <WorldStep />}
        {w.step === 'evolve' && <EvolveStep />}
        {w.step === 'keep' && <KeepStep />}
        {w.step === 'touch' && <TouchStep />}
        {w.step === 'next' && <NextStep />}
        {w.step === 'journey' && <JourneyStep />}
        {w.step === 'home' && <HomeStep />}
      </div>
      <footer class="wz-foot">
        <Btn kind="ghost" icon="left" disabled={i === 0} onClick={() => s.wizBack()}>上一步</Btn>
        <span class="grow-sp" />
        {!ok.ok && <span class="muted">{ok.why}</span>}
        {wiz.canSkip(w) && i < st.length - 1 && <Btn kind="ghost" onClick={() => s.wizSkip()}>先跳過</Btn>}
        {i < st.length - 1 ? <Btn kind="ink" icon="right" disabled={!ok.ok} onClick={() => next(s)}>下一步</Btn> : <Btn kind="leaf" icon="check" onClick={() => { s.wizExit('herbarium'); }}>完成，去標本館</Btn>}
      </footer>
    </div>
  );
}

const shortName = (x: WizardStep) => ({ seed: '種子', world: '世界', evolve: '育種', keep: '保留', touch: '親手', next: '下一句', journey: '旅程', home: '去處' })[x];

/** Leaving a step records what was made there (a hand-made branch, a grown line). */
function next(s: ReturnType<typeof useGarden>) {
  const w = s.garden.wizard!;
  const cur = s.current;
  if (w.step === 'touch' && cur && cur.origin === 'human' && cur.id !== w.seedId) s.wizSet({ touchedId: cur.id });
  if (w.step === 'keep') s.wizSet({ locks: s.locks });
  if (w.step === 'journey' && s.journey) s.wizSet({ journeyId: s.journey.id });
  s.wizNext();
}

/** The entry: natural ways in, not a feature list (§12.1). */
export function WizardStart() {
  const s = useGarden();
  return (
    <div class="wz-start">
      <h2>今天想從哪裡開始？</h2>
      <div class="wz-paths">
        {wiz.PATHS.map((p) => (
          <button type="button" class={`wz-path-card p-${p.id}`} onClick={() => s.startWizard(p.id)}>
            <b>{p.mood}</b>
            <small>{p.route}</small>
          </button>
        ))}
      </div>
      {s.garden.wizard === null && s.garden.revisions.length > 0 && <p class="muted">這座花園已經有 {s.garden.revisions.length} 個版本：嚮導會從它們繼續，什麼都不會被覆蓋。</p>}
    </div>
  );
}

function SeedStep() {
  const s = useGarden();
  const w = s.garden.wizard!;
  const chosen = revById(s.garden, w.seedId);
  const take = (id: string) => { s.select(id); s.wizSet({ seedId: id }, w.seedId !== null && w.seedId !== id); };
  if (w.path === 'habit') return <HabitSeed onKept={take} />;
  return (
    <div class="wz-seed">
      {chosen && (
        <div class="wz-chosen">
          <Plant mel={chosen.mel} seedKey={chosen.id} small width={64} height={96} blind={!!s.settings.blind} />
          <div><b>選了「{chosen.name}」</b><small class="muted">可以直接下一步，或換一顆。</small></div>
          <PlayBtn target={{ kind: 'rev', id: chosen.id }} label={chosen.name} text="再聽一次" sm />
        </div>
      )}
      {w.path === 'melody' && (
        <div class="wz-import">
          <Btn icon="upload" onClick={() => pickFile()}>打開我的旋律檔（.wild.json）</Btn>
          {s.siblings.length > 0 && <SiblingPicker />}
          {s.garden.revisions.length > 0 && (
            <div class="chips" aria-label="花園裡已有的">{s.garden.revisions.filter((r) => !r.archived).slice(-10).map((r) => <button type="button" class={`g-chip ${w.seedId === r.id ? 'is-active' : ''}`} onClick={() => take(r.id)}>{r.name}</button>)}</div>
          )}
          <WatchNewImport onNew={take} />
        </div>
      )}
      <Nursery compact onPlanted={(r) => take(r.id)} />
      <div class="row-wrap">
        <Btn icon="pencil" onClick={() => { const r = s.plantBlank(1, '我畫的幾個音'); if (r) { take(r.id); s.wizGo('touch'); } }}>從空白畫幾個音</Btn>
      </div>
    </div>
  );
}

/** When an import lands while this step is open, it becomes the seed. */
function WatchNewImport({ onNew }: { onNew: (id: string) => void }) {
  const s = useGarden();
  const [n] = useState(s.garden.revisions.length);
  const last = s.garden.revisions[s.garden.revisions.length - 1];
  useEffect(() => { if (s.garden.revisions.length > n && last?.origin === 'import') onNew(last.id); }, [s.garden.revisions.length]);
  return null;
}

export function SiblingPicker({ worldOnly }: { worldOnly?: boolean }) {
  const s = useGarden();
  return (
    <details class="more">
      <summary>在其他 WILD COMPOSER 工具裡的作品（{s.siblings.length}）</summary>
      <ul class="sib-list">
        {s.siblings.slice(0, 30).map((x) => (
          <li><span class="tool-tag">{x.tool}</span><span class="sib-t">{x.title}</span>
            <Btn sm onClick={() => (worldOnly ? s.addWorldFromProject(x.project, { kind: 'sibling', tool: x.tool, title: x.title }) : s.importSibling(x))}>{worldOnly ? '當伴奏' : '打開'}</Btn></li>
        ))}
      </ul>
    </details>
  );
}

function HabitSeed({ onKept }: { onKept: (id: string) => void }) {
  const s = useGarden();
  const w = s.garden.wizard!;
  const game = w.game ?? 'three';
  return (
    <div>
      <div class="chips" role="radiogroup" aria-label="從哪個小遊戲開始">
        {(['three', 'forbidden', 'unfinished'] as const).map((g) => <button type="button" role="radio" aria-checked={game === g} class={`g-chip ${game === g ? 'is-active' : ''}`} onClick={() => s.quiet({ ...s.garden, wizard: { ...w, game: g } })}>{g === 'three' ? '三個音的宇宙' : g === 'forbidden' ? '禁止下一個音' : '半成品花園'}</button>)}
      </div>
      {game === 'three' && <ThreeGame onKept={onKept} />}
      {game === 'forbidden' && <ForbiddenGame onKept={onKept} />}
      {game === 'unfinished' && <UnfinishedGame onKept={onKept} />}
      {w.seedId && <p class="muted">已經種下「{revById(s.garden, w.seedId)?.name}」：可以下一步。</p>}
    </div>
  );
}

export function WorldCards({ onPick, compare }: { onPick: (envId: string | null) => void; compare?: boolean }) {
  const s = useGarden();
  const g = s.garden;
  const mine = g.environments.filter((e) => e.presetId === 'mine' || e.source?.kind !== 'preset');
  const cur = g.envId ? g.environments.find((e) => e.id === g.envId) : null;
  const here = s.current;
  return (
    <div class="worlds">
      <ul class="world-grid">
        <li class={`world w-none ${!g.envId ? 'is-active' : ''}`}>
          <b>不要伴奏</b><small>只有旋律，聽清楚每一個音</small>
          <div class="world-act">
            {here && compare && <button type="button" class="g-chip" onClick={() => { s.auditionWorld(null); s.listen({ kind: 'rev', id: here.id }); }}>試聽</button>}
            <Btn sm kind={!g.envId ? 'leaf' : undefined} onClick={() => { s.useWorld(null); onPick(null); }}>{!g.envId ? '正在用' : '用這個'}</Btn>
          </div>
        </li>
        {PRESETS.filter((p) => p.p0 || g.environments.some((e) => e.presetId === p.id)).map((p) => {
          const on = cur?.presetId === p.id && cur.source?.kind === 'preset';
          return (
            <li class={`world w-${p.id} ${on ? 'is-active' : ''}`}>
              <b>{p.name}</b><small>{p.hint}</small>
              <details><summary>它實際做什麼</summary><ul>{p.conditions.map((c) => <li>{c}</li>)}</ul></details>
              <div class="world-act">
                {here && <button type="button" class={`g-chip ${s.auditionEnvId && s.playEnv?.presetId === p.id && s.playing ? 'is-active' : ''}`} onClick={() => { s.auditionWorld(p.id); s.listen({ kind: 'rev', id: here.id }); }}>試聽</button>}
                <Btn sm kind={on ? 'leaf' : undefined} onClick={() => { s.endAudition(); s.useWorld(p.id); onPick(s.garden.envId); }}>{on ? '正在用' : '用這個'}</Btn>
              </div>
            </li>
          );
        })}
        {mine.map((e) => (
          <li class={`world w-mine ${g.envId === e.id ? 'is-active' : ''}`}>
            <b>{e.name}</b><small>{e.source?.tool ? `來自 ${e.source.tool}` : e.source?.fileName ?? '我的世界'}</small>
            <details><summary>它實際做什麼</summary><ul>{e.conditions.map((c) => <li>{c}</li>)}</ul></details>
            <div class="world-act">
              {here && <button type="button" class="g-chip" onClick={() => { s.auditionWorld(e.id); s.listen({ kind: 'rev', id: here.id }); }}>試聽</button>}
              <Btn sm kind={g.envId === e.id ? 'leaf' : undefined} onClick={() => { s.endAudition(); s.useEnv(e.id); onPick(e.id); }}>{g.envId === e.id ? '正在用' : '用這個'}</Btn>
            </div>
          </li>
        ))}
      </ul>
      <div class="row-wrap">
        <Btn sm icon="upload" onClick={() => pickFile('.json,.wild.json,.wild-rhythm.json')}>帶進我的伴奏或節奏（.wild.json／.wild-rhythm.json）</Btn>
        {s.auditionEnvId && <Btn sm kind="ghost" onClick={() => s.endAudition()}>結束試聽（回到正在用的）</Btn>}
      </div>
      {s.siblings.length > 0 && <SiblingPicker worldOnly />}
    </div>
  );
}

function WorldStep() {
  const s = useGarden();
  const w = s.garden.wizard!;
  useEffect(() => () => s.endAudition(), []);
  // an import that becomes the world while this step is open is the decision
  useEffect(() => { if (s.garden.envId && s.garden.envId !== w.envId) s.wizSet({ envId: s.garden.envId }); }, [s.garden.envId]);
  return (
    <div>
      {s.current && <p class="muted">按「試聽」會用同一個播放器切換背景，旋律不變。「{s.current.name}」：<PlayBtn target={{ kind: 'rev', id: s.current.id }} label={s.current.name} sm /></p>}
      <WorldCards compare onPick={(id) => s.wizSet({ envId: id })} />
    </div>
  );
}

function EvolveStep() {
  const s = useGarden();
  const w = s.garden.wizard!;
  return (
    <div class="wz-two">
      <div>
        <Specimen editable={false} compact />
        <EvolvePanel simple />
      </div>
      <div>
        <Candidates max={6} onKept={(id) => s.wizSet({ keptIds: [...w.keptIds, id] })} />
        {w.keptIds.length > 0 && <p class="muted">收藏了 {w.keptIds.length} 個子代：{w.keptIds.map((id) => revById(s.garden, id)?.name).join('、')}。下一步會從最後一個繼續。</p>}
        {!s.batch && <p class="muted">選一個方向，按「看看它還可以變成什麼」。都不喜歡就再按一次，或直接下一步。</p>}
      </div>
    </div>
  );
}

function KeepStep() {
  const s = useGarden();
  const r = s.current;
  const L = s.locks;
  const opt = (on: boolean, label: string, hint: string, fn: () => void) => (
    <button type="button" class={`keep-opt ${on ? 'is-active' : ''}`} aria-pressed={on} onClick={fn}><Ico name={on ? 'lock' : 'unlock'} size={16} /><b>{label}</b><small>{hint}</small></button>
  );
  return (
    <div class="wz-two">
      <div><Specimen editable={false} compact /></div>
      <div class="keep-grid">
        {opt(L.rhythm === 'exact', '節奏', '每個起音都不動', () => s.setLocks({ rhythm: L.rhythm === 'exact' ? 'free' : 'exact' }))}
        {opt(L.pitch === 'exact', '音高', '每個音高都不動', () => s.setLocks({ pitch: L.pitch === 'exact' ? 'free' : 'exact' }))}
        {opt(L.pitch === 'relative', '輪廓', '音和音的距離不動，可以整句移高移低', () => s.setLocks({ pitch: L.pitch === 'relative' ? 'free' : 'relative' }))}
        {opt(L.duration === 'exact', '留白與長短', '音長和休止都照舊', () => s.setLocks({ duration: L.duration === 'exact' ? 'free' : 'exact' }))}
        {opt(L.protectIds.length > 0, '最喜歡的開頭', '前三個音整顆保護', () => { const first = r ? [...r.mel.notes].sort((a, b) => a.startTick - b.startTick).slice(0, 3).map((n) => n.id) : []; s.setLocks({ protectIds: L.protectIds.length ? [] : first }); })}
        {opt(L.protect.length > 0, '第一小節', '整個第一小節保護', () => s.setLocks({ protect: L.protect.length ? [] : [{ startTick: 0, endTick: BAR }] }))}
        <div class="row-wrap">
          <Btn sm kind="ghost" onClick={() => s.setLocks({ ...NO_LOCKS })}>都不鎖</Btn>
          <Btn sm kind="ink" icon="sparkle" disabled={!r} onClick={() => s.evolve()}>帶著這些再育種一次</Btn>
        </div>
        <Candidates max={4} onKept={(id) => s.wizSet({ keptIds: [...s.garden.wizard!.keptIds, id] })} />
      </div>
    </div>
  );
}

function TouchStep() {
  const s = useGarden();
  const w = s.garden.wizard!;
  const base = revById(s.garden, wiz.workingId(w));
  return (
    <div>
      {base && s.current && s.current.id !== base.id && (
        <div class="ab-row">
          <span class="muted">前後比較：</span>
          <PlayBtn target={{ kind: 'rev', id: base.id }} label="改之前" text="改之前" sm />
          <PlayBtn target={{ kind: 'rev', id: s.current.id }} label="改之後" text="改之後" sm />
        </div>
      )}
      <Specimen compact />
    </div>
  );
}

function NextStep() {
  const s = useGarden();
  const w = s.garden.wizard!;
  const r = s.current;
  const [mode, setMode] = useState<'think' | 'draw' | 'listen'>('think');
  if (!r) return <p class="muted">先回到前面選一顆種子。</p>;
  const nextRev = revById(s.garden, w.nextId);
  return (
    <div>
      <div class="chips" role="radiogroup" aria-label="怎麼找下一句">
        {([['think', '先安靜想一下'], ['draw', '自己畫下一句'], ['listen', '聽幾種接法']] as const).map(([id, l]) => <button type="button" role="radio" aria-checked={mode === id} class={`g-chip ${mode === id ? 'is-active' : ''}`} onClick={() => setMode(id)}>{l}</button>)}
      </div>
      {nextRev && <p class="muted">已經接上：「{nextRev.name}」<PlayBtn target={{ kind: 'rev', id: nextRev.id }} label={nextRev.name} sm /></p>}
      {mode === 'think' && <InnerEar from={r.mel} onDraw={() => setMode('draw')} />}
      {mode === 'draw' && <DrawNext key={r.id} onKept={(id) => s.wizSet({ nextId: id })} />}
      {mode === 'listen' && (
        <div class="wz-two">
          <GrowPanel dirs={['again', 'restate', 'continue', 'answer', 'hesitate', 'recall', 'conclude']} />
          <Candidates max={5} onKept={(id) => s.wizSet({ nextId: id })} />
        </div>
      )}
    </div>
  );
}

/** 預想實驗 (§10.6 P1, used here): hear it, then a quiet moment before anything is shown. */
export function InnerEar({ from, onDraw }: { from: Mel; onDraw: () => void }) {
  const s = useGarden();
  const [phase, setPhase] = useState<'idle' | 'quiet' | 'done'>('idle');
  const [left, setLeft] = useState(8);
  useEffect(() => {
    if (phase !== 'quiet') return;
    if (left <= 0) { setPhase('done'); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, left]);
  return (
    <div class="inner">
      <p>先聽一次這一句。停下來之後，什麼都不看，在腦中想下一句怎麼走：往上？停一下？重複？</p>
      <div class="row-wrap">
        <PlayBtn target={{ kind: 'mel', key: 'inner-from', mel: from, label: '前句' }} label="前句" text="聽前句" />
        <Btn kind="ghost" onClick={() => { s.stop(); setLeft(8); setPhase('quiet'); }}>我聽完了，安靜想 8 秒</Btn>
      </div>
      {phase === 'quiet' && <div class="quiet" role="status" aria-live="polite">{left > 0 ? `安靜…${left}` : ''}</div>}
      {phase === 'done' && <div class="row-wrap"><span>想到一點點了嗎？</span><Btn kind="ink" icon="pencil" onClick={onDraw}>把它畫出來</Btn></div>}
    </div>
  );
}

/** The phrase as given, a blank next phrase of the same length to draw into. */
export function DrawNext({ onKept }: { onKept: (id: string) => void }) {
  const s = useGarden();
  const r = s.current!;
  const L = r.mel.lengthTicks;
  const [mel, setMel] = useState<Mel>({ notes: r.mel.notes, lengthTicks: L * 2 });
  const mine = mel.notes.filter((n) => n.startTick >= L).length;
  return (
    <div>
      <Pad mel={mel} onChange={setMel} editFrom={L} label="原句＋我的下一句" playKey={`draw-${r.id}`} hint={`前 ${L / BAR} 小節是原句（不會被改）。在亮起來的地方畫你的下一句。`} />
      <div class="row-wrap">
        <span class="muted">{mine ? `畫了 ${mine} 個音` : '還沒有音'}</span>
        <span class="grow-sp" />
        <Btn kind="leaf" icon="check" disabled={!mine} onClick={() => { const k = s.plantMel(mel, `${r.name}・我的下一句`, 'human', { kind: 'blank' }, [r.id], { kind: 'grow-hand', label: '親手寫下一句' }); if (k) { s.select(k.id); onKept(k.id); } }}>保留這兩句</Btn>
      </div>
    </div>
  );
}

function JourneyStep() {
  const s = useGarden();
  const w = s.garden.wizard!;
  const ids = [w.seedId, ...w.keptIds, w.touchedId, w.nextId].filter(Boolean) as string[];
  const uniq = [...new Set(ids)].filter((id) => revById(s.garden, id));
  return (
    <div>
      <p class="muted">這一路上收下的句子：{uniq.map((id) => revById(s.garden, id)!.name).join('、') || '（還沒有）'}</p>
      <div class="row-wrap">
        <Btn sm kind="ink" icon="sparkle" disabled={!uniq.length} onClick={() => { const last = uniq[uniq.length - 1]; s.draft(8, { statement: w.nextId ?? last, answer: null, contrast: uniq.length > 2 ? uniq[uniq.length - 2] : null, close: w.seedId && w.seedId !== (w.nextId ?? last) ? w.seedId : null }); s.wizSet({ journeyId: s.journey?.id ?? null }); }}>用它們排一個 8 小節草稿</Btn>
        <Btn sm disabled={!s.current} onClick={() => s.current && s.addToJourney(s.current.id)}>只放目前這一句</Btn>
      </div>
      <JourneyStrip big />
    </div>
  );
}

function HomeStep() {
  const s = useGarden();
  const r = s.current;
  if (!r) return null;
  const go = async (tool: '01' | '02' | '03' | '04', journey = false) => { const f = await s.sendTo(tool, r.id, { journey }); if (f) download(f); };
  return (
    <div class="home-grid">
      <Btn icon={r.collected ? 'starfill' : 'star'} kind={r.collected ? 'leaf' : undefined} onClick={() => s.collect(r.id, !r.collected)}>{r.collected ? '已經收進標本館' : '收進標本館'}</Btn>
      <Btn icon="stamp" onClick={async () => { const f = await s.saveAsStamp(r.id); if (f) download(f); }}>存成私人印章</Btn>
      <Btn icon="send" onClick={() => go('01')}>帶去 01 畫布繼續畫</Btn>
      <Btn icon="send" onClick={() => go('04')}>帶去 04 作品拼貼</Btn>
      {s.journey && s.journey.clips.length > 0 && <Btn icon="send" onClick={() => go('04', true)}>把整段旅程帶去 04</Btn>}
      <Btn icon="send" onClick={() => go('02')}>回 02 試和聲</Btn>
      <Btn icon="send" onClick={() => go('03')}>帶去 03 配節奏</Btn>
      <Btn icon="download" onClick={() => { const f = s.exportRevisionWmf(r.id, !!s.env); if (f) download(f); }}>下載 .wild.json</Btn>
      <Btn kind="ghost" onClick={() => s.wizExit('studio')}>留在花園，到工作室繼續</Btn>
    </div>
  );
}
