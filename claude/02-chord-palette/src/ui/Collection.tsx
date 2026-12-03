/** 私人收藏: saved progressions with their exact notes. Listen, use, rename, copy, export, back up. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { download, usePalette } from '../app/palette';
import type { SavedProgression } from '../app/db';
import { cellsOf } from './Recipes';
import { PlayStop, RecipeStrip } from './bpGlyphs';

export function Collection() {
  const s = usePalette();
  const b = s.bp;
  const [q, setQ] = useState('');
  const [full, setFull] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void b.load(); }, []);
  const list = b.saved.filter((x) => !q.trim() || x.name.includes(q.trim()) || x.tags.some((t) => t.includes(q.trim())));
  const hasHarm = s.regions.some((r) => r.upper.length);
  return (
    <section class="collection" aria-label="收藏的和聲">
      <div class="coll-save">
        <div class="opt-row">
          <button type="button" class="big-act" disabled={!hasHarm} onClick={() => void b.collectWork('all', full ? 'full' : 'skeleton')} data-collect="all"><Icon name="heart" size={18} /><span>收藏整段和聲</span></button>
          <button type="button" class="big-act" disabled={!hasHarm || !s.target} onClick={() => void b.collectWork('sel', full ? 'full' : 'skeleton')}><Icon name="heart" size={18} /><span>只收藏選取的</span></button>
        </div>
        <div class="opt-row" role="radiogroup" aria-label="收藏的內容">
          <button type="button" role="radio" aria-checked={!full} class={`pill pill-sm${!full ? ' is-active' : ''}`} onClick={() => setFull(false)}>只存和聲骨架</button>
          <button type="button" role="radio" aria-checked={full} class={`pill pill-sm${full ? ' is-active' : ''}`} onClick={() => setFull(true)}>連同速度和鼓點</button>
        </div>
      </div>
      <label class="lib-search">
        <Icon name="ear" size={16} />
        <input value={q} placeholder="找收藏" aria-label="用名字或標籤找收藏" onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
      </label>
      {!b.saved.length && <p class="lib-empty">在配方上按 <Icon name="heart" size={14} />，或把作品裡的和聲收藏起來</p>}
      <div class="rlist">{list.map((x) => <SavedCard x={x} key={x.id} />)}</div>
      <div class="opt-row opt-wrap coll-backup">
        <button type="button" class="pill pill-sm" disabled={!b.saved.length} onClick={() => { const f = b.exportCollection(); download(f.name, f.blob); }}><Icon name="download" size={14} />備份全部收藏</button>
        <button type="button" class="pill pill-sm" onClick={() => file.current?.click()}><Icon name="upload" size={14} />從備份放回</button>
        <button type="button" class="pill pill-sm" onClick={() => void s.me.openDna()} data-open-dna><Icon name="chords" size={14} />我的和聲基因</button>
        <input ref={file} type="file" accept=".json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={async (e) => {
            const el = e.currentTarget as HTMLInputElement; const f0 = el.files?.[0]; el.value = '';
            if (!f0) return;
            try { const n = await b.importCollection(await f0.text()); s.say(`放回 ${n} 組收藏`, 'info'); } catch (err) { s.say((err as Error).message, 'error'); }
          }} />
      </div>
    </section>
  );
}

function SavedCard({ x }: { x: SavedProgression }) {
  const s = usePalette();
  const b = s.bp;
  const playing = b.playingKey === `saved:${x.id}` && s.previewing;
  return (
    <div class={`rcard${playing ? ' is-playing' : ''}`} data-saved={x.id}>
      <div class="rcard-head">
        <button type="button" class="rplay" onClick={() => void b.playSaved(x.id)} aria-label={playing ? `停止「${x.name}」` : `聽「${x.name}」`} aria-pressed={playing}><PlayStop on={playing} /></button>
        <TextField class="rname-edit" value={x.name} label="收藏名稱" maxLength={40} onCommit={(v) => void b.renameSaved(x.id, { name: v.trim() || x.name })} />
        <small class="rlen">{x.blueprint.lengthTicks / 3840} 小節{x.scope === 'full' ? ' · 含鼓點' : ''}</small>
      </div>
      <RecipeStrip cells={cellsOf(x.blueprint)} length={x.blueprint.lengthTicks} onChord={(i) => { const r = x.blueprint.regions[i]; if (r) void s.listenChord(r.upper, r.bass, `sv:${x.id}:${i}`); }} showNames={!!s.settings.showTheory} />
      <small class="rwhy">{x.source.kind === 'recipe' ? `來自配方「${x.source.title}」` : x.source.title ? `來自「${x.source.title}」` : ''}</small>
      <div class="rcard-acts">
        <button type="button" class="ibtn ibtn-sm" aria-label="複製成新版本" title="複製成新版本" onClick={() => void b.duplicateSaved(x.id)}><Icon name="copy" size={16} /></button>
        <button type="button" class="ibtn ibtn-sm" aria-label="存成 .wild.json" title="存成 .wild.json（可以在 01 當伴奏）" onClick={() => { const f = b.exportSaved(x.id); if (f) download(f.name, f.blob); }}><Icon name="download" size={16} /></button>
        <button type="button" class="ibtn ibtn-sm" aria-label="刪除收藏" title="刪除收藏" onClick={() => void b.deleteSaved(x.id)}><Icon name="trash" size={16} /></button>
        <button type="button" class="pill pill-solid pill-sm" onClick={() => void b.useSaved(x.id)}><Icon name="arrowIn" size={14} />用這組</button>
      </div>
    </div>
  );
}
