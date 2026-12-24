/** 遊樂場: five short games. No score and no right answer; what you make can be planted at any time. */
import { useEffect, useState } from 'preact/hooks';
import { engine } from '@core/audio/engine';
import { makeRng, randomSeed } from '@core/domain/rng';
import { Segmented, Switch } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { store, useStore } from '../app/store';
import { leadOf } from '../music/garden';
import { cuts, cutAt, DARES, edited, GAMES, harvest, hole, relayBack, relayNext, start, type Game, type GymState } from '../music/gym';
import { grow } from '../music/grow';
import { nearest, rungs } from '../music/harmony';
import { BAR, end, leafId, nameOf, phrase, type Leaf, type Phrase } from '../music/model';
import { SEEDS } from '../music/seeds';
import { slice } from '../music/transform';
import { bpmOf, leanOf, worldById } from '../music/worlds';
import type { Shoot } from '../music/evolve';
import { Act, Chips, Plant } from './bits';
import { phraseOf } from './Home';

const MATERIAL = ['vine-laundry', 'vine-window', 'vine-growing'];
export function startGame(game: Game, from?: { id: string | null; title: string; phrase: Phrase; bpm: number; lead: GymState['lead'] }) {
  const r = store.rev, sd = SEEDS.find((s) => s.id === MATERIAL[Math.floor(Date.now() / 1000) % MATERIAL.length]) ?? SEEDS[0];
  let base = from ?? (r?.phrase.notes.length ? { id: r.id, title: r.name, phrase: r.phrase, bpm: r.bpm, lead: r.lead } : null);
  store.stop(); store.tryout = null; store.batch = null; store.zone = null;
  if (!base) { const d = worldById(sd.world); store.commit({ ...store.g, worlds: { ...store.g.worlds, [store.g.world]: { id: sd.world, turn: sd.turn ?? 0 } } }, { history: false }); base = { id: null, title: sd.name, phrase: phraseOf(sd), bpm: d.bpm, lead: leadOf(d.timbre.lead) }; }
  const y = start(game, { from: base.id, title: base.title, phrase: base.phrase, lead: base.lead, bpm: base.bpm || bpmOf(store.world) }, randomSeed());
  store.home = false;
  store.commit({ ...store.g, mode: store.g.mode === 'guide' ? 'guide' : 'gym', gym: y as unknown as Record<string, unknown> }, { history: false });
}

/** Five small pictures of what your hand will do. */
const Art = ({ g }: { g: Game }) => {
  const leaf = (x: number, y: number, k = 1, c = 'v-body', d = '') => <path d={`M${x} ${y}c${5 * k} ${-9 * k} ${16 * k} ${-11 * k} ${25 * k} ${-6 * k}c${-4 * k} ${10 * k} ${-16 * k} ${13 * k} ${-25 * k} ${6 * k}z`} class={c} style={d ? { strokeDasharray: d } : undefined} />;
  return <svg viewBox="0 0 150 76" width="150" height="76" aria-hidden="true">
    {g === 'forbid' && <><path d="M6 60C24 56 30 38 48 40S70 48 80 34" class="v-stem" stroke-width="2.6" />{leaf(20, 52)}{leaf(50, 40)}<path d="M84 12c4 16 -3 34 1 54" stroke="#e5482f" stroke-width="3" stroke-linecap="round" fill="none" /><path d="M94 40C104 26 112 24 122 28S136 44 144 34" class="v-tendril" stroke-width="2" stroke-dasharray="1 6" /></>}
    {g === 'three' && [22, 66, 110].map((x, i) => <g>{leaf(x, 58 - i * 15, 1.15)}<path d={`M${x} ${58 - i * 15}C${x - 4} ${64 - i * 8} ${x + 2} 68 ${x - 2} 73`} class="v-stem" stroke-width="2.4" /></g>)}
    {g === 'half' && <><path d="M4 58C20 52 26 44 44 46M104 40C116 36 126 28 146 30" class="v-stem" stroke-width="2.6" />{leaf(14, 54)}{leaf(112, 36)}<path d="M52 22C66 17 86 19 97 23 100 38 97 52 95 60 80 63 64 62 53 58 49 46 50 34 52 22Z" fill="none" stroke="#8f877c" stroke-width="1.8" stroke-dasharray="4 5" /></>}
    {g === 'relay' && <><path d="M4 52C18 44 30 40 40 44S62 54 74 44" class="v-stem" stroke-width="2.6" />{leaf(12, 48)}{leaf(42, 46)}<path d="M76 43C90 34 100 44 112 36S134 22 146 28" fill="none" stroke="#e0a93b" stroke-width="2.6" stroke-linecap="round" />{leaf(88, 40, 1, 'is-ochre')}{leaf(116, 33, 1, 'is-ochre')}</>}
    {g === 'one' && <><path d="M6 60C30 54 56 50 80 48S124 42 146 44" class="v-stem" stroke-width="2.6" />{leaf(16, 57)}{leaf(98, 46)}<path d="M66 50C64 40 66 34 68 28" class="v-stem" stroke-width="2.4" />{leaf(68, 28, 1.1, 'is-red')}<path d="M60 50c5 -9 16 -11 25 -6 -4 10 -16 13 -25 6z" class="v-ghost" /></>}
  </svg>;
};
export function GymDoor({ onPick }: { onPick?: () => void }) {
  return <div class="vg-games" data-tour="games"><svg class="vg-games-wall" viewBox="0 0 1200 420" preserveAspectRatio="none" aria-hidden="true">{[74, 132, 196, 258, 318].map((y, i) => <path d={`M0 ${y}Q120 ${y + 5} 240 ${y + (i % 2)}T480 ${y}T720 ${y + 1}T960 ${y}T1200 ${y + 1}`} class="vg-wire is-core" />)}<path d="M0 386Q60 378 130 384T300 380T470 386T640 379T820 386T1010 380T1200 385V420H0Z" class="vg-soil" /></svg>{GAMES.map((g) => <button type="button" key={g.id} id={`game-${g.id}`} onClick={() => { startGame(g.id); onPick?.(); if (g.id !== 'three') void store.play(0); }}><Art g={g.id} /><b>{g.name}</b><span>{g.hint}</span></button>)}</div>;
}
export const plantGym = () => {
  const y = store.gym; if (!y) return;
  const p = harvest(y); if (!p.notes.length) { store.say('還沒有音可以種', 'warn'); return; }
  const g = store.g, name = GAMES.find((x) => x.id === y.game)!.name;
  store.gymPlant(p, y, name, g.mode === 'guide');
};
export function GymBed({ head, inGuide }: { head?: boolean; inGuide?: boolean }) {
  const s = useStore(), y = s.gym;
  if (!y) return null;
  if (head) return <div class="vg-gymhead">
    <Chips label="遊戲" again value={y.game} onChange={(g) => startGame(g, g === y.game || y.game === 'three' ? undefined : { id: y.from, title: y.title, phrase: y.orig, bpm: y.bpm, lead: y.lead })} options={GAMES} />
    <Act onClick={() => { store.stop(); store.setGym(null, false); }}>換材料</Act>
  </div>;
  return <section class="vg-bed vg-gym" aria-label="遊戲">
    {y.game === 'forbid' && <Forbid y={y} />}{y.game === 'three' && <Three y={y} />}{y.game === 'half' && <Half y={y} />}{y.game === 'relay' && <Relay y={y} />}{y.game === 'one' && <One y={y} />}
    {!inGuide && <div class="vg-gymfoot"><Act icon="undo" onClick={() => startGame(y.game, y.game === 'three' ? undefined : { id: y.from, title: y.title, phrase: y.orig, bpm: y.bpm, lead: y.lead })}>重來</Act><Act ink icon="vine" id="gym-plant" disabled={!harvest(y).notes.length} onClick={plantGym}>種進花園</Act></div>}
  </section>;
}
const put = (y: GymState) => store.setGym(y);
const AB = ({ y, a = '我的', b = '原本' }: { y: GymState; a?: string; b?: string }) => <Segmented label="聽哪一個" value={y.show ? 'b' : 'a'} onChange={(v) => { store.setGym({ ...y, show: v === 'b' }, false); void store.play(0); }} options={[{ value: 'a', label: a }, { value: 'b', label: b }]} />;

function Forbid({ y }: { y: GymState }) {
  const c = cuts(y.orig), i = Math.max(0, c.indexOf(y.a)), used = y.draft.notes.some((n) => n.s >= y.a), go = (k: number) => put(cutAt(y, c[k]));
  return <>
    <div class="vg-row"><p class="vg-ask">{y.dare ?? '後面不給看了。你會怎麼接？'}</p><Act icon="dice" onClick={() => { const o = DARES.filter((d) => d !== y.dare); store.setGym({ ...y, dare: o[randomSeed() % o.length] }, false); }}>給個條件</Act>{y.dare && <Act onClick={() => store.setGym({ ...y, dare: undefined }, false)}>不要條件</Act>}</div>
    <div class="vg-row is-second"><Act icon="play" onClick={() => void store.play(0)}>從頭聽</Act><Act icon="left" disabled={i <= 0 || used} onClick={() => go(i - 1)}>早點停</Act><Act icon="right" disabled={i >= c.length - 1 || used} onClick={() => go(i + 1)}>晚點停</Act><AB y={y} /></div>
  </>;
}
function Half({ y }: { y: GymState }) {
  const s = useStore(), half = y.orig.len <= BAR ? BAR / 2 : BAR, n = Math.round(y.orig.len / half), empty = !y.draft.notes.some((x) => x.s >= y.a && x.s < y.b);
  const ask = () => offerTurns(slice(y.draft, 0, y.a || y.b), y.a || 0, y.b - y.a, y.a === 0 ? y.orig : undefined);
  return <>
    <div class="vg-row"><p class="vg-ask">洞裡填什麼都可以，留空也可以。</p><Chips label="洞在哪裡" value={y.b - y.a === half ? y.a / half : null} onChange={(k) => { store.cands = null; put(hole(y, k * half, (k + 1) * half)); }} options={Array.from({ length: n }, (_, k) => ({ id: k, name: half === BAR ? `第 ${k + 1} 小節` : `第 ${Math.floor(k / 2) + 1} 小節${k % 2 ? '後半' : '前半'}` }))} /></div>
    <Cands y={y} onTake={(p) => put({ ...y, draft: p })} />
    <div class="vg-row is-second"><Act icon="play" onClick={() => void store.play(0)}>從頭聽</Act><Act icon="sparkle" onClick={() => { store.cands = ask(); store.emit(); }}>{s.cands ? '換幾個提議' : '給幾個提議'}</Act>{!empty && <Act icon="erase" onClick={() => put({ ...y, draft: phrase(y.draft.len, y.draft.notes.filter((x) => x.s < y.a || x.s >= y.b)) })}>清空這個洞</Act>}<AB y={y} /></div>
  </>;
}
/** 2–4 ways to fill [a, a+len), written over the chords there and heard in place. */
function offerTurns(before: Phrase, a: number, len: number, after?: Phrase): Shoot[] {
  const g = store.ground, lean = leanOf(store.world), src = before.notes.length ? before : after ?? store.gym!.orig;
  const bars = Math.max(1, Math.ceil(len / BAR));
  // written as a continuation of what stands before the gap, on the chords that really sound there
  const base: Phrase = before.notes.length ? { len: Math.max(BAR, before.len), notes: before.notes } : { len: Math.max(BAR, src.len), notes: src.notes };
  const x = grow(base, before.notes.length ? g : g, lean, { bars, seed: randomSeed(), count: 6, dir: null });
  return x.shoots.map((q) => ({ ...q, phrase: phrase(len, slice(q.phrase, base.len, Math.min(q.phrase.len, base.len + len)).notes.map((n) => ({ ...n, id: leafId(), p: before.notes.length ? n.p : fit(n.p, a + n.s) }))) })).filter((q, i, l) => q.phrase.notes.length && l.findIndex((o) => sig(o.phrase) === sig(q.phrase)) === i).slice(0, 4);
}
const sig = (p: Phrase) => p.notes.map((n) => `${n.s}:${n.p}`).join();
const fit = (p: number, t: number) => { const g = store.ground; return g.free ? p : nearest(rungs(g, t, p - 7, p + 7), p); };
function Cands({ y, onTake }: { y: GymState; onTake: (p: Phrase) => void }) {
  const s = useStore(), c = s.cands, [pick, setPick] = useState<string | null>(null);
  useEffect(() => setPick(null), [c]);
  if (!c) return null;
  const inPlace = (q: Shoot): Phrase => phrase(y.draft.len, [...y.draft.notes.filter((n) => n.s < y.a || n.s >= y.b).map((n) => (n.s < y.a && end(n) > y.a ? { ...n, d: y.a - n.s } : n)), ...q.phrase.notes.map((n) => ({ ...n, s: n.s + y.a }))]);
  const cur = c.find((q) => q.id === pick);
  return <div class="vg-shootrow">{c.map((q) => <Plant key={q.id} phrase={q.phrase} pot={false} w={132} h={74} shift={y.a} label={q.aim} on={pick === q.id} sounding={pick === q.id} onPress={() => { setPick(q.id); store.live = inPlace(q); store.emit(); void store.play(Math.max(0, Math.floor(y.a / BAR) * BAR - BAR)); }} />)}{cur ? <Act ink icon="check" id="cand-take" onClick={() => { store.cands = null; onTake(inPlace(cur)); }}>用這個</Act> : <p class="vg-said">先聽，不選也可以</p>}<Act onClick={() => { store.cands = null; store.live = null; store.resync(); store.emit(); }}>都不要</Act></div>;
}
function Three({ y }: { y: GymState }) {
  const s = useStore(), set = [...(y.set ?? [])].sort((a, b) => a - b), rng = () => makeRng(randomSeed());
  const move = (i: number, k: number) => { const l = s.ground.free ? null : rungs(s.ground, 0, set[i] - 14, set[i] + 14), p = l ? (k > 0 ? l.find((q) => q > set[i]) : [...l].reverse().find((q) => q < set[i])) ?? set[i] : set[i] + k; if (set.includes(p)) return; const old = set[i]; put({ ...y, set: set.map((q, j) => (j === i ? p : q)), draft: { ...y.draft, notes: y.draft.notes.map((n) => (n.p === old ? { ...n, p } : n)) } }); void store.ping(p); };
  const tap = (p: number) => {
    void store.ping(p);
    const g = s.settings.grid || 240, len = y.draft.len;
    let t: number;
    if (s.playing) t = Math.round((engine.position() % len) / g) * g; else { const l = y.draft.notes[y.draft.notes.length - 1]; t = l ? Math.ceil((l.s + l.d) / g - 1e-6) * g : 0; }
    if (t >= len) { if (!s.playing) { store.say('寫滿了。按播放聽聽看，或拿掉一些音', 'info'); return; } t = 0; }
    const n: Leaf = { id: leafId(), s: t, d: Math.min(len - t, g) - 24, p, v: 0.76 };
    const cut = y.draft.notes.filter((o) => o.s !== t).map((o) => (o.s < t && end(o) > t ? { ...o, d: t - o.s } : o));
    const r = edited(y, phrase(len, [...cut, n]), '按了一個音'); if (typeof r !== 'string') put(r);
  };
  const toys = y.draft.notes.length > 1;
  const newPitch = () => { const r = rng(), pool = y.octaves ? [...set, ...set.map((p) => p + 12)] : set; put({ ...y, draft: { ...y.draft, notes: y.draft.notes.map((n, i, a) => { const o = pool.filter((p) => p !== a[i].p || pool.length < 2); return { ...n, p: r.next() < 0.3 ? n.p : r.pick(o) }; }) } }); void store.audition(0); };
  const newTime = () => { const r = rng(), k = y.draft.notes.length, cells = Math.max(k, Math.round(y.draft.len / 480) - 2), at = new Set<number>([0]); while (at.size < Math.min(k, cells)) at.add(r.int(1, cells - 1)); const ts = [...at].sort((a, b) => a - b), grid = y.draft.len / (cells + 2); put({ ...y, draft: phrase(y.draft.len, y.draft.notes.slice(0, ts.length).map((n, i) => { const t = Math.round((ts[i] * grid) / 240) * 240, e = i + 1 < ts.length ? Math.round((ts[i + 1] * grid) / 240) * 240 : y.draft.len; return { ...n, s: t, d: Math.max(100, Math.min(e - t, r.pick([480, 720, 960])) - 24), c: undefined }; }).filter((n, i, a) => !i || n.s > a[i - 1].s)) }); void store.audition(0); };
  return <>
    <div class="vg-pads">{set.map((p, i) => <div class="vg-pad" key={i}><button type="button" class="vg-padkey" aria-label={`按 ${nameOf(p)}`} onPointerDown={(e) => { e.preventDefault(); tap(p); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(p); } }}><svg viewBox="0 0 120 64" aria-hidden="true"><path d={PADS[i % PADS.length]} class="v-under" transform="translate(4 4)" /><path d={PADS[i % PADS.length]} class="v-body" /></svg><b>{nameOf(p)}</b></button><span><button type="button" aria-label="這個音低一點" onClick={() => move(i, -1)}><Icon name="down" size={18} /></button><button type="button" aria-label="這個音高一點" onClick={() => move(i, 1)}><Icon name="up" size={18} /></button></span></div>)}
      {set.length < 5 && <Act icon="plus" onClick={() => { const hi = set[set.length - 1], l = s.ground.free ? [hi + 2] : rungs(s.ground, 0, set[0] - 12, hi + 12).filter((q) => !set.includes(q)); const p = l.find((q) => q > set[0] && q < hi) ?? l.find((q) => q > hi) ?? hi + 2; put({ ...y, set: [...set, p] }); void store.ping(p); }}>{set.length === 3 ? '加第四個音' : '加第五個音'}</Act>}{set.length > 3 && <Act icon="minus" onClick={() => { const last = y.set![y.set!.length - 1]; put({ ...y, set: y.set!.slice(0, -1), draft: { ...y.draft, notes: y.draft.notes.filter((n) => n.p !== last) } }); }}>少一個音</Act>}</div>
    <div class="vg-row is-second"><Act disabled={!toys} onClick={newPitch}>節奏不變，換音高</Act><Act disabled={!toys} onClick={newTime}>音高不變，換節奏</Act><Switch label="可以高低八度" checked={!!y.octaves} onChange={(octaves) => put({ ...y, octaves })} />{y.draft.notes.length > 0 && <Act icon="erase" onClick={() => put({ ...y, draft: { ...y.draft, notes: [] } })}>清空</Act>}</div>
  </>;
}
const PADS = ['M6 44C16 12 56 2 112 14 106 46 58 64 6 44Z', 'M8 30C30 4 80 0 114 26 92 58 38 66 8 30Z', 'M4 18C44 2 98 10 114 46 74 64 22 58 4 18Z', 'M10 52C12 20 60 4 114 8 116 40 66 66 10 52Z', 'M6 26C36 14 86 14 116 34 86 56 32 58 6 26Z'];
function Relay({ y }: { y: GymState }) {
  useStore(); const t = y.turns ?? [], mine = !t.length || t[t.length - 1].who === 'it', wrote = y.draft.notes.some((n) => n.s >= y.a), max = y.b / BAR >= 32;
  const its = (z: GymState) => { store.cands = offerTurns(slice(z.draft, Math.max(0, z.a - (z.bars ?? 1) * BAR * 2), z.a), z.a, z.b - z.a); };
  const done = () => { const z = relayNext(y, 'you'); store.setGym(z); its(z); store.emit(); };
  return <>
    <div class="vg-row"><p class="vg-ask">{mine ? (t.length ? '輪到你，在空白的地方回它一句。' : '你先開口。') : '它想了幾種回法，挑一個。'}</p>
      {mine && <Segmented label="一輪多長" value={(y.b - y.a) / BAR} onChange={(b) => put({ ...y, bars: b, b: y.a + b * BAR, draft: { len: y.a + b * BAR, notes: y.draft.notes.filter((n) => n.s < y.a + b * BAR) } })} options={[1, 2, 4].map((b) => ({ value: b, label: `${b} 小節` }))} />}
      {t.length === 1 && !wrote && <Act icon="flipv" onClick={() => put({ ...y, turns: [], a: 0, b: (y.bars ?? 1) * BAR, draft: { len: (y.bars ?? 1) * BAR, notes: [] } })}>換我先說</Act>}</div>
    {!mine && <Cands y={y} onTake={(p) => put(relayNext({ ...y, draft: p }, 'it', p))} />}
    <div class="vg-row is-second"><Act icon="play" onClick={() => void store.play(0)}>從頭聽</Act>{mine ? <Act ink icon="reply" id="relay-done" disabled={max} onClick={done}>{wrote ? '換它' : '我不說話，換它'}</Act> : <Act icon="dice" onClick={() => { its(y); store.emit(); }}>再想幾個</Act>}<Act icon="undo" disabled={t.length < 2} onClick={() => { store.cands = null; put(relayBack(y)); }}>回上一輪</Act>{max && <p class="vg-said">32 小節了，種進花園再繼續吧</p>}</div>
  </>;
}
function One({ y }: { y: GymState }) {
  const st = y.steps ?? [];
  return <>
    <div class="vg-row"><p class="vg-ask">{st.length ? `改了 ${st.length} 次。還想動哪一個音？` : '挑一個音，只動它。'}</p>{st.length > 0 && <AB y={y} a="改後" b="改前" />}<Switch label="不限一個" checked={!!y.free} onChange={(free) => store.setGym({ ...y, free }, false)} /></div>
    {st.length > 0 && <div class="vg-shootrow">{[...st, y.draft].map((p, i) => <Plant key={i} phrase={p} pot={false} w={124} h={66} label={i ? `改了 ${i} 次` : '原本'} name={i === 0 ? '原本' : i === st.length ? '現在' : undefined} on={i === st.length} onPress={() => { if (i < st.length) { put({ ...y, draft: p, steps: st.slice(0, i), show: false }); } void store.play(0); }} />)}</div>}
  </>;
}
