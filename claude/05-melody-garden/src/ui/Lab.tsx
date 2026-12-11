/**
 * WILD GYM Lite (§10): short creative games. No scores, no right answers, no forbidden-note
 * quiz. Every result can be kept as a seed in the garden (§10.8).
 */
import { useMemo, useState } from 'preact/hooks';
import { useGarden } from '../app/store';
import * as gym from '../engine/gym';
import { SEEDS, seedMel } from '../engine/seeds';
import { randomSeed } from '@core/domain/rng';
import { pname } from '../engine/plant';
import { BAR, type Mel } from '../engine/types';
import { Btn, Ico, PlayBtn } from './parts';
import { Pad } from './Pad';
import { InnerEar, DrawNext } from './Wizard';
import { Specimen } from './Studio';

export function Lab() {
  const s = useGarden();
  const [game, setGame] = useState<gym.GameId>('three');
  const info = gym.GAMES.find((g) => g.id === game)!;
  return (
    <div class="lab">
      <nav class="lab-games" aria-label="小遊戲">
        {gym.GAMES.map((g) => (
          <button type="button" class={`lab-game ${game === g.id ? 'is-active' : ''}`} aria-pressed={game === g.id} onClick={() => { s.stop(); setGame(g.id); }}>
            <b>{g.name}</b><small>{g.en}</small>
          </button>
        ))}
      </nav>
      <section class="lab-body" aria-label={info.name}>
        <header><h2>{info.name}</h2><p class="muted">{info.hint}</p></header>
        {game === 'three' && <ThreeGame />}
        {game === 'forbidden' && <ForbiddenGame />}
        {game === 'unfinished' && <UnfinishedGame />}
        {game === 'chain' && <ChainGame />}
        {game === 'mutation' && <MutationGame />}
        {game === 'inner' && <InnerGame />}
        {game === 'habit' && <HabitGame />}
      </section>
    </div>
  );
}

/** Keep a game's line in the garden. */
function KeepRow({ mel, name, game, parents = [], onKept, disabled, extra }: { mel: Mel; name: string; game: string; parents?: string[]; onKept?: (id: string) => void; disabled?: boolean; extra?: preact.JSX.Element | null }) {
  const s = useGarden();
  const [n, setN] = useState('');
  return (
    <div class="row-wrap keep-row">
      {extra}
      <span class="grow-sp" />
      <input class="cand-name" placeholder={name} value={n} onInput={(e) => setN((e.target as HTMLInputElement).value)} aria-label="幫它命名" />
      <Btn kind="leaf" icon="seed" disabled={disabled || !mel.notes.length} onClick={() => { const r = s.keepGameResult(mel, n.trim() || name, game, parents); if (r) { s.select(r.id); onKept?.(r.id); } }}>種進花園</Btn>
    </div>
  );
}

// ── 三個音的宇宙 ──
export function ThreeGame({ onKept }: { onKept?: (id: string) => void }) {
  const s = useGarden();
  const [seed, setSeed] = useState(() => randomSeed());
  const [fromMine, setFromMine] = useState(false);
  const [octaves, setOctaves] = useState(false);
  const [bars, setBars] = useState(2);
  const pitches = useMemo(() => (fromMine && s.current?.mel.notes.length ? gym.threeFrom(s.current.mel) : gym.threeNotes(s.space(null), seed)), [seed, fromMine, s.current?.id]);
  const [mel, setMel] = useState<Mel>({ notes: [], lengthTicks: 2 * BAR });
  const outside = gym.outsideUniverse(pitches, mel, octaves);
  const used = new Set(mel.notes.map((n) => Math.round(n.pitch)));
  return (
    <div class="game">
      <div class="three">
        {pitches.map((p) => <button type="button" class={`three-note ${used.has(p) ? 'is-used' : ''}`} onClick={() => void s.tapNote({ pitch: p, durationTicks: 720, velocity: 0.75 })}>{pname(p)}</button>)}
        <Btn sm kind="ghost" icon="dice" onClick={() => { setFromMine(false); setSeed(randomSeed()); setMel({ notes: [], lengthTicks: mel.lengthTicks }); }}>換三個音</Btn>
        {s.current && s.current.mel.notes.length >= 3 && <button type="button" class={`g-chip ${fromMine ? 'is-active' : ''}`} onClick={() => setFromMine(!fromMine)}>用「{s.current.name}」最常出現的三個音</button>}
      </div>
      <div class="row-wrap">
        <button type="button" class={`g-chip ${octaves ? 'is-active' : ''}`} aria-pressed={octaves} onClick={() => setOctaves(!octaves)}>允許換八度</button>
        {[1, 2, 4].map((b) => <button type="button" class={`g-chip ${bars === b ? 'is-active' : ''}`} onClick={() => { setBars(b); setMel({ notes: mel.notes.filter((n) => n.startTick + n.durationTicks <= b * BAR), lengthTicks: b * BAR }); }}>{b} 小節</button>)}
      </div>
      {octaves && <p class="muted">換八度之後就不再是「三個絕對的音高」，而是三個音名。</p>}
      <Pad mel={mel} onChange={setMel} pitches={pitches} exact={!octaves} label="三個音的宇宙" playKey="three" hint="只用這三個音。重複、留白、長短和力度都由你決定。" />
      {outside.length > 0 && <p class="warn-t">有 {outside.length} 個音不在這三個音裡（可以保留，只是提醒）。</p>}
      <div class="row-wrap">
        <Btn sm disabled={!mel.notes.length} onClick={() => setMel(gym.rhythmKeepPitchesNew(mel, pitches, randomSeed()))}>節奏不變，換音高順序</Btn>
        <Btn sm disabled={!mel.notes.length} onClick={() => setMel(gym.pitchesKeepRhythmNew(mel, 'even'))}>音高不變，換成平均節奏</Btn>
        <Btn sm disabled={!mel.notes.length} onClick={() => setMel(gym.pitchesKeepRhythmNew(mel, 'dotted'))}>附點節奏</Btn>
        <Btn sm disabled={!mel.notes.length} onClick={() => setMel(gym.pitchesKeepRhythmNew(mel, 'sync'))}>切分節奏</Btn>
      </div>
      <KeepRow mel={mel} name="三個音的種子" game="三個音的宇宙" onKept={onKept} />
    </div>
  );
}

// ── 禁止下一個音 ──
export function ForbiddenGame({ onKept }: { onKept?: (id: string) => void }) {
  const s = useGarden();
  const pool = s.garden.revisions.filter((r) => r.mel.notes.length >= 4 && !r.archived);
  const [srcId, setSrc] = useState<string>(() => s.current && s.current.mel.notes.length >= 4 ? s.current.id : 'seed:' + SEEDS[3].id);
  const from: Mel = useMemo(() => {
    if (srcId.startsWith('seed:')) return seedMel(SEEDS.find((x) => x.id === srcId.slice(5))!);
    return s.garden.revisions.find((r) => r.id === srcId)?.mel ?? seedMel(SEEDS[3]);
  }, [srcId]);
  const points = gym.breakPoints(from);
  const [at, setAt] = useState<number>(points[Math.floor(points.length / 2)] ?? 0);
  const round = useMemo(() => gym.nextRound(from, at || points[0] || 0), [from, at]);
  const [mel, setMel] = useState<Mel>(round.prefix);
  const [chal, setChal] = useState(gym.NEXT_CHALLENGES[0]);
  const [reveal, setReveal] = useState(false);
  const reset = (m: Mel, a: number) => { const r = gym.nextRound(m, a); setMel(r.prefix); setReveal(false); };
  const cmp = gym.compareNext(round, mel);
  return (
    <div class="game">
      <div class="row-wrap">
        <span class="muted">用哪一句：</span>
        <div class="chips">
          {SEEDS.slice(0, 6).map((d) => <button type="button" class={`g-chip ${srcId === 'seed:' + d.id ? 'is-active' : ''}`} onClick={() => { setSrc('seed:' + d.id); const m = seedMel(d); const p = gym.breakPoints(m); const a = p[Math.floor(p.length / 2)] ?? 0; setAt(a); reset(m, a); }}>{d.name}</button>)}
          {pool.slice(-6).map((r) => <button type="button" class={`g-chip ${srcId === r.id ? 'is-active' : ''}`} onClick={() => { setSrc(r.id); const p = gym.breakPoints(r.mel); const a = p[Math.floor(p.length / 2)] ?? 0; setAt(a); reset(r.mel, a); }}>{r.name}</button>)}
        </div>
      </div>
      <div class="row-wrap">
        <span class="muted">在哪裡停：</span>
        {points.slice(0, 8).map((p, i) => <button type="button" class={`g-chip ${at === p ? 'is-active' : ''}`} onClick={() => { setAt(p); reset(from, p); }}>第 {i + 3} 個音前</button>)}
      </div>
      <p class="challenge"><Ico name="compass2" size={16} /> 這一輪：<b>{chal.text}</b> <button type="button" class="link" onClick={() => setChal(gym.NEXT_CHALLENGES[(gym.NEXT_CHALLENGES.indexOf(chal) + 1) % gym.NEXT_CHALLENGES.length])}>換一個</button></p>
      <Pad mel={mel} onChange={setMel} editFrom={round.at} label="前半句＋我的下一步" playKey="forbidden" ghost={reveal ? { notes: round.hidden.notes.map((n) => ({ ...n, startTick: n.startTick + round.at })), lengthTicks: round.length } : null} hint="前面是聽到的部分。原本的下一個音藏起來了：換你畫新的下一步。" />
      <p class="muted">{cmp.message}</p>
      <KeepRow mel={mel} name="新的下一步" game="禁止下一個音" parents={srcId.startsWith('seed:') ? [] : [srcId]} onKept={onKept}
        extra={<><Btn sm kind="ghost" icon={reveal ? 'eyeoff' : 'eye'} onClick={() => setReveal(!reveal)}>{reveal ? '藏起原本的' : '寫完了，看看原本怎麼走'}</Btn>
          {reveal && <PlayBtn target={{ kind: 'mel', key: 'forbidden-orig', mel: from, label: '原本的' }} label="原本的" text="聽原本的" sm />}</>} />
    </div>
  );
}

// ── 半成品花園 ──
export function UnfinishedGame({ onKept }: { onKept?: (id: string) => void }) {
  const [seed, setSeed] = useState(() => randomSeed());
  const [defIdx, setDef] = useState(() => Math.floor(Math.random() * 8));
  const gap = useMemo(() => gym.seedGap(SEEDS[defIdx % SEEDS.length], seed), [defIdx, seed]);
  const [mel, setMel] = useState<Mel>(gap.given);
  const [show, setShow] = useState(false);
  const fresh = (d: number) => { const g = gym.seedGap(SEEDS[d % SEEDS.length], seed); setDef(d); setMel(g.given); setShow(false); };
  return (
    <div class="game">
      <div class="row-wrap">
        <b>{SEEDS[defIdx % SEEDS.length].name}</b>
        <Btn sm kind="ghost" icon="dice" onClick={() => { setSeed(randomSeed()); fresh(defIdx + 1); }}>換一句</Btn>
        <span class="muted">缺口在第 {(gap.a / 960 + 1).toFixed(1).replace('.0', '')} 拍到第 {(gap.b / 960 + 1).toFixed(1).replace('.0', '')} 拍</span>
      </div>
      <Pad mel={mel} onChange={setMel} editFrom={gap.a} editTo={gap.b} label="半成品" playKey="unfinished" shade={[{ a: gap.a, b: gap.b, kind: 'gap' }]}
        ghost={show ? { notes: gap.hidden.notes.map((n) => ({ ...n, startTick: n.startTick + gap.a })), lengthTicks: gap.from.lengthTicks } : null}
        hint="前後都在，只缺中間。補上它、留空，或讓它長得很不一樣。" />
      <p class="muted">{gym.describeFill(gap, mel)}</p>
      <KeepRow mel={mel} name="補完的花" game="半成品花園" onKept={onKept} extra={<Btn sm kind="ghost" icon={show ? 'eyeoff' : 'eye'} onClick={() => setShow(!show)}>{show ? '藏起原本的' : '看看原本的'}</Btn>} />
    </div>
  );
}

// ── 旋律接龍 ──
function ChainGame() {
  const s = useGarden();
  const start = s.current?.mel.notes.length ? s.current.mel : seedMel(SEEDS[0]);
  const [mel, setMel] = useState<Mel>({ notes: start.notes, lengthTicks: start.lengthTicks });
  const [turns, setTurns] = useState<gym.Turn[]>([{ who: 'me', a: 0, b: start.lengthTicks, kept: true }]);
  const [answers, setAnswers] = useState<Mel[]>([]);
  const [mine, setMine] = useState<Mel | null>(null);
  const L = mel.lengthTicks;
  const ask = () => setAnswers(gym.chainAnswers(mel, s.space(mel, L + BAR), randomSeed(), { bars: 1, prefs: undefined }));
  const take = (m: Mel) => { setTurns(gym.addTurn(turns, 'garden', L, m.lengthTicks)); setMel(m); setAnswers([]); };
  return (
    <div class="game">
      <div class="turns" aria-label="誰寫了哪一段">
        {turns.map((t) => <span class={`turn t-${t.who}`} style={{ flex: (t.b - t.a) / BAR }}>{t.who === 'me' ? '我' : '花園'}</span>)}
      </div>
      <div class="row-wrap">
        <PlayBtn target={{ kind: 'mel', key: `chain-${mel.lengthTicks}-${mel.notes.length}`, mel, label: '接龍' }} label="整條接龍" text="聽整條" sm />
        <span class="grow-sp" />
        <Btn sm disabled={mel.lengthTicks >= 16 * BAR} onClick={ask}>換花園接一句</Btn>
        <Btn sm kind="ink" icon="pencil" disabled={mel.lengthTicks >= 16 * BAR} onClick={() => setMine({ notes: mel.notes, lengthTicks: L + BAR })}>換我接一句</Btn>
      </div>
      {answers.length > 0 && (
        <ul class="answers">
          {answers.map((a, i) => (
            <li><PlayBtn target={{ kind: 'mel', key: `ans-${i}-${a.notes.length}`, mel: a, label: `接法 ${i + 1}` }} label={`接法 ${i + 1}`} sm /><span>接法 {i + 1}</span><Btn sm onClick={() => take(a)}>用這個</Btn><Btn sm kind="ghost" onClick={() => setMine({ ...a })}>用它再自己改</Btn></li>
          ))}
          <li><Btn sm kind="ghost" onClick={() => setAnswers([])}>都不要</Btn></li>
        </ul>
      )}
      {mine && (
        <div>
          <Pad mel={mine} onChange={setMine} editFrom={L} label="我的這一句" playKey="chain-mine" hint="前面的句子不會被蓋掉，只在後面接。" />
          <div class="row-wrap"><Btn sm kind="ghost" onClick={() => setMine(null)}>取消</Btn><Btn sm kind="ink" icon="check" onClick={() => { setTurns(gym.addTurn(turns, 'me', L, mine.lengthTicks)); setMel(mine); setMine(null); }}>接上去</Btn></div>
        </div>
      )}
      <KeepRow mel={mel} name="接龍" game="旋律接龍" parents={s.current ? [s.current.id] : []} />
    </div>
  );
}

// ── 手工突變 ──
function MutationGame() {
  const s = useGarden();
  const base = s.current;
  const [parent, setParent] = useState<Mel | null>(base?.mel ?? null);
  const [mel, setMel] = useState<Mel | null>(base?.mel ?? null);
  const [rounds, setRounds] = useState<Array<{ mel: Mel; text: string }>>([]);
  if (!base || !parent || !mel) return <p class="muted">先在工作室選一顆種子，再回來這裡。</p>;
  const ch = gym.oneChange(parent, mel);
  return (
    <div class="game">
      <p class="muted">從「{base.name}」開始。每一輪只改一顆音的一件事，聽一聽，再下一輪。</p>
      <Pad mel={mel} onChange={setMel} label="這一輪" playKey={`mut-${rounds.length}`} />
      <p class={ch.ok ? 'muted' : 'warn-t'}>{ch.text}</p>
      <div class="row-wrap">
        <PlayBtn target={{ kind: 'mel', key: `mut-parent-${rounds.length}`, mel: parent, label: '上一輪' }} label="上一輪" text="上一輪" sm />
        <Btn sm kind="ghost" onClick={() => setMel(parent)}>還原這一輪</Btn>
        <Btn sm kind="ink" disabled={ch.text === '還沒有改動'} onClick={() => { setRounds([...rounds, { mel, text: ch.text }]); setParent(mel); }}>完成這一輪</Btn>
      </div>
      {rounds.length > 0 && <ol class="rounds">{rounds.map((r, i) => <li><PlayBtn target={{ kind: 'mel', key: `mut-r${i}`, mel: r.mel, label: `第 ${i + 1} 輪` }} label={`第 ${i + 1} 輪`} sm /> 第 {i + 1} 輪：{r.text}</li>)}</ol>}
      <KeepRow mel={parent} name={`${base.name}・突變 ${rounds.length}`} game="手工突變" parents={[base.id]} disabled={!rounds.length} />
    </div>
  );
}

// ── 預想實驗 (P1) ──
function InnerGame() {
  const s = useGarden();
  const [drawing, setDrawing] = useState(false);
  if (!s.current) return <p class="muted">先在工作室選一顆種子。</p>;
  return drawing ? <DrawNext onKept={() => setDrawing(false)} /> : <InnerEar from={s.current.mel} onDraw={() => setDrawing(true)} />;
}

// ── 換條路 (P1) ──
function HabitGame() {
  const s = useGarden();
  const [turn, setTurn] = useState(() => gym.pickTurn(randomSeed()));
  return (
    <div class="game">
      <p>覺得腦中又冒出熟悉的歌？那很正常。抽一個小限制，只改一個地方，換條路走：</p>
      <p class="challenge big"><Ico name="compass2" size={20} /> {turn.text}</p>
      <div class="row-wrap">
        <Btn sm kind="ghost" icon="dice" onClick={() => setTurn(gym.pickTurn(randomSeed(), turn.id))}>換一個</Btn>
        {turn.id === 'world' && <Btn sm onClick={() => s.setMode('studio')}>去換世界</Btn>}
        {turn.id === 'three' && <span class="muted">到「三個音的宇宙」玩一輪</span>}
      </div>
      {s.current ? (
        <>
          <p class="muted">在「{s.current.name}」上親手改（改的會長成新的一枝）：</p>
          <HabitEditor />
        </>
      ) : <p class="muted">先在工作室選一顆種子。</p>}
    </div>
  );
}
function HabitEditor() { return <Specimen compact />; }
