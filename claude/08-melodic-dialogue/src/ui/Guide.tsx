/** 帶我做: four ways to a finished conversation, on the real work and in the real room. Every step can be skipped, and leaving keeps everything. */
import { useEffect } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { IconButton, Segmented } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { Act, Chips } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { BAR, BEAT } from '@kit/theory';
import { GARDEN } from '../model/garden';
import { ORDERS } from '../model/orders';
import { RELATIONS } from '../model/relate';
import { goOn, NAMES } from '../app/io';
import { begin, draft, finish, hearSeat, keepRound, wants } from '../app/jam';
import { store } from '../app/store';
import { fromSong, guest, roomOf, songList, sound } from '../app/work';
import { Ideas, People, Row } from './bits';
import { Sounds } from './Dialogs';
import { Members, Rounds, Seats } from './Jam';
import { ReplyTab, Say } from './Studio';
import { phrasesFor } from './Stage';

type Route = 'a' | 'b' | 'c' | 'd';
interface Step { ask: string; body: () => ComponentChildren; enter?: () => void; /** Why it cannot go on yet. */ needs?: () => string | null }
const mine = () => store.w.voices.find((v) => v.player === null), them = () => store.w.voices.find((v) => v.player !== null && v.role !== 'bass' && v.role !== 'harmony') ?? store.w.voices.find((v) => v.player !== null);
const chair = (id: string) => { const v = them(), p = store.s.player(id)!; if (v) store.act(`請${p.name}來`, (s) => s.setVoice(v.id, { player: id, name: p.name, ...(v.notes.length ? {} : { inst: sound(p.sounds[0]) }) })); else store.addVoice(guest(id)); const t = them(); if (t) store.focusOn(t.id); store.emit(); };
const Song = () => { const s = useBase(store); return <><Chips label="挑一首歌" value={s.w.ground.id ?? null} again onChange={(id) => { s.open(fromSong(id), { fresh: true }); void s.play(0); }} options={songList().map((x) => ({ id: x.id, name: x.title, hint: x.about }))} /><div class="md-go"><Act icon="arrowIn" id="own-work" onClick={() => s.show('source')}>用自己的作品</Act></div></>; };
const Orders = ({ ids }: { ids?: string[] }) => { const s = useBase(store), b = s.batch; return <><Chips label="指揮" value={b?.key.startsWith('ord-') ? b.key.slice(4) : null} again onChange={(id) => s.order(id as never)} options={ORDERS.filter((o) => !ids || ids.includes(o.id)).map((o) => ({ id: o.id, name: o.say, hint: o.does }))} />{b && <Ideas />}</>; };
const Leave = ({ to }: { to: Array<'01' | '02' | '04' | '05' | '07'> }) => <div class="md-go"><Act ink icon="download" id="take-away" onClick={() => store.show('out')}>帶走</Act>{to.map((t) => <Act key={t} icon="arrowIn" onClick={() => void goOn(t)}>{NAMES[t]}</Act>)}<Act id="stay" onClick={() => { store.setting({ trip: null }); store.mode('talk'); }}>留在房間裡</Act></div>;
const save = () => { const s = store.s; if (s.saved()) return; store.act('留下這個版本', () => undefined); s.saveRound(`完成的樣子`); store.quietly(s.project as never); };
/** Where the leading voice breathes. */
const gaps = () => { const h = store.w.voices.find((v) => v.notes.length && v.role === 'melody') ?? store.heard; if (!h) return []; const ps = phrasesFor(h), out: Array<{ a: number; b: number }> = []; ps.forEach((p, i) => { const b = ps[i + 1]?.a ?? store.g.len; if (b - p.b >= BEAT) out.push({ a: Math.round(p.b / BEAT) * BEAT, b }); }); return out; };
const Breaths = () => { const s = useBase(store), gs = gaps(); return gs.length ? <Row><div class="k-chips" id="gaps">{gs.slice(0, 12).map((g) => <button type="button" key={g.a} class={`k-chip${s.range && g.a >= s.range.a && g.b <= s.range.b ? ' is-on' : ''}`} onClick={() => { void s.play(Math.max(0, g.a - BAR)); }}><Icon name="play" size={14} />第 {Math.floor(g.a / BAR) + 1} 小節後面，{Math.round((g.b - g.a) / BEAT)} 拍</button>)}</div></Row> : <p class="md-say-so">這條旋律幾乎沒有停，副旋律要靠長音和小步待在它下面。</p>; };
const side = ['accompany', 'complete', 'contrast', 'support', 'distance'], Role = () => { const s = useBase(store), b = s.batch, on = b?.key.startsWith('rel-') ? b.key.slice(4) : b?.key.startsWith('gar-') ? b.key.slice(4) : null; return <><Chips label="副旋律的角色" value={on} again onChange={(id) => (side.includes(id) ? s.relate(id as never) : s.grow(id as never))} options={[...RELATIONS.filter((r) => side.includes(r.id)).map((r) => ({ id: r.id as string, name: r.name, hint: r.what })), ...GARDEN.filter((g) => g.kind === 'counterline' || g.kind === 'filling').map((g) => ({ id: g.id as string, name: g.name, hint: g.what }))]} />{b && <Ideas />}</>; };
const Fit = () => { const s = useBase(store), v = them(), move = (d: number) => { if (v) s.commit({ ...s.w, voices: s.w.voices.map((x) => (x.id === v.id ? { ...x, notes: x.notes.map((n) => (n.lock ? n : { ...n, p: n.p + d })) } : x)) }, d > 0 ? '高八度' : '低八度'); if (!s.playing) void s.play(); }; return <><Row name="高低"><Act small icon="down" disabled={!v?.notes.length || Math.min(...v.notes.map((n) => n.p)) < 36} onClick={() => move(-12)}>低八度</Act><Act small icon="up" disabled={!v?.notes.length || Math.max(...v.notes.map((n) => n.p)) > 96} onClick={() => move(12)}>高八度</Act></Row><Orders ids={['less', 'space', 'develop', 'softer', 'dontfollow']} /></>; };
const Whole = () => { const s = useBase(store), v = them(), at = s.only ? 'one' : s.bare ? 'talk' : 'all'; return <div class="md-go"><Segmented label="聽多少" value={at} options={[{ value: 'one', label: `只有${v?.name ?? '副旋律'}` }, { value: 'talk', label: '兩條旋律' }, { value: 'all', label: '整首歌' }]} onChange={(x) => { s.only = x === 'one' && v ? [v.id] : null; s.set({ bare: x === 'talk' }); if (s.playing) s.refresh(); else void s.play(); }} /></div>; };
const Wait = () => { const s = useBase(store), again = (w: number | null) => { s.wait = w; const p = phrasesFor(s.heard ?? s.w.voices[0])[0]; if (p && !s.line) s.line = p.id; s.respond(); }; return <><Chips row label="多久開口" value={s.batch ? s.wait ?? 'auto' : null} again onChange={(v) => again(v === 'auto' ? null : v as number)} options={[{ id: -0.5 as number | 'auto', name: '搶半拍' }, { id: 0, name: '馬上' }, { id: 1, name: '等一拍' }, { id: 2, name: '等兩拍' }, { id: 4, name: '等一小節' }, { id: 'auto', name: '看他們' }]} />{s.batch && <Ideas />}</>; };
const Next = () => { const s = useBase(store), h = s.heard, ps = h ? phrasesFor(h) : []; return s.batch ? <Ideas /> : <div class="md-go">{ps.length > 1 && <Act ink id="round-two" icon="reply" onClick={() => { s.line = ps[Math.min(1, ps.length - 1)].id; s.how = null; s.wait = null; s.respond(); }}>請他們回第二句</Act>}<Act id="say" icon="piano" onClick={() => s.speak()}>你再說一句</Act><Act icon="play" onClick={() => { s.first = true; s.respond(); s.first = false; }}>請他們先說</Act></div>; };

const ROUTES: Record<Route, { name: string; about: string; steps: Step[] }> = {
  a: { name: '讓我的旋律得到回答', about: '你說一句，有人接話。', steps: [
    { ask: '哪一句話想得到回答？', needs: () => (store.heard ? null : '先說一句，或挑一首歌'), body: () => <><div class="md-go"><Act ink id="say" icon="piano" onClick={() => store.speak()}>自己說一句</Act></div><Song /></> },
    { ask: '想聽誰回答？', needs: () => (them() ? null : '先挑一位'), body: () => <People value={them()?.player ?? null} onPick={chair} />, enter: () => { const t = them(); if (t) store.focusOn(t.id); } },
    { ask: '用什麼聲音回答？', body: () => { const v = them(); return v ? <Sounds value={v.inst.id} onPick={(i) => { store.setVoice(v.id, { inst: structuredClone(i) }, `換成${i.name}`); if (!store.playing) void store.band.tap(i, 67, 0.6, 0.8, store.g.bpm); }} /> : null; } },
    { ask: '哪一個回答最像你想聽的？', body: () => <ReplyTab plain />, enter: () => { store.how = null; store.first = false; store.wait = null; store.line = null; store.respond(); } },
    { ask: '要馬上接話，還是等一下？', body: () => <Wait />, enter: () => { store.line = null; } },
    { ask: '對話要繼續嗎？', body: () => <Next />, enter: () => { store.wait = null; store.how = null; store.line = null; } },
    { ask: '這段對話是你的了', body: () => <Leave to={['01', '04']} />, enter: save }] },
  b: { name: '替歌曲加入副旋律', about: '歌還在，多一個人陪著唱。', steps: [
    { ask: '要陪哪一首歌？', body: () => <Song /> },
    { ask: '主旋律在哪裡換氣？', body: () => <Breaths />, enter: () => { const h = store.heard; if (h) store.focusOn(h.id); store.setting({ show: { ...store.settings.show, phrases: true } }); } },
    { ask: '副旋律要當什麼樣的人？', body: () => <Role />, enter: () => { const v = them(); if (v) store.focusOn(v.id); else store.addVoice(guest('romantic')); store.relate('accompany' as never); } },
    { ask: '太高、太低，還是太多話？', needs: () => (them()?.notes.length ? null : '先回上一步挑一條副旋律'), body: () => <Fit />, enter: () => { const v = them(); if (v) store.focusOn(v.id); } },
    { ask: '放回整首歌，還聽得到主角嗎？', body: () => <Whole />, enter: () => { if (!store.playing) void store.play(); } },
    { ask: '副旋律加好了', body: () => <Leave to={['04', '01']} />, enter: save }] },
  c: { name: '第一次樂團排練', about: '四個人在等你給第一句。', steps: [
    { ask: '誰要坐下來一起玩？', needs: () => (draft.seats.length ? null : '至少請一位'), body: () => <Seats /> },
    { ask: '在什麼音樂裡排練？', body: () => <Song /> },
    { ask: '先給他們一句話', body: () => <div class="md-go"><Act ink id="say" icon="piano" onClick={() => store.speak()}>自己說一句</Act><Act icon="play" onClick={() => void store.play(0)}>{mine()?.notes.length ? '就用這條旋律' : '先聽聽背景'}</Act></div>, enter: () => { if (!store.w.jam) begin(); } },
    { ask: '誰的想法你想先聽？', body: () => <><Members />{store.batch && <Ideas takeLabel="就這樣彈" />}</>, enter: () => { const x = store.w.jam?.seats.find(wants); if (x) hearSeat(x); } },
    { ask: '想跟他們說什麼？', body: () => <><Members /><Orders ids={['less', 'space', 'followme', 'dontfollow', 'answer', 'groove', 'softer', 'contrast', 'three']} /></>, enter: () => { const v = store.w.voices.find((x) => x.player && x.notes.length); if (v) store.focusOn(v.id); } },
    { ask: '這樣留下來，再來一輪？', body: () => <><div class="md-go"><Act ink id="keep-round" icon="save" onClick={() => keepRound()}>留下第 {store.w.jam?.n ?? 1} 輪</Act></div>{store.w.rounds.length > 0 && <><Members />{store.batch && <Ideas takeLabel="就這樣彈" />}<Rounds /></>}</> },
    { ask: '把留下來的串成一首', needs: () => (store.w.rounds.length ? null : '先留下一輪'), body: () => (store.w.jam ? <><Rounds /><div class="md-go"><Act ink id="chain" icon="check" disabled={!store.w.rounds.length} onClick={() => { finish(store.w.jam!.rounds.filter((id) => store.w.rounds.some((r) => r.id === id && !r.ground))); void store.play(0); }}>串成一首</Act></div></> : <Leave to={['04', '07']} />) }] },
  d: { name: '我不知道要做什麼', about: '那就讓他們先開口。', steps: [
    { ask: '你想待在什麼樣的房間？', body: () => { const s = store; return <Chips label="背景" value={(s.w.ground.id ?? null) as string | null} again onChange={(id) => { s.open(roomOf(id), { fresh: true }); void s.play(0); }} options={songList().map((x) => ({ id: x.id, name: x.about.split('，')[0], hint: x.title }))} />; }, enter: () => { if (store.w.voices.some((v) => v.notes.length)) store.open(roomOf('song-second-cup'), { fresh: true }); void store.play(0); } },
    { ask: '讓誰先開口？', body: () => { const s = store; return <><People value={them()?.player ?? null} size={60} onPick={(id) => { chair(id); s.range = null; s.theyStart(); }} />{s.batch && <Ideas />}</>; } },
    { ask: '聽到了，你想怎麼接？', needs: () => (them()?.notes.length ? null : '先收下一句話'), body: () => (store.batch ? <Ideas /> : <><div class="md-go"><Act ink id="say" icon="piano" onClick={() => { const v = them(), b = v?.notes.length ? Math.ceil(Math.max(...v.notes.map((n) => n.t + n.d)) / BAR) * BAR : 0; if (b < store.g.len) store.range = { a: b, b: Math.min(store.g.len, b + 2 * BAR) }; store.speak(); }}>你回一句</Act></div><Orders ids={['less', 'develop', 'groove', 'contrast']} /></>), enter: () => { const v = them(); if (v) store.focusOn(v.id); } },
    { ask: '還要找誰一起？', body: () => { const s = store; return s.batch ? <Ideas /> : <People value={null} size={60} onPick={(id) => { s.range = null; const v = s.addVoice(guest(id)); if (v) s.respond(); }} />; }, enter: () => { store.range = null; } },
    { ask: '原來你想做的是這個', body: () => <Leave to={['01', '05', '04']} />, enter: save }] },
};
export const ROUTE_LENGTH = { a: ROUTES.a.steps.length, b: ROUTES.b.steps.length, c: ROUTES.c.steps.length, d: ROUTES.d.steps.length };
const go = (route: Route, step: number) => { store.close(false); store.stopSaying(); store.sel = []; store.only = null; store.bare = false; store.setting({ trip: { route, step } }); ROUTES[route].steps[step].enter?.(); store.refresh(); store.emit(); };
export function Guide() {
  const s = useBase(store), t = s.settings.trip, r = t && ROUTES[t.route], x = r?.steps[Math.min(t!.step, r.steps.length - 1)]; useEffect(() => { document.querySelector<HTMLElement>('#step-title')?.focus({ preventScroll: true }); }, [t?.route, t?.step]);
  if (!t || !r || !x) return <section class="md-deck"><div class="md-pane"><div class="md-routes">{(Object.keys(ROUTES) as Route[]).map((id) => <button type="button" key={id} data-route={id} class="md-route" onClick={() => go(id, 0)}><b>{ROUTES[id].name}</b><span>{ROUTES[id].about}</span></button>)}</div></div></section>;
  const why = x.needs?.() ?? null, last = t.step >= r.steps.length - 1;
  return <section class="md-deck"><div class="md-step-head"><IconButton icon="left" label="上一步" size="sm" disabled={t.step === 0} onClick={() => go(t.route, t.step - 1)} /><h2 id="step-title" tabIndex={-1}>{x.ask}</h2><span class="md-dots" role="img" aria-label={`第 ${t.step + 1} 步，共 ${r.steps.length} 步`}>{r.steps.map((_, i) => <i key={i} class={i === t.step ? 'is-on' : i < t.step ? 'is-past' : ''} />)}</span>{!last && <Act ink id="next-step" disabled={!!why} label={why ?? '下一步'} onClick={() => go(t.route, t.step + 1)}>下一步</Act>}<IconButton icon="close" label="換一條路" size="sm" onClick={() => { s.close(false); s.stopSaying(); s.setting({ trip: null }); s.emit(); }} /></div><div class="md-pane">{s.saying ? <Say /> : x.body()}</div></section>;
}
