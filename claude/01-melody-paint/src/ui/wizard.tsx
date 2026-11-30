/**
 * Guided mode (精靈): one question per step, three options you can hear before
 * choosing, real material written into an ordinary work. Every step can go back,
 * reshuffle, skip, or leave to the free editor. Nothing in the editor changes.
 *
 * Steps: 身體感 → 顏色 → 主角的聲音 → 第一句 → 第二句 → 地板 → 點綴 → 結尾 → 完成
 * The piece is 4 bars: phrase 1 = bars 1–2, phrase 2 = bar 3, ending = bar 4.
 */
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { engine } from '../audio/engine';
import { patchFromTimbre, timbreById, TIMBRES } from '../audio/patches';
import { grooveById } from '../domain/grooves';
import { newId } from '../domain/ids';
import { applyCandidate, buildCandidate, type Built, type CandidateSpec, type DiceSpec, type StampSpec } from '../domain/inspire';
import { noteEnd } from '../domain/music';
import { DEFAULT_PHRASE_OPTIONS, type DiceUse, type Personality } from '../domain/phrase';
import { MODE_DEFAULTS, PALETTES, paletteMotif } from '../domain/scales';
import { STAMPS } from '../domain/stamps';
import { TICKS_PER_BAR, type Project } from '../domain/types';
import { PhraseGlyph, TimbreGlyph } from './artGlyphs';
import { GrooveGlyph } from './groovePanel';
import { Icon } from './icons';
import { ScaleRing } from './panels';
import { studio, useStudio, type Studio } from './studio';

const BAR = TICKS_PER_BAR;

interface Option {
  id: string;
  name: string;
  hint?: string;
  art: JSX.Element;
  /** Hear it (may show a translucent candidate on the canvas). */
  preview: () => void | Promise<void>;
  /** Make it part of the work. */
  choose: () => void | Promise<void>;
}

interface StepDef {
  title: string;
  question: string;
  /** Options for a batch (page) — built from the work as it is at this step. */
  options: (s: Studio, page: number, seed: number) => Option[];
  pages: number;
  /** Optional extra action under the cards. */
  extra?: (s: Studio) => JSX.Element | null;
}

// ── shared helpers ─────────────────────────────────────────────────────

const NoneArt = () => (
  <svg width="64" height="26" viewBox="0 0 64 26" aria-hidden="true" class="art">
    <rect x="1" y="1" width="62" height="24" rx="5" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.25" stroke-dasharray="3 3" />
  </svg>
);

/** Loop the whole piece from the start (the shared transport), so a choice is heard in context. */
async function playWhole(s: Studio) {
  s.setLoopRegion(null);
  if (!s.loopOn) s.setLoopOn(true);
  if (!s.playing) { s.cursorTick = 0; await s.togglePlay(); }
}

/** Build several candidate specs one after another (later ones see the voice the first created) and merge them. */
function buildMany(p: Project, specs: CandidateSpec[], region?: [number, number]): Built | null {
  const ctx = studio.candidateContext();
  let work = p;
  const parts: Built[] = [];
  for (const sp of specs) {
    const b = buildCandidate(work, sp, ctx);
    if ('error' in b) continue;
    parts.push(b);
    work = applyCandidate(work, b, sp.overlap);
  }
  if (!parts.length) return null;
  let notes = parts.flatMap((b) => b.notes);
  if (region) {
    notes = notes.filter((n) => n.startTick >= region[0] && n.startTick < region[1]).map((n) => (noteEnd(n) > region[1] ? { ...n, durationTicks: Math.max(30, region[1] - n.startTick) } : n));
    notes = notes.map((n) => (n.pitchCurve ? { ...n, pitchCurve: n.pitchCurve.filter((c) => c.tickOffset <= n.durationTicks) } : n));
  }
  if (!notes.length) return null;
  const first = parts[0];
  const start = Math.min(...notes.map((n) => n.startTick));
  const end = Math.max(...notes.map(noteEnd));
  const target = first.targetTrackId;
  return {
    ...first,
    notes,
    newTracks: parts.flatMap((b) => b.newTracks).filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i),
    newPatches: parts.flatMap((b) => b.newPatches).filter((t, i, a) => a.findIndex((x) => x.id === t.id) === i),
    start, end,
    overlapCount: p.notes.filter((n) => n.trackId === target && n.startTick < end && noteEnd(n) > start).length,
    signature: notes.map((n) => `${n.startTick}:${n.pitch}`).join(','),
  };
}

/** An option that previews/accepts a built candidate. */
function candidateOption(s: Studio, id: string, name: string, specs: CandidateSpec[], hint?: string, region?: [number, number]): Option | null {
  const built = buildMany(s.project, specs, region);
  if (!built) return null;
  const show = () => s.showBuilt(specs[0], built);
  return {
    id, name, hint,
    art: <PhraseGlyph events={built.notes.map((n) => ({ tick: n.startTick, dur: n.durationTicks, pitch: n.pitch, vel: n.velocity }))} length={Math.max(BAR, built.end - built.start)} w={84} h={28} />,
    preview: async () => { show(); await playWhole(s); },
    choose: () => {
      if (!s.candidate || s.candidate.built.signature !== built.signature) show();
      s.acceptCandidate();
      s.clearSel();
    },
  };
}

const dice = (use: DiceUse, personality: Personality | 'any', bars: number, seed: number, extra: Partial<DiceSpec> = {}): DiceSpec => ({
  kind: 'dice', group: newId('g'), use, seed, refIds: [], steps: 0, overlap: 'layer',
  options: { ...DEFAULT_PHRASE_OPTIONS, personality, bars }, ...extra,
});
const stamp = (id: string, anchorTick: number, extra: Partial<StampSpec> = {}): StampSpec => ({
  kind: 'stamp', group: newId('g'), stamp: STAMPS.find((x) => x.id === id)!, adapt: 'context', anchorTick, explicitHeight: false,
  stretch: 1, steps: 0, mirrorTime: false, mirrorPitch: false, variant: 0, refIds: [], overlap: 'layer', ...extra,
});
const leadNotes = (s: Studio, a = 0, b = Infinity) => s.project.notes.filter((n) => n.trackId === s.project.tracks[0].id && n.startTick >= a && n.startTick < b);

function playScaleWith(s: Studio, timbreId: string) {
  s.ensureAudio().then((ok) => {
    if (!ok) return;
    engine.stopPreviews();
    const t = timbreById(timbreId)!;
    const a = s.project.assistance;
    for (const m of paletteMotif(a.rootPitchClass, a.scaleIntervals)) engine.playNote(patchFromTimbre(t), { pitch: m.pitch, durationTicks: Math.round(m.dur * 480 * 0.92), velocity: 0.72 }, 0.8, 110, m.start * 0.27);
  });
}

function playPalette(s: Studio, intervals: number[]) {
  s.ensureAudio().then((ok) => {
    if (!ok) return;
    engine.stopPreviews();
    const patch = s.project.patches.find((x) => x.id === s.project.tracks[0].patchId)!;
    for (const m of paletteMotif(s.project.assistance.rootPitchClass, intervals)) engine.playNote(patch, { pitch: m.pitch, durationTicks: Math.round(m.dur * 480 * 0.92), velocity: 0.72 }, 0.8, 110, m.start * 0.27);
  });
}

// ── the steps ──────────────────────────────────────────────────────────

const GROOVE_PAGES: Array<Array<[string, string, string]>> = [
  [['lazy', '慢慢走', '鬆鬆的、悶悶的鼓'], ['velvet', '輕輕晃', '有彈性、小鼓晚一點'], ['funk', '跳起來', '密密的、很有精神']],
  [['dream', '飄著走', '很多空間的半速感'], ['bossa', '散步', '輕巧交錯的節奏'], ['jazz', '深夜', '搖擺的 ride 與刷子']],
  [['minimal', '只要拍子', '兩種木頭聲'], ['ritual', '踏地', '厚實的手鼓'], ['arcade', '電子遊戲', '方波的鼓']],
];
const PALETTE_PAGES = [['open', 'stone', 'float'], ['porcelain', 'oldwood', 'fog'], ['bamboo', 'well', 'dust']];
const TIMBRE_PAGES = [['amber', 'breath', 'glass'], ['wood', 'whisper', 'reed'], ['gummy', 'metal', 'paper']];
const PHRASE_PAGES: Personality[][] = [['hop', 'sigh', 'gaze'], ['wave', 'wander', 'hesitate'], ['unfinished', 'breathe', 'run']];
const PERS_NAME: Record<Personality, string> = { hop: '小跳步', sigh: '嘆息', gaze: '仰望', wander: '徘徊', wave: '水波', hesitate: '猶豫', run: '奔跑', fall: '墜落', breathe: '呼吸', unfinished: '未完待續' };

export const STEPS: StepDef[] = [
  {
    title: '身體感', question: '想要什麼樣的步伐？', pages: GROOVE_PAGES.length,
    options: (s, page) => [
      ...GROOVE_PAGES[page].map(([id, name, hint]) => {
        const g = grooveById(id)!;
        return {
          id, name, hint,
          art: <GrooveGlyph preset={g} variant={0} />,
          preview: async () => { s.setTempo(g.suggestedBpm, false); await s.auditionGroove(id); },
          choose: () => { s.setGroove({ preset: id, on: true }); s.setTempo(g.suggestedBpm, true); },
        };
      }),
      {
        id: 'none', name: '不要鼓', hint: '只有旋律，安安靜靜', art: <NoneArt />,
        preview: () => { s.setGroove({ on: false }); if (s.playing) s.stop(); },
        choose: () => { s.setGroove({ on: false }); s.setTempo(90, true); },
      },
    ],
  },
  {
    title: '顏色', question: '哪一種顏色比較像你？', pages: PALETTE_PAGES.length,
    options: (s, page) => PALETTE_PAGES[page].map((id) => {
      const pl = PALETTES.find((x) => x.id === id)!;
      return {
        id, name: pl.name, art: <ScaleRing intervals={pl.intervals} size={30} />,
        preview: () => playPalette(s, pl.intervals),
        choose: () => s.setAssist({ scaleIntervals: [...pl.intervals] }),
      };
    }),
  },
  {
    title: '主角的聲音', question: '誰來唱這段旋律？', pages: TIMBRE_PAGES.length,
    options: (s, page) => TIMBRE_PAGES[page].map((id) => {
      const t = TIMBRES.find((x) => x.id === id)!;
      return { id, name: t.name, hint: t.feel, art: <TimbreGlyph t={t} />, preview: () => playScaleWith(s, id), choose: () => s.setTimbre(id, s.project.tracks[0].id) };
    }),
  },
  {
    title: '第一句', question: '哪一句最像你想說的？', pages: PHRASE_PAGES.length,
    options: (s, page, seed) => PHRASE_PAGES[page]
      .map((p, i) => candidateOption(s, p, PERS_NAME[p], [dice('inspire', p, 2, seed + i * 101, { start: 0 })], undefined, [0, 2 * BAR]))
      .filter((o): o is Option => !!o),
    extra: (s) => (
      <button type="button" class="pill" onClick={() => { s.cancelCandidate(); s.setTool('draw'); if (s.wizard) s.wizard = { ...s.wizard, picked: 'draw' }; s.say('在前兩小節畫一句，畫好按「下一步」。', 'info', 4200); s.emit(); }}>
        <Icon name="draw" size={16} /> 我自己畫一句
      </button>
    ),
  },
  {
    title: '第二句', question: '接下來想怎麼說？', pages: 2,
    options: (s, page, seed) => {
      const ref = leadNotes(s, 0, BAR).map((n) => n.id);
      const region: [number, number] = [2 * BAR, 3 * BAR];
      const at = { start: 2 * BAR };
      const list: Array<Option | null> = ref.length ? [
        candidateOption(s, 'again', '再說一次', [dice('continue', 'any', 1, seed, { refIds: ref, ...at })], '同樣的節奏，換一個結尾', region),
        candidateOption(s, 'answer', '回答它', [dice('answer', 'any', 1, seed + 7, { refIds: ref, ...at })], '像對話一樣回一句', region),
        page === 0
          ? candidateOption(s, 'up', '往上飛', [dice('inspire', 'gaze', 1, seed + 13, { ...at, options: { ...DEFAULT_PHRASE_OPTIONS, personality: 'gaze', bars: 1, direction: 'up' } })], '越來越高', region)
          : candidateOption(s, 'vary', '變一下', [dice('vary', 'any', 1, seed + 19, { refIds: ref, ...at })], '留下影子、改變其他', region),
        candidateOption(s, 'quiet', '安靜一下', [dice('inspire', 'breathe', 1, seed + 29, { ...at, options: { ...DEFAULT_PHRASE_OPTIONS, personality: 'breathe', bars: 1, density: 0.1 } })], '只留一兩個音', region),
      ] : [
        candidateOption(s, 'up', '往上飛', [dice('inspire', 'gaze', 1, seed + 13, at)], '越來越高', region),
        candidateOption(s, 'quiet', '安靜一下', [dice('inspire', 'breathe', 1, seed + 29, at)], '只留一兩個音', region),
      ];
      return list.filter((o): o is Option => !!o);
    },
  },
  {
    title: '地板', question: '要不要在下面墊一個底？', pages: 1,
    options: (s) => {
      // a little bass line under the 4 bars: home, down, a step up, home
      const steps = [0, -2, -1, 0];
      const under = (id: string) => steps.map((st, b) => stamp(id, b * BAR, { steps: st }));
      return [
        candidateOption(s, 'horizon', '地平線', under('horizon'), '穩穩的長低音'),
        candidateOption(s, 'heartbeat', '心跳', under('heartbeat'), '怦、怦的低音'),
        candidateOption(s, 'clouds', '雲層', under('clouds'), '柔和的長音疊在一起'),
        { id: 'none', name: '不要', hint: '保持輕盈', art: <NoneArt />, preview: () => s.cancelCandidate(), choose: () => s.cancelCandidate() },
      ].filter((o): o is Option => !!o);
    },
  },
  {
    title: '點綴', question: '要不要一點光？', pages: 1,
    options: (s) => {
      const longest = [...leadNotes(s)].sort((a, b) => b.durationTicks - a.durationTicks).slice(0, 1).map((n) => n.id);
      return [
        // in the wizard the stars are a decoration (bright voice above), not part of the low floor
        candidateOption(s, 'stars', '星空', [stamp('stars', 0, { stamp: { ...STAMPS.find((x) => x.id === 'stars')!, role: 'deco' } }), stamp('stars', 2 * BAR, { variant: 3, stamp: { ...STAMPS.find((x) => x.id === 'stars')!, role: 'deco' } })], '零星的高音'),
        candidateOption(s, 'flash', '閃光', [stamp('flash', BAR), stamp('flash', 3 * BAR, { steps: 1 })], '一兩下亮光'),
        longest.length ? candidateOption(s, 'ripple', '漣漪', [stamp('ripple', 0, { refIds: longest, anchorTick: undefined })], '最長的音後面漸弱的回聲') : null,
        { id: 'none', name: '不要', hint: '乾乾淨淨', art: <NoneArt />, preview: () => s.cancelCandidate(), choose: () => s.cancelCandidate() },
      ].filter((o): o is Option => !!o);
    },
  },
  {
    title: '結尾', question: '最後怎麼結束？', pages: 1,
    options: (s) => [
      candidateOption(s, 'period', '句點', [stamp('period', 3 * BAR, { overlap: 'replace' })], '清楚地停下來'),
      candidateOption(s, 'ellipsis', '省略號', [stamp('ellipsis', 3 * BAR, { overlap: 'replace' })], '越來越輕，留下想像'),
      candidateOption(s, 'suspense', '懸念', [stamp('suspense', 3 * BAR, { overlap: 'replace' })], '停在還沒說完的地方，適合一直循環'),
    ].filter((o): o is Option => !!o),
  },
];

export const LAST_STEP = STEPS.length; // the "done" page

// ── controller ─────────────────────────────────────────────────────────

const newSeed = () => Math.floor(Math.random() * 1_000_000);

export async function startWizard(s: Studio) {
  if (s.project.notes.length) await s.newWork();
  s.cancelCandidate();
  s.clearSel();
  if (s.playing) s.stop();
  const a = s.project.assistance;
  s.amend({ ...s.project, title: '我的小曲', lengthTicks: 4 * BAR, assistance: { ...a, mode: 'greenhouse', ...MODE_DEFAULTS.greenhouse } });
  s.setLoopRegion(null);
  s.wizard = { step: 0, page: 0, seed: newSeed(), picked: null, snapshots: [s.project] };
  s.emit();
}

function goTo(s: Studio, step: number) {
  const w = s.wizard!;
  const snaps = w.snapshots.slice(0, step);
  snaps[step] = s.project;
  s.wizard = { step, page: 0, seed: newSeed(), picked: null, snapshots: snaps };
  s.emit();
}

export async function wizardNext(s: Studio, opt: Option | undefined) {
  const w = s.wizard;
  if (!w) return;
  if (opt) await opt.choose();
  else s.cancelCandidate();
  goTo(s, w.step + 1);
  if (w.step + 1 === LAST_STEP) { s.cancelCandidate(); await playWhole(s); }
}

export function wizardBack(s: Studio) {
  const w = s.wizard;
  if (!w || w.step === 0) return;
  s.cancelCandidate();
  const prev = w.snapshots[w.step - 1];
  if (prev && prev !== s.project) s.commit(prev, '精靈：上一步');
  s.wizard = { ...w, step: w.step - 1, page: 0, seed: newSeed(), picked: null, snapshots: w.snapshots.slice(0, w.step) };
  s.emit();
}

export function wizardExit(s: Studio) {
  s.cancelCandidate();
  s.wizard = null;
  s.emit();
}

// ── panel ──────────────────────────────────────────────────────────────

export function WizardPanel({ onExport }: { onExport: () => void }) {
  const s = useStudio();
  const w = s.wizard;
  const step = w ? STEPS[w.step] : undefined;
  // options are built from the work as it is when the step (or batch) is shown
  const options = useMemo(() => (w && step ? step.options(s, w.page % step.pages, w.seed) : []), [w?.step, w?.page, w?.seed]);
  if (!w) return null;
  const picked = options.find((o) => o.id === w.picked);
  const drewOwn = w.picked === 'draw' && leadNotes(s, 0, 2 * BAR).length > 0;

  if (w.step >= LAST_STEP) {
    return (
      <section class="wizard" aria-label="精靈：完成">
        <div class="wizard-head">
          <span class="wizard-title">完成了</span>
          <Dots step={w.step} />
        </div>
        <p class="wizard-q">這是你的第一段小曲，正在循環播放。取個名字吧：</p>
        <input class="textfield stamp-name-input wizard-name" value={s.project.title} maxLength={60} aria-label="作品名稱" onInput={(e) => s.rename((e.currentTarget as HTMLInputElement).value || '我的小曲')} />
        <div class="wizard-done">
          <button type="button" class="btn" onClick={() => (s.playing ? s.pause() : playWhole(s))}><Icon name={s.playing ? 'pause' : 'play'} size={18} /><span>{s.playing ? '暫停' : '再聽一次'}</span></button>
          <button type="button" class="btn" onClick={onExport}><Icon name="download" size={18} /><span>匯出聲音檔</span></button>
          <button type="button" class="btn" onClick={() => wizardBack(s)}><Icon name="undo" size={18} /><span>回上一步改</span></button>
          <button type="button" class="btn" onClick={() => startWizard(s)}><Icon name="dice" size={18} /><span>再做一首</span></button>
          <button type="button" class="btn btn-ink" onClick={() => wizardExit(s)}><Icon name="draw" size={18} /><span>自己繼續改</span></button>
        </div>
        <p class="wizard-note">作品已經自動存好了。之後在「作品」裡隨時打開，每一個音都可以自己修改。</p>
      </section>
    );
  }

  return (
    <section class="wizard" aria-label={`精靈：${step!.title}`}>
      <div class="wizard-head">
        <span class="wizard-title">{step!.title}</span>
        <Dots step={w.step} />
        <button type="button" class="wizard-exit" onClick={() => wizardExit(s)} title="離開精靈，回到自由編輯"><Icon name="close" size={16} /><span>離開</span></button>
      </div>
      <p class="wizard-q">{step!.question}<small>先點卡片聽聽看，喜歡就按「下一步」。</small></p>
      <div class="wizard-options" role="radiogroup" aria-label={step!.question}>
        {options.map((o) => (
          <button type="button" role="radio" aria-checked={w.picked === o.id} class={`wizard-card${w.picked === o.id ? ' is-picked' : ''}`}
            onClick={async () => { s.wizard = { ...w, picked: o.id }; s.emit(); await o.preview(); }}>
            <span class="wizard-art">{o.art}</span>
            <span class="wizard-name-row"><Icon name={w.picked === o.id ? 'check' : 'play'} size={14} /> {o.name}</span>
            {o.hint && <small>{o.hint}</small>}
          </button>
        ))}
      </div>
      {step!.extra?.(s)}
      <div class="wizard-foot">
        <button type="button" class="btn" disabled={w.step === 0} onClick={() => wizardBack(s)}><Icon name="left" size={16} /><span>上一步</span></button>
        {step!.pages > 1 && <button type="button" class="btn" onClick={() => { s.cancelCandidate(); s.wizard = { ...w, page: w.page + 1, seed: newSeed(), picked: null }; s.emit(); }}><Icon name="dice" size={16} /><span>換一批</span></button>}
        <button type="button" class="btn" onClick={() => wizardNext(s, undefined)}><span>跳過</span></button>
        <button type="button" class="btn btn-ink" disabled={!picked && !drewOwn} onClick={() => wizardNext(s, w.picked === 'draw' ? undefined : picked)}><span>下一步</span><Icon name="right" size={16} /></button>
      </div>
    </section>
  );
}

function Dots({ step }: { step: number }) {
  return (
    <span class="wizard-dots" aria-label={`第 ${Math.min(step + 1, LAST_STEP + 1)} 步，共 ${LAST_STEP + 1} 步`}>
      {Array.from({ length: LAST_STEP + 1 }, (_, i) => <span class={`wd${i < step ? ' is-done' : i === step ? ' is-now' : ''}`} />)}
    </span>
  );
}
