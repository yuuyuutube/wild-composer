/**
 * 煉金: pick a range (this strip / the whole piece), a tool, then listen to the
 * original and 2–4 variants while it keeps playing. Take all of a variant, or
 * only one strip of it. Locked strips never change.
 */
import { Slider } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { usePalette } from '../app/palette';
import { TOOLS } from '../blueprint/alchemy';
import { ToolGlyph } from './bpGlyphs';

export function Alchemy() {
  const s = usePalette();
  const b = s.bp;
  const a = b.alchemy;
  const hasCells = s.regions.some((r) => r.upper.length);
  const cellOk = !!s.selected && s.selected.upper.length > 0;
  const scope = a?.scope ?? (cellOk && b.scopePref === 'cell' ? 'cell' : 'all');
  return (
    <div class="drawer-sec alchemy" aria-label="煉金">
      <h3 class="sec-title"><ToolGlyph tool="wild" size={18} />煉金</h3>
      {!hasCells && <p class="hint-line small">先放一組和聲，再來改造它</p>}
      {hasCells && (
        <>
          <div class="opt-row" role="radiogroup" aria-label="範圍">
            <button type="button" role="radio" aria-checked={scope === 'cell'} disabled={!cellOk} class={`pill pill-sm${scope === 'cell' ? ' is-active' : ''}`} onClick={() => b.setScope('cell')} title={cellOk ? undefined : '先點色帶上的一格'}>這一格</button>
            <button type="button" role="radio" aria-checked={scope === 'all'} class={`pill pill-sm${scope === 'all' ? ' is-active' : ''}`} onClick={() => b.setScope('all')}>整段</button>
          </div>
          <div class="tools" role="group" aria-label="煉金工具">
            {TOOLS.map((t) => (
              <button type="button" class={`tool${a?.tool === t.id ? ' is-active' : ''}`} aria-pressed={a?.tool === t.id} title={t.hint} data-tool={t.id} onClick={() => b.openTool(t.id, scope)}>
                <ToolGlyph tool={t.id} size={24} /><span>{t.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {a && <AlchemyResults />}
    </div>
  );
}

function AlchemyResults() {
  const s = usePalette();
  const b = s.bp;
  const a = b.alchemy!;
  const tool = TOOLS.find((t) => t.id === a.tool)!;
  const v = a.picked >= 0 ? a.variants[a.picked] : null;
  const stale = b.alchemyStale;
  return (
    <div class="alc" data-alchemy={a.tool}>
      <p class="hint-line small">{tool.hint}{a.scope === 'cell' ? '（這一格）' : '（整段；鎖住的格子不變）'}</p>
      {a.tool === 'density' && (
        <Slider value={a.level} min={-2} max={2} step={1} label="濃淡" left="淡" right="濃" valueText={a.level > 0 ? `濃 ${a.level}` : a.level < 0 ? `淡 ${-a.level}` : '原樣'} onInput={(x) => void b.setLevel(x)} />
      )}
      {a.tool === 'wild' && (
        <div class="opt-row" role="radiogroup" aria-label="變異強度">
          {([1, 2, 3] as const).map((n) => <button type="button" role="radio" aria-checked={a.strength === n} class={`pill pill-sm${a.strength === n ? ' is-active' : ''}`} onClick={() => b.setStrength(n)}>{['一點點', '中等', '很多'][n - 1]}</button>)}
        </div>
      )}
      {stale && <p class="hint-line small warn-line">作品改過了 <button type="button" class="pill pill-sm" onClick={() => b.refreshTool()}>重新產生</button></p>}
      <div class="alc-list" role="radiogroup" aria-label="原版與變體">
        <button type="button" role="radio" aria-checked={a.picked === -1} class={`alc-opt${a.picked === -1 ? ' is-picked' : ''}`} onClick={() => void b.pickVariant(-1)} data-variant="orig">
          <strong>原版</strong><small>現在的樣子</small>
        </button>
        {a.variants.map((x, i) => (
          <button type="button" role="radio" aria-checked={a.picked === i} class={`alc-opt${a.picked === i ? ' is-picked' : ''}`} onClick={() => void b.pickVariant(i)} data-variant={x.id}>
            <strong>{x.name}</strong><small>{x.hint}</small>
          </button>
        ))}
      </div>
      {a.note && <p class="hint-line small">{a.note}</p>}
      {v && v.cells.length > 1 && (
        <div class="alc-cells" aria-label="只採用其中一格">
          <span class="mix-label">只要其中一格</span>
          <div class="opt-row opt-wrap">
            {v.cells.map((c) => <button type="button" class="pill pill-sm" onClick={() => b.acceptCell(c)}>第 {Math.floor(c.start / 3840) + 1}{c.end - c.start < 3840 ? `.${Math.round(((c.start % 3840) / 3840) * 4) + 1}` : ''} 格</button>)}
          </div>
        </div>
      )}
      <div class="alc-foot">
        {a.tool !== 'density' && <button type="button" class="pill" onClick={() => b.rerollTool()}><Icon name="dice" size={16} />換一批</button>}
        <button type="button" class="pill" onClick={() => b.closeTool()}><Icon name="close" size={16} />收起</button>
        <button type="button" class="pill pill-solid" disabled={!v || stale} onClick={() => b.acceptVariant()} data-accept-variant><Icon name="check" size={16} />採用</button>
      </div>
    </div>
  );
}
