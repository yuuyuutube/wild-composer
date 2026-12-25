/** 帶我做: four journeys on the real work, with the loom always there. Every stage can be skipped and left. */
import { useEffect } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { IconButton } from '@core/ui/controls';
import { SONGS } from '@kit/songs';
import { Act, Chips } from '@kit/ui/parts';
import { soundById } from '@sound/library';
import { LOCKS } from '../model/lock';
import { WAYS } from '../model/melody';
import { chordsFor, fromCells, fromLock, fromMethod, fromRiff, fromWay, grounds, newPitches, newRhythms, throwDice, tunesFor } from '../app/makers';
import { goOn, NAMES, startSong } from '../app/io';
import { store } from '../app/store';
import { drumRoom, newWork, SCENES } from '../app/work';
import { playerIdea } from './Bench';
import { BASSISTS } from '../model/players';
import { Ideas, propose, useStore } from './bits';
import { ROOMS } from './Dialogs';

type Route = 'song' | 'groove' | 'tune' | 'hero';
interface Stage { ask: string; note?: string; body: () => ComponentChildren; enter?: () => void }
const later = { first: false } as const;
const ear = <T extends string>(label: string, value: T | null, options: Array<{ id: T; name: string; hint?: string }>, onChange: (v: T) => void) => <Chips label={label} value={value} options={options} again onChange={onChange} />;
const Hear = ({ options }: { options: Array<['none' | 'mine' | 'orig', string]> }) => <div class="bw-line">{options.map(([id, name]) => <Act key={id} icon="ear" id={`hear-${id}`} on={store.hear.who === id && store.playing} onClick={() => store.who(id)}>{name}</Act>)}</div>;
const Bring = () => <>{ear('挑一首歌', store.w.ground.id, SONGS.map((s) => ({ id: s.id, name: s.title, hint: s.about })), (id) => { const g = store.guide; startSong(id); store.set({ guide: g }); void store.play(); })}<div class="bw-line"><Act small icon="arrowIn" id="own-work" onClick={() => store.show('source')}>用自己的作品</Act></div></>;
const Room = () => <>{ear('挑一段鼓', store.w.ground.id.replace(/^room-/, ''), ROOMS, (id) => { const g = store.guide; store.open(newWork(drumRoom(id))); store.set({ guide: g }); void store.play(); })}</>;
const Locks = ({ pitch }: { pitch: boolean }) => <>{ear('跟鼓怎麼合作', (store.batch?.key.slice(2) ?? null) as never, LOCKS.map((l) => ({ id: l.id, name: l.name, hint: l.how })), (id) => { const l = LOCKS.find((x) => x.id === id)!; propose({ key: `l-${id}`, how: `跟鼓${l.name}`, make: (s) => fromLock(store.w, store.scope, s, id, pitch ? 'pitch' : 'none') }); })}</>;
const Hands = () => <>{ear('誰來彈', store.batch?.key.startsWith('p-') ? store.batch.key.slice(2) : null, BASSISTS.map((p) => ({ id: p.id, name: p.name, hint: p.about })), playerIdea)}</>;
const Edit = () => <p class="bw-note">上下拉是換音高，左右拉是換時間，拉尾巴改長短。點一個音，下面會說它在做什麼。</p>;
const Voice = () => <>{ear('低音的聲音', store.w.inst.id, ['snd-finger-bass', 'snd-upright', 'snd-fretless', 'snd-slap-bass', 'snd-muted-bass', 'snd-sub', 'snd-synth-bass', 'snd-acid'].flatMap((id) => { const i = soundById(id); return i ? [{ id, name: i.name }] : []; }), (id) => { store.inst(soundById(id)!); if (!store.playing) void store.play(); })}</>;
const Where = () => <>{ear('放在什麼背景裡聽', store.hear.scene, SCENES, (id) => store.scene(id))}</>;
const Keep = ({ to }: { to: Array<'01' | '02' | '03' | '04' | '05' | '08'> }) => <div class="bw-line"><Act ink icon="download" id="keep-out" onClick={() => store.show('out')}>帶走</Act>{to.map((t) => <Act key={t} icon="arrowIn" id={`go-${t}`} onClick={() => void goOn(t)}>{NAMES[t]}</Act>)}<Act id="stay" onClick={() => store.mode('studio')}>留在這裡繼續織</Act></div>;

const ROUTES: Record<Route, { name: string; about: string; stages: Stage[] }> = {
  song: { name: '替一首歌加低音', about: '有旋律、有和弦，就差底下那條線。', stages: [
    { ask: '要替哪一首歌？', body: () => <Bring /> },
    { ask: '少了低音，歌剩下什麼？', note: '兩邊來回切。先聽，再決定它需要什麼。', body: () => <Hear options={[['none', '沒有低音'], ['mine', '有低音']]} />, enter: () => store.who('none') },
    { ask: '它需要什麼樣的底？', body: () => null, enter: () => { store.hear = { ...store.hear, who: 'mine' }; propose({ key: 'ground', how: '選一個底', ...later, make: (s) => grounds(store.w, store.scope, s, 'bass-guardian').filter((x) => x.notes.length > 0) }); } },
    { ask: '低音跟鼓，要黏在一起還是輪流說話？', body: () => <Locks pitch /> },
    { ask: '請誰來彈？', body: () => <Hands /> },
    { ask: '有沒有哪個音想改？', body: () => <Edit /> },
    { ask: '同一條線，換一種聲音呢？', body: () => <Voice /> },
    { ask: '放回整首歌裡，它還站得住嗎？', body: () => <Where /> },
    { ask: '這條低音是你的了', note: '家族樹裡留著每一次選擇，明天可以回到任何一步。', body: () => <Keep to={['04', '01', '02']} /> }] },
  groove: { name: '從一段鼓開始', about: '還沒有歌，先有想點頭的感覺。', stages: [
    { ask: '哪一種鼓讓你想動？', body: () => <Room /> },
    { ask: '低音要踩在哪裡？', body: () => <Locks pitch={false} /> },
    { ask: '節奏不變，換幾個音高聽聽', body: () => null, enter: () => propose({ key: 'pitch', how: '只換音高', ...later, note: '先回上一步選一個節奏，才有音高可以換', make: (s) => newPitches(store.w, store.scope, s) }) },
    { ask: '讓它一直回來', note: '重複會讓人記住。挑一句可以循環的。', body: () => null, enter: () => propose({ key: 'again', how: '重複的動機', ...later, make: (s) => [...fromMethod(store.w, store.scope, s, 'ostinato'), ...fromCells(store.w, store.scope, { role: 'ostinato' }).slice((s * 2) % 4, ((s * 2) % 4) + 2)] }) },
    { ask: '哪一句會一直在腦子裡？', body: () => null, enter: () => propose({ key: 'hook', how: '記得住的一句', ...later, make: (s) => [...throwDice(store.w, store.scope, s, 'hook'), ...fromCells(store.w, store.scope, { role: 'hook' }).slice((s * 2) % 4, ((s * 2) % 4) + 2)] }) },
    { ask: '這一句可以帶去哪裡？', body: () => <Keep to={['02', '01', '03', '04']} /> }] },
  tune: { name: '讓低音變成第二條旋律', about: '兩條線一起唱，誰也不搶誰。', stages: [
    { ask: '要陪哪一條旋律？', body: () => <Bring /> },
    { ask: '低音要跟著走，還是往反方向？', body: () => <>{ear('低音往哪裡走', (store.batch?.key.slice(2) ?? null) as never, WAYS.filter((w) => store.w.ground.melody || !w.needs).map((w) => ({ id: w.id, name: w.name, hint: w.how })), (id) => { const x = WAYS.find((w) => w.id === id)!; propose({ key: `w-${id}`, how: x.name, make: (s) => fromWay(store.w, store.scope, s, id) }); })}</> },
    { ask: '旋律停下來的時候，說什麼？', body: () => null, enter: () => propose({ key: 'fill', how: '旋律休息時說話', ...later, note: '這首沒有旋律可以回應，直接繼續就好', make: (s) => fromWay(store.w, store.scope, s, 'fill') }) },
    { ask: '給它一句自己的話', body: () => null, enter: () => propose({ key: 'motif', how: '自己的動機', ...later, make: (s) => fromWay(store.w, store.scope, s, 'motif') }) },
    { ask: '有沒有哪個音想改？', body: () => <Edit /> },
    { ask: '兩條線都留下來', body: () => <Keep to={['01', '08', '04']} /> }] },
  hero: { name: '低音先來', about: '一句低音，長成整首歌。', stages: [
    { ask: '底下要什麼鼓？', body: () => <Room /> },
    { ask: '哪一句低音可以撐起一首歌？', body: () => null, enter: () => propose({ key: 'riff', how: '低音先來的一句', ...later, make: (s) => fromRiff(store.w, store.scope, s) }) },
    { ask: '上面放什麼和弦？', note: '低音一個音都不會動，只有它的意思變了。', body: () => null, enter: () => propose({ key: 'chords', how: '替低音找和弦', ...later, again: false, note: '先回上一步選一句低音，才知道上面能放什麼', make: () => (store.w.line.length ? chordsFor(store.w) : []) }) },
    { ask: '誰在最上面唱？', body: () => null, enter: () => propose({ key: 'tunes', how: '替低音找旋律', ...later, note: '先選一組和弦，旋律才有地方落腳', make: (s) => (store.w.line.length ? tunesFor(store.w, s) : []) }) },
    { ask: '讓同一句低音變化一下？', body: () => null, enter: () => propose({ key: 'rhythm', how: '換節奏', ...later, make: (s) => newRhythms(store.w, store.scope, s) }) },
    { ask: '一首歌的開頭有了', body: () => <Keep to={['02', '01', '03', '04']} /> }] },
};

export function Guide() {
  const s = useStore(), g = s.guide;
  const to = (route: Route, at: number) => { s.close(false); s.sel = []; if (at) s.hear = { ...s.hear, who: 'mine', scene: 'full' }; s.set({ guide: { route, at } }); s.refresh(); };
  useEffect(() => { if (g) ROUTES[g.route].stages[g.at].enter?.(); }, [g?.route, g?.at]);
  if (!g) return <section class="bw-guide is-door" aria-label="帶我做"><div class="bw-doors">{(Object.keys(ROUTES) as Route[]).map((r) => <button type="button" key={r} data-route={r} onClick={() => to(r, 0)}><b>{ROUTES[r].name}</b><span>{ROUTES[r].about}</span></button>)}</div></section>;
  const { stages, name } = ROUTES[g.route], x = stages[g.at], last = g.at === stages.length - 1, idea = s.idea, next = () => to(g.route, g.at + 1);
  return <section class="bw-guide" aria-label={name}>
    <div class="bw-stage"><h2>{x.ask}</h2>{x.note && !s.batch && <p class="bw-note">{x.note}</p>}<IconButton icon="close" size="sm" label="自己來" id="leave" onClick={() => s.mode('studio')} /></div>
    <div class="bw-body" key={`${g.route}${g.at}`}>{x.body()}<Ideas /></div>
    <div class="bw-steer"><Act small icon="left" disabled={!g.at} onClick={() => to(g.route, g.at - 1)}>上一步</Act><div role="img" class={`bw-dots${idea ? ' is-tight' : ''}`} aria-label={`第 ${g.at + 1} 段，共 ${stages.length} 段`}>{stages.map((_, i) => <i key={i} class={i === g.at ? 'is-on' : i < g.at ? 'is-past' : ''} />)}</div>{!last && (idea ? <><Act small id="skip" onClick={next}>不換，繼續</Act><Act ink small id="next" onClick={() => { s.take(idea); next(); }}>用這個，繼續</Act></> : <Act ink small id="next" onClick={next}>繼續</Act>)}</div>
  </section>;
}
