/** 育苗室: shelves of living seeds. Press one and it sings; plant the one you want to hear again. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { patchFromTimbre, timbreById } from '@core/audio/patches';
import { randomSeed } from '@core/domain/rng';
import { listStamps, type PrivateStamp } from '@core/storage/db';
import { Segmented } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { store, useStore } from '../app/store';
import * as G from '../music/garden';
import { ENGINE, BAR } from '../music/model';
import { KINDS, SEEDS, seedPhrase, type Kind, type Seed } from '../music/seeds';
import { privatePhrase, roll, SOW_STAMPS, stampPhrase } from '../music/sow';
import { bpmOf, worldById, type World } from '../music/worlds';
import { Act, Chips, Plant } from './bits';
import { ui } from './ui';
import { listGardens } from '../app/db';

type From = 'seed' | 'stamp' | 'dice' | 'mine';
const seedPhrases = new Map(SEEDS.map((s) => [s.id, seedPhrase(s)]));
export const phraseOf = (s: Seed) => seedPhrases.get(s.id)!;

export function Shelf(props: { pick?: (plant: () => void, name: string) => void; few?: string[] }) {
  const s = useStore();
  const [from, setFrom] = useState<From>('seed');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [dice, setDice] = useState(() => randomSeed());
  const [mine, setMine] = useState<PrivateStamp[]>([]);
  const w: World = s.world;
  useEffect(() => { if (from === 'stamp') void listStamps().then((l) => setMine(l.filter((x) => x.role === 'lead' || x.role === 'form'))).catch(() => setMine([])); }, [from]);
  const rolls = useMemo(() => (from === 'dice' ? roll(w, dice) : []), [from, dice, w]);
  const stamps = useMemo(() => (from === 'stamp' ? SOW_STAMPS.map((x) => ({ x, p: stampPhrase(x, w) })) : []), [from, w]);
  const cur = s.tryout?.key ?? null, on = (k: string) => cur === k;
  const seeds = props.few ? props.few.map((id) => SEEDS.find((x) => x.id === id)!) : SEEDS.filter((x) => kind === 'all' || x.kind === kind);
  const lead = (t = 'amber') => ({ patch: patchFromTimbre(timbreById(t) ?? timbreById('amber')!, `cw-${t}`), gain: 0.8, name: '主旋律', timbre: t });
  const sow = () => {
    const t = store.tryout; if (!t) return;
    const [k, ...rest] = t.key.split(':'), id = rest.join(':');
    if (k === 'seed') { const sd = SEEDS.find((x) => x.id === id)!; store.plantSeed(sd); }
    else if (k === 'stamp') { const st = SOW_STAMPS.find((x) => x.id === id)!; store.plantPhrase(t.phrase, { name: st.name, op: { kind: 'seed', engine: `01-stamp`, params: { stamp: id } }, lead: t.lead, bpm: t.bpm, world: t.world }); }
    else if (k === 'own') { const st = mine.find((x) => x.id === id)!; store.plantPhrase(t.phrase, { name: st.name, op: { kind: 'seed', engine: '01-stamp', params: { stamp: id } }, lead: t.lead, bpm: t.bpm, world: t.world }); }
    else if (k === 'dice') { const r = rolls.find((x) => x.id === id)!; store.plantPhrase(t.phrase, { name: r.name, op: { kind: 'seed', engine: '01-dice', seed: r.seed, params: { dice: id } }, lead: t.lead, bpm: t.bpm, world: t.world }); }
    else if (k === 'rev') { const r = s.g.revs[id]; store.tryout = null; store.stop(); store.home = false; store.choose(r.id); }
  };
  useEffect(() => { props.pick?.(sow, s.tryout?.key ?? ''); });
  const favs = s.g.order.map((id) => s.g.revs[id]).filter((r) => r.fav);
  return (
    <div class="vg-shelfbox">
      {!props.few && (
        <div class="vg-shelfbar">
          <Segmented label="從哪裡選種" value={from} onChange={(v) => { store.endTry(); setFrom(v); }} options={[{ value: 'seed', label: '種子' }, { value: 'stamp', label: '印章' }, { value: 'dice', label: '骰子' }, ...(favs.length ? [{ value: 'mine' as const, label: '標本' }] : [])]} />
          {from === 'seed' && <Chips label="種類" value={kind} onChange={(k) => setKind(k)} options={[{ id: 'all' as const, name: '全部' }, ...KINDS]} />}
          {from === 'dice' && <Act icon="dice" onClick={() => { store.endTry(); setDice(randomSeed()); }}>再擲</Act>}
          {s.g.order.length > 0 && from === 'seed' && <button type="button" class={`vg-chip${s.settings.same ? ' is-on' : ''}`} aria-pressed={s.settings.same} onClick={() => { store.setting({ same: !s.settings.same }); store.emit(); }}>用同一段伴奏聽</button>}
        </div>
      )}
      <div class={`vg-shelf${props.few ? ' is-few' : ''}`} data-shelf>
        {from === 'seed' && seeds.map((x) => <Plant key={x.id} id={`seed-${x.id}`} phrase={phraseOf(x)} kind={x.kind} name={x.name} on={on(`seed:${x.id}`)} sounding={on(`seed:${x.id}`)} onPress={() => (on(`seed:${x.id}`) && s.playing ? store.pause() : store.trySeed(x))} />)}
        {from === 'stamp' && [...mine.map((x) => ({ k: `own:${x.id}`, name: x.name, p: privatePhrase(x), t: x.timbre, kind: 'answer' as const })), ...stamps.map(({ x, p }) => ({ k: `stamp:${x.id}`, name: x.name, p, t: x.timbre, kind: 'plain' as const }))].map((q) => <Plant key={q.k} phrase={q.p} kind={q.kind} name={q.name} on={on(q.k)} sounding={on(q.k)} onPress={() => (on(q.k) && s.playing ? store.pause() : store.tryPhrase(q.k, q.p, lead(q.t), bpmOf(w), w))} />)}
        {from === 'dice' && rolls.map((r) => <Plant key={r.id} phrase={r.phrase} kind="odd" name={r.name} on={on(`dice:${r.id}`)} sounding={on(`dice:${r.id}`)} onPress={() => (on(`dice:${r.id}`) && s.playing ? store.pause() : store.tryPhrase(`dice:${r.id}`, r.phrase, lead(worldById(w.id).timbre.lead), bpmOf(w), w))} />)}
        {from === 'mine' && favs.map((r) => <Plant key={r.id} phrase={r.phrase} kind="answer" name={r.name} on={on(`rev:${r.id}`)} sounding={on(`rev:${r.id}`)} onPress={() => (on(`rev:${r.id}`) && s.playing ? store.pause() : store.tryPhrase(`rev:${r.id}`, r.phrase, r.lead, r.bpm, w))} />)}
      </div>
      {s.tryout && !props.pick && <div class="vg-sow"><Act icon={s.playing ? 'stop' : 'play'} label={s.playing ? '停止' : '再聽'} onClick={() => (s.playing ? store.stop() : void store.play(0))} /><span class="vg-sow-name">{nameOfKey(s.tryout.key, rolls)}</span><Act ink icon="vine" id="sow" onClick={sow}>{s.tryout.key.startsWith('rev:') ? '打開' : '種下'}</Act></div>}
    </div>
  );
  function nameOfKey(k: string, rs: typeof rolls) { const id = k.slice(k.indexOf(':') + 1); return SEEDS.find((x) => x.id === id)?.name ?? SOW_STAMPS.find((x) => x.id === id)?.name ?? mine.find((x) => x.id === id)?.name ?? rs.find((x) => x.id === id)?.name ?? s.g.revs[id]?.name ?? ''; }
}

export function blankSeed(bars = 2) { const w = store.world; store.plantPhrase({ len: bars * BAR, notes: [] }, { name: '我畫的', op: { kind: 'hand', name: '親手播種', engine: ENGINE }, world: w, bpm: store.rev?.bpm ?? bpmOf(w), lead: store.rev?.lead ?? G.leadOf('amber') }); }

export function Home() {
  const s = useStore();
  const [old, setOld] = useState<G.Garden[]>([]);
  useEffect(() => { void listGardens().then(setOld).catch(() => setOld([])); }, []);
  const last = old.find((g) => g.id !== s.g.id && g.order.length);
  return (
    <main class="vg-home">
      <div class="vg-doors" data-tour="doors">
        <button type="button" class="vg-door" onClick={() => ui.guide('blank')}><Door k="none" /><span>我沒有靈感</span></button>
        <button type="button" class="vg-door" onClick={() => ui.guide('mine')}><Door k="some" /><span>我有一小段旋律</span></button>
        <button type="button" class="vg-door" onClick={() => ui.guide('backing')}><Door k="back" /><span>我有喜歡的伴奏</span></button>
        <button type="button" class="vg-door" onClick={() => ui.guide('stuck')}><Door k="same" /><span>我老是想到熟悉的歌</span></button>
        <button type="button" class="vg-door is-own" onClick={() => blankSeed()}><Icon name="pencil" size={22} /><span>自己畫</span></button>
        {s.g.order.length ? <button type="button" class="vg-door is-own" onClick={() => { store.endTry(); store.set({ home: false }); }}><Icon name="vine" size={22} /><span>回到花園</span></button>
          : last && <button type="button" class="vg-door is-own" data-last onClick={() => store.open(last)}><Icon name="vine" size={22} /><span>繼續「{last.title.slice(0, 10)}」</span></button>}
      </div>
      <Shelf />
    </main>
  );
}
/** Four small prints, one for each state of mind. */
function Door({ k }: { k: 'none' | 'some' | 'back' | 'same' }) {
  const stem = 'M20 45C18 37 21 31 20 24';
  return (
    <svg width="58" height="52" viewBox="0 0 58 52" aria-hidden="true">
      <path d="M4 46Q18 42 30 45T55 44" fill="none" stroke="#b9a88a" stroke-width="2.4" stroke-linecap="round" />
      {k === 'none' && <><path d="M23 45C22 38 25 31 32 31 39 31 41 38 40 45Z" fill="#7a4e2d" /><path d="M31 31C30 26 32 21 36 19" class="v-stem" stroke-width="2.4" /><path d="M36 19C41 12 48 13 50 15 47 21 41 22 36 19Z" class="v-body" /></>}
      {k === 'some' && <><path d={`${stem}C19 16 26 12 33 14`} class="v-stem" stroke-width="2.4" /><path d="M20 30C26 23 33 25 35 27 32 33 25 34 20 30Z" class="v-body" /><path d="M20 24C13 21 9 13 10 10 17 11 21 17 20 24Z" class="v-body" /><path d="M33 14C38 6 47 7 50 10 45 17 39 18 33 14Z" fill="#e0a93b" /></>}
      {k === 'back' && <><path d="M12 45V11M29 45V9M46 45V12" stroke="#b98a5a" stroke-width="3.2" stroke-linecap="round" /><path d="M8 18Q29 21 51 17M8 30Q29 33 51 29" stroke="#8f877c" stroke-width="1.6" fill="none" /><path d="M29 45C32 38 24 34 29 27" class="v-stem" stroke-width="2.4" stroke-dasharray="1 4" /></>}
      {k === 'same' && <><path d="M16 45C14 26 34 40 37 26 39 14 24 12 23 21 22 29 40 30 45 12" class="v-stem" stroke-width="2.4" /><path d="M45 12C44 6 48 3 51 3 53 8 50 12 45 12Z" fill="#e5482f" /></>}
    </svg>
  );
}
