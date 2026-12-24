/** 帶我做: one question at a time, a few answers each. Every step works on the same garden, so leaving halfway loses nothing. */
import { useState } from 'preact/hooks';
import { Segmented } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { sendTo } from '../app/io';
import { store, useStore } from '../app/store';
import { FORMS } from '../music/grow';
import { BAR, end, phrase, type Phrase } from '../music/model';
import { climb } from '../music/harmony';
import { SEEDS } from '../music/seeds';
import { WORLDS } from '../music/worlds';
import { returnOf } from '../music/exchange';
import { Act, Chips } from './bits';
import { GrowPane, LockRow, Shoots, StripPane, VaryPane } from './Bed';
import { GymBed, GymDoor, plantGym } from './GymUI';
import { blankSeed, Shelf } from './Home';
import { WorldCards, worldNote } from './Panels';
import { Stage } from './Stage';
import { ui } from './ui';

type StepId = 'seed' | 'own' | 'backing' | 'game' | 'world' | 'vary' | 'keep' | 'touch' | 'next' | 'journey' | 'home';
type PathId = 'blank' | 'mine' | 'backing' | 'stuck';
export const PATHS: Record<PathId, { name: string; steps: StepId[] }> = {
  blank: { name: '沒有靈感', steps: ['seed', 'world', 'vary', 'keep', 'touch', 'next', 'journey', 'home'] },
  mine: { name: '有一小段', steps: ['own', 'touch', 'next', 'journey', 'home'] },
  backing: { name: '有伴奏', steps: ['backing', 'seed', 'vary', 'touch', 'journey', 'home'] },
  stuck: { name: '想換個耳朵', steps: ['game', 'touch', 'vary', 'next', 'home'] },
};
const ASK: Record<StepId, string> = {
  seed: '哪一顆，你想再聽一次？', own: '你的旋律從哪裡來？', backing: '帶一段喜歡的伴奏進來', game: '先玩一下，不用想好不好聽', world: '讓它長在哪裡？', vary: '它還可以是什麼樣子？',
  keep: '有哪裡是你想留著的？', touch: '動一個音，讓它變成你的', next: '接下來，想怎麼說？', journey: '把它說完', home: '讓它在哪裡繼續生活？',
};
const SKIPPABLE = new Set<StepId>(['world', 'vary', 'keep', 'touch', 'next', 'journey']);
interface GuideState { path: PathId; step: number; at: Array<string | null>; few: number }
const read = (): GuideState | null => { const x = store.g.guide as unknown as GuideState | null; return x && PATHS[x.path] ? x : null; };
const write = (p: Partial<GuideState>) => { const x = read(); if (x) store.commit({ ...store.g, guide: { ...x, ...p } as never }, { history: false }); };

ui.guide = (path) => {
  store.stop(); store.tryout = null; store.batch = null; store.zone = null; store.playStrip = false; store.locks = {}; store.home = false;
  // an answer picked on the front page starts a new walk; what is already in the garden stays
  store.commit({ ...store.g, mode: 'guide', gym: path === 'stuck' ? null : store.g.gym, guide: { path, step: 0, at: [null], few: 0 } as never }, { history: false });
};
let sow: (() => void) | null = null;
function clear() { store.stop(); store.tryout = null; store.batch = null; store.zone = null; store.compare = null; store.playStrip = false; store.live = null; store.cands = null; }
function go(k: number, skip = false) {
  const x = read()!, cur = store.g.sel, at = [...x.at];
  clear();
  if (k < x.step) { at[x.step] = cur; write({ step: k, at }); if (at[k] && store.g.revs[at[k]!]) store.choose(at[k]!); return; }
  // coming forward again without having changed anything: what you had there is still there
  const kept = !skip && cur === at[x.step] && at[k] && store.g.revs[at[k]!] ? at[k] : cur;
  at[k] = kept; at.length = Math.max(at.length, k + 1);
  write({ step: k, at });
  if (kept && kept !== cur) store.choose(kept);
}
export function leaveGuide() { clear(); store.home = !store.g.order.length; store.commit({ ...store.g, mode: 'garden' }, { history: false }); }

export function Guide() {
  const s = useStore(), x = read();
  const [, tick] = useState(0);
  if (!x) return null;
  const path = PATHS[x.path], step = path.steps[Math.min(x.step, path.steps.length - 1)], r = s.rev, v = s.view(), last = x.step >= path.steps.length - 1;
  const b = s.batch, pick = b && !b.parent && b.pick && b.shoots.length > 0;
  const seeds = SEEDS.filter((_, i) => i % 6 === x.few % 6).slice(0, 6), staged = step !== 'seed' && step !== 'home' && !(step === 'own' && !r) && !(step === 'backing') && !(step === 'game' && !s.gym);
  const next = () => {
    if (step === 'seed') { if (!s.tryout || !sow) return; sow(); store.commit({ ...store.g, mode: 'guide' }, { history: false }); }
    else if (step === 'game') plantGym();
    else if (pick) store.adopt(true);
    else if (step === 'journey' && s.playStrip) store.stripToRev();
    go(x.step + 1);
  };
  const ready = step === 'seed' ? !!s.tryout : step === 'own' ? !!r?.phrase.notes.length : step === 'backing' ? !!s.world.mine : step === 'game' ? !!s.gym?.draft.notes.length : !!r?.phrase.notes.length;
  const label = step === 'seed' ? '種這顆' : step === 'game' ? '種進花園' : pick ? '用這一株' : step === 'journey' && s.playStrip ? '就是這一段' : '下一步';
  return (
    <div class={`vg-guide is-${step}`}>
      <div class="vg-guide-head">
        <Trail n={path.steps.length} at={x.step} />
        <h2>{ASK[step]}</h2>
        <Act icon="close" onClick={leaveGuide}>離開</Act>
      </div>
      {staged && v && <Stage view={v} />}
      <div class="vg-guide-body">
        {step === 'seed' && <><Shelf few={seeds.map((q) => q.id)} pick={(f) => { sow = f; }} /><div class="vg-row is-mid"><Act onClick={() => { store.endTry(); write({ few: x.few + 1 }); }}>換幾顆</Act><Act icon="pencil" onClick={() => { blankSeed(); store.commit({ ...store.g, mode: 'guide', guide: { ...x, step: x.step, at: x.at } as never }, { history: false }); const k = path.steps.indexOf('touch'); go(k > 0 ? k : x.step + 1, true); }}>我想自己畫</Act></div></>}
        {step === 'own' && <div class="vg-own"><Act ink={!r} icon="pencil" onClick={() => { blankSeed(); store.commit({ ...store.g, mode: 'guide' }, { history: false }); }}>{r ? '重畫一條' : '在這裡畫'}</Act><Act icon="upload" onClick={() => ui.pickFile()}>匯入檔案</Act>{r && !r.phrase.notes.length && <p>在上面按住拖過去，放開就有聲音。</p>}</div>}
        {step === 'backing' && <><div class="vg-own"><Act ink={!s.world.mine} icon="upload" onClick={() => { ui.aim = 'backing'; ui.pickFile(); }}>匯入 02 或 04 的檔案</Act><p>或先借一個現成的地方：</p></div><WorldCards />{s.world.mine && <p class="vg-said">{worldNote(s.world, BAR * 4)}</p>}</>}
        {step === 'game' && (s.gym ? <GymBed inGuide /> : <GymDoor />)}
        {step === 'world' && <><WorldCards few={x.few % 2 ? ['zero', 'desert', 'planet', 'open'] : pickWorlds(r?.op.params?.seed as string | undefined)} /><div class="vg-row"><Act onClick={() => write({ few: x.few + 1 })}>看別的地方</Act><p class="vg-said">{`${WORLDS.find((w) => w.id === s.world.id && !s.world.mine)?.hint ?? ''}。旋律一個音都沒有動`}</p></div></>}
        {step === 'vary' && <VaryPane few />}
        {step === 'keep' && <><div class="vg-row"><LockRow /><Act icon="vine" onClick={() => store.vary()}>照這樣再長一批</Act></div><Shoots kind="vary" few /></>}
        {step === 'touch' && <Touch />}
        {step === 'next' && <GrowPane few />}
        {step === 'journey' && <Journey />}
        {step === 'home' && r && <><div class="vg-ends">
          <button type="button" onClick={() => { if (!r.fav) store.favour(); leaveGuide(); }}><Icon name="vine" size={26} /><b>留在花園</b><span>收藏起來，之後再長</span></button>
          {returnOf(s.g, r.id) ? <button type="button" onClick={() => void sendTo('04', r, false)}><Icon name="reply" size={26} /><b>回到 04</b><span>放回原本那一段</span></button> : <button type="button" onClick={() => void sendTo('04', r, false)}><Icon name="layers" size={26} /><b>去 04</b><span>拼成一首歌</span></button>}
          <button type="button" onClick={() => void sendTo('01', r, true)}><Icon name="pencil" size={26} /><b>去 01</b><span>連伴奏一起繼續畫</span></button>
          <button type="button" onClick={() => void sendTo('03', r, true)}><Icon name="drum" size={26} /><b>去 03</b><span>配上節奏</span></button>
          <button type="button" onClick={() => ui.open('export')}><Icon name="download" size={26} /><b>帶走</b><span>聲音檔或 MIDI</span></button>
        </div>{v && <Stage view={v} />}</>}
      </div>
      <div class="vg-guide-foot">
        <Act icon="left" disabled={!x.step} onClick={() => go(x.step - 1)}>上一步</Act>
        <span class="vg-guide-mid">{SKIPPABLE.has(step) && !pick && <Act onClick={() => go(x.step + 1, true)}>跳過</Act>}{step === 'backing' && !s.world.mine && <Act onClick={() => go(x.step + 1, true)}>用「{WORLDS.find((w) => w.id === s.world.id)?.name}」</Act>}</span>
        {!last && <Act ink icon="right" id="guide-next" disabled={!ready} onClick={() => { next(); tick((n) => n + 1); }}>{label}</Act>}
      </div>
    </div>
  );
}
const pickWorlds = (seed?: string) => { const own = SEEDS.find((s) => s.id === seed)?.world ?? 'greenhouse'; return [own, ...['greenhouse', 'jazz', 'city', 'sea', 'storm'].filter((w) => w !== own)].slice(0, 4); };
/** Progress as leaves along one stem. */
function Trail({ n, at }: { n: number; at: number }) { const w = n * 24 + 8; return <svg width={w} height="26" viewBox={`0 0 ${w} 26`} role="img" aria-label={`第 ${at + 1} 步，共 ${n} 步`}><path d={`M3 18${Array.from({ length: n }, (_, i) => `q12 ${i % 2 ? 5 : -5} 24 0`).join('')}`} class="v-stem" stroke-width="2" opacity="0.45" />{Array.from({ length: n }, (_, i) => <path d={i % 2 ? `M${10 + i * 24} 18c1 7 8 9 15 6 -2 -7 -9 -9 -15 -6z` : `M${10 + i * 24} 17c0 -8 8 -11 15 -9 -1 8 -8 12 -15 9z`} class={i < at ? 'v-body' : i === at ? 'is-red' : 'is-pale'} />)}</svg>; }

/** One-press edits for a hand that does not know where to start. Each touches one place and can be undone. */
function Touch() {
  const s = useStore(), r = s.rev; if (!r) return null;
  const ns = r.phrase.notes, g = s.ground, set = (p: Phrase, w: string) => { store.hand(p, w); void store.play(0); }, one = (i: number, to: object) => phrase(r.phrase.len, ns.map((n, k) => (k === i ? { ...n, ...to } : n)));
  const peak = ns.reduce((b, n, i) => (n.p > ns[b].p ? i : b), 0), last = ns.length - 1, mid = Math.floor(ns.length / 2);
  return <div class="vg-own">{!ns.length ? <p>在上面按住拖過去，放開就有聲音。</p> : <>
    <Act onClick={() => set(one(peak, { p: climb(g, ns[peak].s, ns[peak].p, 1) }), '最高的音再高一點')}>最高的音，再高一點</Act>
    <Act disabled={end(ns[last]) >= r.phrase.len} onClick={() => set(one(last, { d: r.phrase.len - ns[last].s }), '最後一個音拉到底')}>最後一個音，留久一點</Act>
    <Act disabled={ns.length < 3} onClick={() => set(phrase(r.phrase.len, ns.filter((_, i) => i !== mid)), '中間安靜一下')}>中間安靜一下</Act>
    <Act disabled={ns.length < 2} onClick={() => set(one(1, { p: ns[0].p, c: undefined }), '前兩個音一樣')}>前兩個音，唱一樣的</Act>
    <p class="vg-said">也可以直接拖葉子</p></>}</div>;
}
function Journey() {
  const s = useStore(), r = s.rev, [bars, setBars] = useState(0); if (!r) return null;
  const own = r.phrase.len / BAR, ok = [4, 8, 16].filter((b) => { const k = b / own; return k >= 1 && Number.isInteger(Math.log2(k)); }), b = ok.includes(bars) ? bars : ok.includes(own * 4) ? own * 4 : ok[ok.length - 1] ?? 0;
  return <>
    <div class="vg-row">{ok.length > 1 && <Segmented label="多長" value={b} onChange={(n) => { setBars(n); if (s.form && s.playStrip) store.layForm(s.form, n); }} options={ok.map((n) => ({ value: n, label: `${n} 小節` }))} />}<Chips label="怎麼走" again value={s.playStrip ? s.form : null} onChange={(f) => store.layForm(f, b || undefined)} options={FORMS} /></div>
    {s.playStrip ? <StripBand /> : <p class="vg-said">{s.form ? '' : '選一種走法，第一句會保持原樣。'}</p>}
  </>;
}
const StripBand = () => <StripPane few />;
