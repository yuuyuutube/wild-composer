/** The rehearsal room: who sits where, who has an idea, what stays. Nobody plays anything into the work without being asked. */
import { useState } from 'preact/hooks';
import { Icon } from '@core/ui/icons';
import { Act, Chips } from '@kit/ui/parts';
import { useBase } from '@kit/ui/base';
import { ORDERS } from '../model/orders';
import { backTo, begin, deskJam, draft, dropSeat, finish, hearSeat, keepRound, leaveJam, recast, seatName, seatPlayer, SEATS, skip, toggleSeat, wants } from '../app/jam';
import { store } from '../app/store';
import type { JamSeat } from '../app/work';
import { Ideas, inkOf, People } from './bits';
import { Player } from './Player';
import { Say } from './Studio';

export function Seats() {
  const s = useBase(store), pick = draft.pick, now = draft.seats.find((x) => x.seat === pick);
  return <div class="md-seats"><div class="md-band" role="group" aria-label="樂團">{SEATS.map((x) => { const on = draft.seats.find((q) => q.seat === x.id); return <button type="button" key={x.id} data-seat={x.id} class={`md-member${on ? ' is-in' : ''}${pick === x.id ? ' is-on' : ''}`} aria-pressed={!!on} title={x.what} onClick={() => { if (on) { draft.pick = pick === x.id ? null : x.id; s.emit(); } else toggleSeat(x.id); }}>{on ? <Player id={on.player} seat={x.id} size={70} ink={inkOf(null, on.player)} state="listen" /> : <span class="md-chair"><Icon name="plus" size={18} /></span>}<b>{x.name}</b><small>{on ? s.person(on.player) : ''}</small></button>; })}</div>
    {pick && now && <div class="md-cast"><People value={now.player} seat={pick} size={58} onPick={(id) => seatPlayer(pick, id)} /><Act small onClick={() => dropSeat(pick)}>這個位置先空著</Act></div>}</div>;
}
export function JamSetup() { const s = useBase(store); return <div class="md-jam"><Seats /><div class="md-go"><Act ink id="begin" icon="play" disabled={!draft.seats.length} onClick={begin}>開始排練</Act><Act icon="library" onClick={() => s.show('source')}>換背景</Act></div></div>; }

export function Members() {
  const s = useBase(store), j = s.w.jam!, b = s.batch, now = b?.key.startsWith('jam-') ? b.key.slice(4) : null, me = s.w.voices.find((v) => v.player === null), tap = (x: JamSeat) => { if (x.voice) s.focusOn(x.voice); hearSeat(x); };
  return <div class="md-band" role="group" aria-label="樂團">{me && <button type="button" data-seat="you" class={`md-member is-in${s.focus === me.id && !b ? ' is-on' : ''}`} onClick={() => { s.close(false); s.focusOn(me.id); s.emit(); }}><Player id="you" seat="melody" size={70} state={s.focus === me.id ? 'play' : 'listen'} /><b>你</b><small>{me.notes.length ? '說過了' : '還沒說'}</small></button>}{j.seats.map((x) => <button type="button" key={x.seat} data-seat={x.seat} class={`md-member is-in${now === x.seat ? ' is-on' : ''}${wants(x) ? ' is-asking' : ''}`} aria-label={`${s.person(x.player)}，${seatName(x.seat)}，${wants(x) ? '有想法' : '在聽'}`} onClick={() => tap(x)}><Player id={x.player} seat={x.seat} size={70} ink={inkOf(x.voice, x.player)} state={wants(x) ? 'offer' : 'listen'} /><b>{s.person(x.player)}</b><small>{seatName(x.seat)}</small></button>)}</div>;
}
export function Rounds({ pick }: { pick?: string[] | null }) {
  const s = useBase(store), rs = s.w.rounds.filter((r) => !pick || !r.ground); if (!rs.length) return null;
  return <div class="md-rounds" id="rounds" role="group" aria-label="保存過的版本">{rs.map((r) => { const k = pick?.indexOf(r.id) ?? -1; return <button type="button" key={r.id} data-round={r.id} class={`k-chip${pick ? (k >= 0 ? ' is-on' : '') : r.id === s.w.round ? ' is-on' : ''}`} onClick={() => { if (pick) { deskJam.end = k >= 0 ? pick.filter((x) => x !== r.id) : [...pick, r.id]; s.emit(); } else backTo(r.id); }}>{pick && k >= 0 ? `${k + 1}　` : ''}{r.name}</button>; })}</div>;
}
export function JamRoom({ children }: { children?: preact.ComponentChildren }) {
  const s = useBase(store), j = s.w.jam, [lead, setLead] = useState(false), [cast, setCast] = useState(false); if (!j) return <section class="md-deck"><div class="md-pane"><JamSetup />{children}</div></section>;
  const b = s.batch, seat = j.seats.find((x) => b?.key === `jam-${x.seat}`) ?? j.seats.find((x) => x.voice && x.voice === s.focus), any = j.seats.some((x) => s.voice(x.voice ?? '')?.notes.length), me = s.w.voices.find((v) => v.player === null);
  if (deskJam.end) return <section class="md-deck"><div class="md-pane"><Rounds pick={deskJam.end} /><div class="md-go"><Act ink id="chain" icon="check" disabled={!deskJam.end.length} onClick={() => finish(deskJam.end!)}>串成一首</Act><Act onClick={() => { deskJam.end = null; s.emit(); }}>再練一下</Act><span class="md-to">照你按的順序接起來</span></div></div></section>;
  return <section class="md-deck"><div class="md-pane md-jam">
    <div class="md-jam-top"><Members /><div class="md-jam-side"><Act ink id="keep-round" icon="save" disabled={!any} onClick={() => keepRound()}>留下第 {j.n} 輪</Act><Act id="end-jam" disabled={!s.w.rounds.some((r) => !r.ground)} onClick={() => { s.close(false); deskJam.end = j.rounds.filter((id) => s.w.rounds.some((r) => r.id === id && !r.ground)); s.emit(); }}>結束排練</Act></div></div>
    {s.saying ? <Say /> : b ? <><Ideas takeLabel="就這樣彈" />{seat && <Chips row label="指揮" value={null} again onChange={(id) => s.order(id as never)} options={ORDERS.filter((o) => o.id !== 'bassonly' && o.id !== 'back').map((o) => ({ id: o.id, name: o.say, hint: o.does }))} />}</>
      : <><div class="md-go"><Act id="say" icon="piano" onClick={() => s.speak()}>{me?.notes.length ? '換你說一句' : '你先給一句'}</Act>{seat && <><Act id="lead" on={lead} onClick={() => { setLead(!lead); setCast(false); }}>跟{s.person(seat.player)}說</Act>{seat.voice && <Act id="seat-sound" onClick={() => s.show('voice', seat.voice!)}>{s.voice(seat.voice)?.inst.name}</Act>}<Act on={cast} onClick={() => { setCast(!cast); setLead(false); }}>換人</Act>{wants(seat) && <Act onClick={() => skip(seat)}>這輪先不用</Act>}</>}<Act onClick={leaveJam}>散會</Act></div>
        {lead && seat && <Chips label="指揮" value={null} again onChange={(id) => s.order(id as never)} options={ORDERS.map((o) => ({ id: o.id, name: o.say, hint: o.does }))} />}{cast && seat && <People value={seat.player} seat={seat.seat} size={58} onPick={(id) => { recast(seat, id); setCast(false); }} />}<Rounds /></>}
    {children}
  </div></section>;
}
