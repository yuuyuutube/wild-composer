/** The shelf: sixty sounds made here, the ones you like, and the ones you made. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { IconButton, Segmented } from '@core/ui/controls';
import type { Instrument } from '@kit/instrument';
import { Act, Chips } from '@kit/ui/parts';
import { store } from '../app/store';
import { FAMILIES, soundById, SPECIMENS } from '../library';
import { SoundCard, useStore } from './bits';

type Kind = 'classic' | 'material' | 'mine';
/** `onPick`: used in a dialog, to choose a sound for something else. */
export function Shelf(p: { onPick?: (i: Instrument) => void; size?: number }) {
  const s = useStore(), [kind, setKind] = useState<Kind>('classic'), [fam, setFam] = useState<string>('all'), box = useRef<HTMLDivElement>(null), favs = s.settings.favs;
  const fams = FAMILIES.filter((f) => f.kind === kind && SPECIMENS.some((x) => x.family === f.id)), list = useMemo(() => (fam === 'fav' ? SPECIMENS.filter((x) => favs.includes(x.id)) : SPECIMENS.filter((x) => fams.some((f) => f.id === x.family) && (fam === 'all' || x.family === fam))), [kind, fam, favs]);
  const folders = [...new Set(s.cards.map((c) => c.folder).filter(Boolean))], mine = s.cards.filter((c) => (fam === 'all' || (fam === 'fav' ? c.fav : c.folder === fam)));
  const first = useRef(true); useEffect(() => { const b = box.current, on = first.current ? b?.querySelector<HTMLElement>('.sc.is-on') : null; first.current = false; if (b) b.scrollTop = on ? on.offsetTop - b.offsetTop - b.clientHeight / 2 + 60 : 0; }, [kind, fam]);
  const hear = (i: Instrument) => { if (p.onPick) p.onPick(i); else s.put(i); };
  return (
    <div class="shelf">
      <Segmented label="哪一架" value={kind} options={[{ value: 'classic', label: '樂器' }, { value: 'material', label: '材質' }, { value: 'mine', label: '我的' }]} onChange={(k) => { setKind(k); setFam('all'); }} />
      <Chips row label="篩選" value={fam} options={[{ id: 'all', name: '全部' }, { id: 'fav', name: '喜歡', icon: 'heart' }, ...(kind === 'mine' ? folders.map((f) => ({ id: f, name: f })) : fams.map((f) => ({ id: f.id, name: f.name, hint: f.about })))]} onChange={setFam} />
      <div class="shelf-grid" ref={box}>
        {kind === 'mine' && mine.map((c) => <div class="mine" key={c.key}><SoundCard inst={c.inst} size={p.size} on={!p.onPick && s.now.id === c.inst.id} onHear={() => hear(c.inst)} fav={c.fav} onFav={() => void s.card(c.key, { fav: !c.fav })} />{!p.onPick && <IconButton icon="more" size="sm" class="mine-more" label={`${c.inst.name}的筆記與版本`} onClick={() => { s.noting = c.key; s.show('note'); }} />}</div>)}
        {kind !== 'mine' && list.map((x) => <SoundCard key={x.id} inst={x.inst} size={p.size} on={!p.onPick && (s.now.id === x.id || s.doc.origin.id === x.id)} onHear={() => hear(x.inst)} fav={favs.includes(x.id)} onFav={p.onPick ? undefined : () => s.fav(x.id)} />)}
        {kind === 'mine' && !mine.length && <p class="k-empty">{s.cards.length ? '這裡沒有。' : '把陶輪上的聲音收起來，它就會站在這裡。'}</p>}{kind !== 'mine' && !list.length && <p class="k-empty">點聲音旁邊的心，就會收在這裡。</p>}
      </div>
      {fam !== 'all' && fam !== 'fav' && kind !== 'mine' && <p class="say">{FAMILIES.find((f) => f.id === fam)?.about}</p>}
      {!p.onPick && kind === 'mine' && <Act icon="save" id="keep" ink onClick={() => s.show('save')}>收起這一個</Act>}
    </div>
  );
}
export const nameOf = (id: string) => soundById(id)?.name ?? store.find(id)?.name ?? '';
