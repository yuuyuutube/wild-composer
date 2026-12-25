/** The loom with the few things that belong to the hand: tools, what the height means, what else is shown. */
import { useMemo } from 'preact/hooks';
import { IconButton, Panel, Segmented } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { SONGS } from '@kit/songs';
import { useNarrow } from '@kit/ui/parts';
import type { Show, View } from './loom/layout';
import { Loom, type Tool as ToolId } from './Loom';
import { store } from '../app/store';
import { still, Tool, useStore } from './bits';

const TOOLS: Array<{ id: ToolId; icon: string; label: string; own?: boolean }> = [{ id: 'hand', icon: 'hand', label: '拿：移動、拉長、點空白加音' }, { id: 'draw', icon: 'pencil', label: '畫一條線' }, { id: 'slide', icon: 'slide', label: '滑到別的音', own: true }, { id: 'touch', icon: 'touch', label: '上下拖改力度', own: true }, { id: 'erase', icon: 'erase', label: '擦掉' }, { id: 'pick', icon: 'select', label: '框選' }];
const VIEWS: Array<{ value: View; label: string; hint: string }> = [{ value: 'pitch', label: '音高', hint: '真正的音高' }, { value: 'degree', label: '級數', hint: '在當下和弦音階裡是第幾個音' }, { value: 'interval', label: '距離', hint: '離和弦根音幾個半音' }, { value: 'simple', label: '高低', hint: '只看低、中、高' }];
const SHOWS: Array<{ id: keyof Show; name: string }> = [{ id: 'chords', name: '和弦' }, { id: 'drums', name: '鼓' }, { id: 'melody', name: '旋律' }, { id: 'backing', name: '伴奏' }];

const Views = () => <Segmented label="上下代表什麼" class="bw-views" value={store.settings.view} options={VIEWS} onChange={(view) => store.setting({ view })} />;
const Shows = () => { const g = store.g, has: Record<keyof Show, boolean> = { chords: g.chords.length > 0, drums: g.drums.length > 0, melody: !!g.melody, backing: g.backing.length > 0 }; return <div class="bw-shows" role="group" aria-label="織布台上看得見什麼">{SHOWS.map((s) => { const on = store.settings.show[s.id]; return <button type="button" key={s.id} data-show={s.id} class={on && has[s.id] ? 'is-on' : ''} aria-pressed={on} disabled={!has[s.id]} onClick={() => store.setting({ show: { ...store.settings.show, [s.id]: !on } })}>{s.name}</button>; })}</div>; };
export const SongButton = () => { const w = store.w, song = SONGS.find((s) => s.id === w.ground.id); return <button type="button" class="bw-song" id="song" aria-label={`換一首歌。現在是${w.ground.title}`} title="換一首歌" onClick={() => { store.stop(); store.show('source'); }}><Icon name="library" size={20} /><b>{song?.title === w.title || w.ground.title === w.title ? '換一首歌' : song?.title ?? w.ground.title}</b></button>; };

export function LoomBox({ plain }: { plain?: boolean }) {
  useStore(); const phone = useNarrow(), x = store.idea, g = store.g, draft = store.draft, orig = store.hear.who === 'orig' ? store.w.ground.bass?.notes ?? null : null, s = store.settings;
  // an idea is laid over the line it would replace; the weights show the line they started from
  const ghost = x && x.notes !== store.w.line ? x.notes : null, line = draft?.line ?? store.w.line, compare = draft?.base ?? orig, sel = useMemo(() => store.sel, [store.sel]);
  return (
    <section class="bw-loombox" aria-label="織布台">
      <div class="bw-bar">
        {!plain && <SongButton />}
        <div class="bw-tools" role="group" aria-label="手上的工具">{TOOLS.map((t) => (t.own ? <Tool key={t.id} id={t.id} draw={t.icon} label={t.label} on={store.tool === t.id} onClick={() => store.set({ tool: t.id })} /> : <button type="button" key={t.id} data-tool={t.id} class={`ibtn ibtn-md${store.tool === t.id ? ' is-active' : ''}`} aria-label={t.label} title={t.label} aria-pressed={store.tool === t.id} onClick={() => store.set({ tool: t.id })}><Icon name={t.icon} size={22} /></button>))}</div>
        {phone ? <span data-panel-toggle><IconButton icon="sliders" id="look" label="看什麼" active={store.dlg === 'look'} onClick={() => store.show(store.dlg === 'look' ? null : 'look')} /></span> : <div class="bw-look"><Views /><Shows /></div>}
      </div>
      <div class="bw-cloth" data-tour="loom">
        <Loom ground={g} line={line} ghost={ghost} compare={compare} view={s.view} show={s.show} tool={store.tool} range={store.range} selected={sel} onSelect={(ids) => store.pick(ids)} onEdit={(n, p, l) => store.edit(n, p, l)} onRange={(r) => store.stretchTo(r)} onHear={(n) => store.tap(n)} snap={store.snap} getPos={store.getPos} getLit={store.getLit} reduced={still()} bars={store.bars} onBars={(n) => { store.bars = n; }}
          onStuck={() => { store.say('這個音鎖住了', 'info', { label: '解開', run: () => store.lock(false) }); }} kept={store.w.regions} aim={store.aim} onAim={(q) => store.aimAt(q)} />
      </div>
      <p class="bw-say" aria-live="polite">{store.relation()}</p>
      {phone && <Panel open={store.dlg === 'look'} title="看什麼" anchor="top" onClose={() => store.show(null)}><Views /><Shows /></Panel>}
    </section>
  );
}
