/** The inspiration drawer: suggestions for a spot, next colour, a random card, sketches, and how much help you want. */
import { IconButton, Switch } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { ModeGlyph } from '@core/ui/artGlyphs';
import { PALETTES } from '@core/domain/scales';
import { SKETCHES } from '@core/harmony/sketches';
import { CATEGORY_NAMES } from '@core/harmony/context';
import type { Mode } from '@core/domain/types';
import { usePalette } from '../app/palette';
import { CategoryGlyph, ChordGlyph, SketchGlyph } from './glyphs';
import { isLight } from './Library';
import { NAME_OF_PC } from './theory';
import { Alchemy } from './Alchemy';
import { DeepTools, SurpriseSection, WorldsSection } from './Explore';

const MODES: Array<{ id: Mode; name: string; hint: string }> = [
  { id: 'greenhouse', name: '溫室', hint: '照顧旋律和色票，給穩定與柔和的選擇' },
  { id: 'wild', name: '野生', hint: '更多借來的顏色、意外和摩擦' },
  { id: 'zero-gravity', name: '無重力', hint: '不吸附，落在半音之間的旋律也照原樣' },
];

export function Drawer() {
  const s = usePalette();
  const sg = s.suggestions;
  return (
    <section class="drawer" aria-label="靈感">
      <div class="drawer-acts">
        <button type="button" class="big-act" onClick={() => s.findMatches(true)} disabled={!s.target}><Icon name="magnet" size={22} /><span>找搭配</span></button>
        <button type="button" class="big-act" onClick={() => s.nextColour()}><Icon name="arrowIn" size={22} /><span>下一個顏色</span></button>
        <button type="button" class="big-act" onClick={() => void s.drawCard()}><Icon name="dice" size={22} /><span>抽一張</span></button>
      </div>
      <button type="button" class="wide-act" onClick={() => void s.recolourAll()} disabled={!s.regions.length}><Icon name="wash" size={20} /><span>整段重新配色</span></button>
      <Alchemy />
      <SurpriseSection />
      <WorldsSection />
      <DeepTools />

      {sg && (
        <div class="suggest" aria-label="搭配候選">
          <div class="suggest-head">
            <span>第 {Math.floor(sg.span.start / 3840) + 1} 小節{sg.span.end - sg.span.start !== 3840 ? '附近' : ''}</span>
            <IconButton icon="dice" label="換一批" size="sm" onClick={() => s.findMatches(true)} />
          </div>
          {sg.items.map((c, i) => {
            const ink = isLight(c.swatch.color) ? '#2B2722' : '#FBF8F2';
            const picked = sg.picked === i && !!s.candidate;
            return (
              <div class={`sug${picked ? ' is-picked' : ''}`} data-suggestion={i}>
                <button type="button" class="sug-main" onClick={() => void s.pickSuggestion(i, 'span')} aria-label={`預聽 ${c.swatch.name}：${c.reason}`}>
                  <span class="sug-chip" style={{ background: c.swatch.color }}><ChordGlyph upper={c.upper} bass={c.bass} w={34} h={34} color={ink} /></span>
                  <span class="sug-text">
                    <span class="sug-cat"><CategoryGlyph cat={c.category} />{CATEGORY_NAMES[c.category]}</span>
                    <strong>{c.swatch.name}{s.settings.showTheory ? ` · ${NAME_OF_PC[((Math.round(c.root) % 12) + 12) % 12]} ${c.swatch.theory}` : ''}</strong>
                    <small>{c.reason}</small>
                  </span>
                </button>
              </div>
            );
          })}
          {!sg.items.length && <p class="hint-line">這裡找不到不同的搭配，換一批試試</p>}
        </div>
      )}

      <div class="drawer-sec">
        <h3 class="sec-title"><Icon name="sketch" size={18} />底稿</h3>
        <div class="sketches">
          {SKETCHES.map((d) => {
            const on = s.sketch?.id === d.id && s.candidate?.kind === 'sketch';
            const colors = on ? s.sketch!.chords.slice(0, 4).map((c) => c.swatch.color) : undefined;
            return (
              <button type="button" class={`sketch${on ? ' is-active' : ''}`} onClick={() => void s.previewSketch(d.id, on)} aria-pressed={on} title={d.hint}>
                <SketchGlyph def={d} colors={colors} />
                <span><strong>{d.name}</strong><small>{d.hint}</small></span>
              </button>
            );
          })}
        </div>
      </div>

      <div class="drawer-sec">
        <h3 class="sec-title"><Icon name="magnet" size={18} />幫忙的程度</h3>
        <Switch checked={s.cfg.magnet} onChange={(v) => s.setMagnet(v)} label="和聲磁力" hint={s.cfg.magnet ? '候選會參考旋律和前後的顏色' : '關閉：隨手抽，不幫你挑'} />
        <div class="opt-row">
          {MODES.map((m) => (
            <button type="button" class={`opt${s.project.assistance.mode === m.id ? ' is-active' : ''}`} aria-pressed={s.project.assistance.mode === m.id} title={m.hint} onClick={() => s.setMode(m.id)}>
              <ModeGlyph mode={m.id} /><span>{m.name}</span>
            </button>
          ))}
        </div>
        <p class="hint-line small">只影響新的候選；已經放上的顏色都不會被改。</p>
      </div>

      <div class="drawer-sec">
        <h3 class="sec-title"><Icon name="ear" size={18} />聲音環境</h3>
        <RootRing />
        <div class="opt-row opt-wrap">
          {PALETTES.filter((x) => x.intervals.length < 12).slice(0, 8).map((pal) => {
            const on = pal.intervals.join() === s.project.assistance.scaleIntervals.join();
            return <button type="button" class={`opt opt-small${on ? ' is-active' : ''}`} aria-pressed={on} onClick={() => s.setPaletteRoot(s.project.assistance.rootPitchClass, pal.intervals)}>{pal.name}</button>;
          })}
        </div>
      </div>
    </section>
  );
}

/** Pick the "home" of the palette by ear: twelve dots, each plays its home chord. */
function RootRing() {
  const s = usePalette();
  const root = s.project.assistance.rootPitchClass;
  const R = 46;
  return (
    <div class="root-ring">
      <svg width="120" height="120" viewBox="0 0 120 120" role="radiogroup" aria-label="回家的位置">
        <circle cx="60" cy="60" r={R} fill="none" stroke="#D8CFC0" stroke-width="1" />
        {Array.from({ length: 12 }, (_, i) => {
          const pc = (i * 7) % 12; // circle of fifths: neighbours sound related
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          const on = pc === root;
          return (
            <g role="radio" aria-checked={on} aria-label={s.settings.showTheory ? NAME_OF_PC[pc] : `位置 ${i + 1}`} tabIndex={on ? 0 : -1} class="ring-dot"
              onClick={() => { s.setPaletteRoot(pc); void s.listenChord([pc + 60, pc + 64 + (s.project.assistance.scaleIntervals.includes(4) ? 0 : -1), pc + 67].map((x) => (x > 71 ? x - 12 : x)), pc + 36, 'root'); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); s.setPaletteRoot(pc); } }}>
              <circle cx={60 + Math.cos(a) * R} cy={60 + Math.sin(a) * R} r={on ? 9 : 6} fill={on ? '#2B2722' : '#FBF8F2'} stroke="#2B2722" stroke-width="1.2" />
              {s.settings.showTheory && <text x={60 + Math.cos(a) * (R - 18)} y={60 + Math.sin(a) * (R - 18) + 3.5} text-anchor="middle" class="ring-name">{NAME_OF_PC[pc]}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
