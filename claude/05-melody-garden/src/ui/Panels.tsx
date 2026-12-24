/** Dock panels: the world, the voice, how the stage looks. */
import { useMemo } from 'preact/hooks';
import { TIMBRES } from '@core/audio/patches';
import { Panel, Segmented, Slider, Switch } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { store, useStore } from '../app/store';
import { BAR, barsIn } from '../music/model';
import { backingFor, bpmOf, groundOf, nameOfWorld, worldBars, worldById, WORLDS, type World } from '../music/worlds';
import { Act } from './bits';
import { ui } from './ui';

/** A world drawn from its own accompaniment: every mark is a note it plays in its first four bars. */
export function WorldArt({ w, width = 132, height = 52 }: { w: World; width?: number; height?: number }) {
  const d = useMemo(() => {
    const p = backingFor(w, BAR * 4, bpmOf(w)), ns = p.notes, ps = ns.map((n) => n.pitch), lo = Math.min(...ps, 36), hi = Math.max(...ps, 72);
    return ns.map((n) => { const x = 3 + (n.startTick / (BAR * 4)) * (width - 6), l = Math.max(1.5, (n.durationTicks / (BAR * 4)) * (width - 6) - 1), y = height - 5 - ((n.pitch - lo) / Math.max(1, hi - lo)) * (height - 10); return { d: `M${x.toFixed(1)} ${y.toFixed(1)}h${l.toFixed(1)}`, o: 0.35 + n.velocity * 0.6, low: n.pitch < 48 }; });
  }, [w]);
  return <svg class="vg-worldart" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">{[0, 1, 2, 3].map((b) => <path d={`M${3 + (b * (width - 6)) / 4} 2V${height - 2}`} class="vg-string" />)}{d.map((q) => <path d={q.d} stroke-width={q.low ? 3.4 : 2.2} class={q.low ? 'is-low' : ''} opacity={q.o} />)}</svg>;
}
export function worldNote(w: World, len: number): string {
  const g = groundOf(w), kinds = new Set(g.spans.map((s) => s.sure)), n = worldBars(w), b = +(len / BAR).toFixed(2);
  const known = g.free ? '沒有和弦，音高不受限' : !g.spans.length ? (w.mine ? '聽不出和弦，不會假裝知道' : '沒有伴奏') : kinds.has('estimated') ? '和弦是從音符估計的' : '和弦已知';
  const cover = w.mine && g.spans.length && g.spans.reduce((a, s) => a + s.b - s.a, 0) < g.len - 10 ? '，有些小節未知' : '';
  const fit = !w.mine || n === b ? '' : n > b ? `。伴奏 ${n} 小節，只用前 ${barsIn(len)} 小節` : `。伴奏 ${n} 小節會重複，切在旋律結束的地方`;
  return known + cover + fit;
}
export function WorldCards({ few, onPick }: { few?: string[]; onPick?: () => void }) {
  const s = useStore(), cur = s.world;
  const list = few ? WORLDS.filter((w) => few.includes(w.id)) : WORLDS, mine = Object.entries(s.g.worlds).filter(([, w]) => w.mine);
  const go = (w: World) => { store.setWorld(w); void store.audition(); onPick?.(); };
  return (
    <div class="vg-worlds" role="group" aria-label="環境">
      {mine.map(([k, w]) => <button type="button" key={k} class={s.g.world === k ? 'is-on' : ''} aria-pressed={s.g.world === k} onClick={() => go(w)}><WorldArt w={w} /><b>{nameOfWorld(w)}</b></button>)}
      {list.map((d) => { const on = !cur.mine && cur.id === d.id, w = on ? cur : { id: d.id, turn: 0 }; return <button type="button" key={d.id} id={`world-${d.id}`} class={on ? 'is-on' : ''} aria-pressed={on} title={d.hint} onClick={() => go(w)}><WorldArt w={w} /><b>{d.name}</b></button>; })}
    </div>
  );
}
export function WorldPanel() {
  const s = useStore(), w = s.world, v = s.view(), len = v?.phrase.len ?? BAR * 4, bpm = v?.bpm ?? bpmOf(w), own = bpmOf(w), d = worldById(w.id), g = groundOf(w);
  return (
    <Panel open={ui.sheet === 'world'} onClose={() => ui.close()} title="環境" class="vg-panel-wide">
      <WorldCards />
      <p class="panel-note">{w.mine ? '' : `${d.hint}。`}{worldNote(w, len)}</p>
      {v && !s.tryout && <Slider label="快慢" value={Math.round(bpm)} min={40} max={200} step={1} valueText={`${Math.round(bpm)}`} onInput={(b) => store.tempo(b)} onCommit={(b) => store.tempo(b, true)} />}
      <div class="row-2">
        {Math.abs(own - bpm) > 0.5 && !s.tryout && <Act icon="metronome" onClick={() => store.tempo(own, true)}>{`用這裡的速度 ${Math.round(own)}`}</Act>}
        {!w.mine && g.spans.length > 1 && !g.free && <Act icon="chords" onClick={() => { store.setWorld({ ...w, turn: (w.turn + 1) % g.spans.length }); void store.audition(); }}>{`從 ${g.spans[1].label} 開始`}</Act>}
        <Act icon="upload" onClick={() => ui.pickFile()}>匯入伴奏或節奏</Act>
      </div>
      {(w.rhythm || d.groove || w.noDrums) && <Switch label={w.rhythm ? `鼓：${w.rhythm.title ?? '匯入的節奏'}` : '鼓'} checked={!w.noDrums} onChange={(on) => { store.setWorld({ ...w, noDrums: !on }); }} />}
      {w.rhythm && <Act onClick={() => { const { rhythm: _r, ...x } = w; store.setWorld(x); }}>拿掉匯入的節奏</Act>}
    </Panel>
  );
}
export function VoicePanel() {
  const s = useStore(), v = s.view(), cur = v?.lead.timbre;
  return (
    <Panel open={ui.sheet === 'voice'} onClose={() => ui.close()} title="旋律的音色">
      {v && !cur && <p class="panel-note">{`現在是檔案自帶的「${v.lead.name}」。換掉後可以用復原換回來。`}</p>}
      <div class="timbre-list">{TIMBRES.map((t) => <div class={`timbre-row${cur === t.id ? ' is-active' : ''}`} key={t.id}><button type="button" class="timbre-pick" aria-pressed={cur === t.id} onClick={() => { store.voice(t.id); if (!s.playing) void store.ping(v?.phrase.notes[0]?.p ?? 67, store.view()?.lead, 900); }}><span class="timbre-name">{t.name}</span><span class="timbre-feel">{t.feel}</span></button></div>)}</div>
    </Panel>
  );
}
export function LookPanel() {
  const s = useStore(), x = s.settings, set = (p: Partial<typeof x>) => { store.setting(p); store.emit(); };
  return (
    <Panel open={ui.sheet === 'look'} onClose={() => ui.close()} title="畫面與畫筆">
      <Segmented label="看什麼" value={x.look} onChange={(look) => set({ look })} options={[{ value: 'plant', label: '植物', icon: 'vine' }, { value: 'notes', label: '音符', icon: 'edit' }, { value: 'blind', label: '只聽', icon: 'ear' }]} />
      <Legend />
      <h3>最小的一格</h3>
      <Segmented label="格線" value={x.grid} onChange={(grid) => set({ grid })} options={[{ value: 960, label: '一拍' }, { value: 480, label: '半拍' }, { value: 240, label: '四分之一' }, { value: 0, label: '自由' }]} />
      <Switch label="音高吸到音階上" hint="關掉可以畫滑音和音階外的音" checked={x.magnet} onChange={(magnet) => set({ magnet })} />
    </Panel>
  );
}
/** What each part of the plant means. */
const Legend = () => (
  <ul class="vg-legend">
    <li><svg width="44" height="30" viewBox="0 0 44 30"><path d="M4 26C10 12 24 8 40 10 36 22 20 28 4 26Z" class="v-body" /></svg>葉子：位置是時間和音高，越長音越長，越飽滿越大聲</li>
    <li><svg width="44" height="30" viewBox="0 0 44 30"><path d="M4 20C12 8 18 26 26 14S38 8 37 15 30 18 32 13" class="v-tendril" stroke-width="2" /></svg>捲鬚：沒有聲音的地方</li>
    <li><svg width="44" height="30" viewBox="0 0 44 30"><path d="M22 6C27 5 29 10 26 13 31 13 33 19 28 21 27 26 20 26 19 21 13 22 12 15 17 14 14 9 18 5 22 6Z" class="v-flower" /></svg>花：最大聲的音</li>
    <li><svg width="44" height="30" viewBox="0 0 44 30"><path d="M4 15C10 5 32 5 40 14 34 25 10 26 4 15Z" fill="#7a4e2d" /></svg>塊根：很低的音</li>
  </ul>
);
export function DockChip(p: { sheet: 'world' | 'voice' | 'look' | 'family'; icon: string; text: string; class?: string }) { useStore(); return <button type="button" data-panel-toggle data-tour={p.sheet} class={`dock-chip ${p.class ?? ''}${ui.sheet === p.sheet ? ' is-open' : ''}`} aria-expanded={ui.sheet === p.sheet} onClick={() => ui.open(p.sheet)}><Icon name={p.icon} size={18} /><span>{p.text}</span></button>; }
