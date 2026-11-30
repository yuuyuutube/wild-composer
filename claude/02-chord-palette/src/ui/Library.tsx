/** The swatch library: paint chips you tap to hear, and place with the round button. */
import { useState } from 'preact/hooks';
import { SWATCHES, FAMILY_NAMES, type SwatchDef, type SwatchFamily } from '@core/harmony/swatches';
import { Icon } from '@core/ui/icons';
import { palette, usePalette } from '../app/palette';
import { privateToDef } from '../app/ops';
import { ChordGlyph } from './glyphs';
import { NAME_OF_PC } from './theory';

type Tab = 'featured' | SwatchFamily | 'mine';
const TABS: Array<{ id: Tab; name: string }> = [
  { id: 'featured', name: '精選' },
  ...(Object.keys(FAMILY_NAMES) as SwatchFamily[]).map((f) => ({ id: f as Tab, name: FAMILY_NAMES[f] })),
  { id: 'mine', name: '我的' },
];

export function Library() {
  const s = usePalette();
  const [tab, setTab] = useState<Tab>('featured');
  const [q, setQ] = useState('');
  const list: SwatchDef[] = q.trim()
    ? [...SWATCHES, ...s.privates.map(privateToDef)].filter((x) => x.name.includes(q.trim()) || x.hint.includes(q.trim()))
    : tab === 'featured' ? SWATCHES.filter((x) => x.featured)
    : tab === 'mine' ? s.privates.map(privateToDef)
    : SWATCHES.filter((x) => x.family === tab);
  return (
    <section class="library" aria-label="色票庫">
      <div class="lib-tabs" role="tablist" aria-label="色票分類">
        {TABS.map((t) => (
          <button type="button" role="tab" aria-selected={tab === t.id && !q} class={`lib-tab${tab === t.id && !q ? ' is-active' : ''}`} onClick={() => { setTab(t.id); setQ(''); }}>
            {t.name}
          </button>
        ))}
      </div>
      <label class="lib-search">
        <Icon name="ear" size={16} />
        <input value={q} placeholder="找色票" aria-label="用名字找色票" onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
        {q && <button type="button" class="lib-clear" aria-label="清除" onClick={() => setQ('')}><Icon name="close" size={14} /></button>}
      </label>
      {tab === 'mine' && !q && !s.privates.length && (
        <p class="lib-empty">在色帶上選一格，調到喜歡的聲音後，按調色區的 <Icon name="heart" size={14} /> 收藏</p>
      )}
      <div class="pchips">
        {list.map((d) => <Chip def={d} key={d.id} />)}
      </div>
    </section>
  );
}

export function Chip({ def, compact }: { def: SwatchDef; compact?: boolean }) {
  const s = palette;
  const chord = s.chipChord(def.id);
  const selected = s.chip === def.id;
  const sounding = s.auditioning === `chip:${def.id}`;
  const canPlace = !!s.target;
  const mixing = !!s.selected && s.selected.upper.length > 0;
  const light = isLight(def.color);
  return (
    <div class={`pchip${selected ? ' is-selected' : ''}${sounding ? ' is-sounding' : ''}${compact ? ' pchip-compact' : ''}`} data-swatch={def.id}>
      <button type="button" class="pchip-face" style={{ background: def.color, color: light ? '#2B2722' : '#FBF8F2' }} onClick={() => void s.listenChip(def.id)} aria-label={`聽 ${def.name}`} title={def.hint}>
        {chord && <ChordGlyph upper={chord.upper} bass={chord.bass} w={46} h={42} color={light ? '#2B2722' : '#FBF8F2'} />}
      </button>
      <div class="pchip-label">
        <span class="pchip-name">{def.name}</span>
        {s.settings.showTheory && chord && chord.upper.length > 0 && <span class="pchip-theory">{NAME_OF_PC[((Math.round(chord.upper[0]) % 12) + 12) % 12]} · {def.theory}</span>}
      </div>
      {selected && (
        <div class="pchip-actions">
          <button type="button" class="pchip-act" disabled={!canPlace} onClick={() => void s.placeChip(def.id)} aria-label={`把 ${def.name} 放進選取的格子`} title={canPlace ? '放進選取的格子' : '先在色帶上點一格'}>
            <Icon name="arrowIn" size={18} />
          </button>
          {mixing && def.intervals.length > 0 && (
            <button type="button" class="pchip-act" onClick={() => s.openMix(def.id)} aria-label={`和 ${def.name} 混色`} title="和選取的格子混色">
              <Icon name="layers" size={18} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255; const g = (n >> 8) & 255; const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}
