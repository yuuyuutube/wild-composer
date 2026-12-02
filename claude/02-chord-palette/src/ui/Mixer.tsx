/**
 * The mixing area for the selected strip. Every control changes one musical
 * thing and you hear the result right away; each change is one undo step.
 */
import { useState } from 'preact/hooks';
import { IconButton } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { PERFORMANCES, type PerfId } from '@core/harmony/performance';
import { PERF_META } from '@core/harmony/patterns-lib01';
import { PERF_FAMILIES } from '@core/library/meta';
import { FamilyChips, familiesOf } from '@core/ui/FamilyChips';

/** The seven styles from 2.0 stay in view; the library's others open with 「更多」. */
const BASE_PERF_COUNT = 7;
import type { BassChoice, Spread } from '@core/harmony/voicing';
import { addVoice, moveVoice, removeVoice } from '@core/harmony/mixer';
import { isInScale } from '@core/domain/scales';
import { palette, usePalette } from '../app/palette';
import { hasFreePitch } from '../app/ops';
import { BassGlyph, ChordGlyph, PerfGlyph, SpreadGlyph, ThickGlyph } from './glyphs';
import { isLight } from './Library';
import { noteName } from './theory';
import { SaveSwatchDialog } from './dialogs';
import { BassLockGlyph } from './bpGlyphs';

const SPREADS: Array<{ id: Spread; name: string }> = [
  { id: 'close', name: '靠近' },
  { id: 'open', name: '展開' },
  { id: 'wide', name: '很開' },
];
const BASSES: Array<{ id: BassChoice; name: string }> = [
  { id: 'root', name: '落地' },
  { id: 'third', name: '輕一點' },
  { id: 'fifth', name: '撐住' },
  { id: 'seventh', name: '懸著' },
  { id: 'pedal', name: '不動的底' },
  { id: 'none', name: '漂浮' },
];

export function Mixer() {
  const [morePerf, setMorePerf] = useState(false);
  const [perfFamily, setPerfFamily] = useState<string | null>(null);
  const s = usePalette();
  const r = s.selected;
  const [saving, setSaving] = useState(false);
  if (!r) {
    if (!s.slot) return <section class="mixer mixer-empty" aria-label="調色區"><p class="hint-line"><Icon name="hand" size={18} />點色帶上的一格</p></section>;
    return (
      <section class="mixer mixer-empty" aria-label="空格">
        <div class="slot-actions">
          <button type="button" class="big-act" onClick={() => s.findMatches(true)}><Icon name="magnet" size={22} /><span>替這一格找搭配</span></button>
          <button type="button" class="big-act" onClick={() => void s.drawCard()}><Icon name="dice" size={22} /><span>抽一張色票</span></button>
          <button type="button" class="big-act" onClick={() => s.restSel()}><Icon name="pause" size={22} /><span>留白</span></button>
        </div>
        <p class="hint-line">或在左邊點一張色票，再按 <Icon name="arrowIn" size={16} /></p>
      </section>
    );
  }
  const rest = !r.upper.length && r.bass === null;
  const free = hasFreePitch(r);
  const ink = isLight(r.swatch.color) ? '#2B2722' : '#FBF8F2';
  const a = s.project.assistance;
  const step = (p: number, dir: 1 | -1) => {
    if (a.mode === 'zero-gravity') return dir * 0.25;
    if (a.mode === 'greenhouse') {
      for (let k = 1; k <= 3; k++) if (isInScale(p + dir * k, a.rootPitchClass, a.scaleIntervals)) return dir * k;
    }
    return dir;
  };
  /** Whole-chord move: to the next palette step in greenhouse, a semitone otherwise. */
  const rootStep = (root: number, dir: 1 | -1) => {
    if (a.mode !== 'greenhouse') return dir;
    for (let k = 1; k <= 4; k++) if (isInScale(Math.round(root) + dir * k, a.rootPitchClass, a.scaleIntervals)) return dir * k;
    return dir;
  };
  const addOne = () => {
    const top = r.upper[r.upper.length - 1] ?? 60;
    let q = top + 3;
    if (a.mode === 'greenhouse') { q = top + 1; while (!isInScale(q, a.rootPitchClass, a.scaleIntervals) || q - top < 3) q++; }
    void s.editSel({ upper: addVoice({ upper: r.upper, bass: r.bass }, q).upper }, '加一個聲音');
  };
  return (
    <section class="mixer" aria-label="調色區">
      <div class="mixer-head">
        <div class="mixer-swatch" style={{ background: rest ? '#F6F2EA' : r.swatch.color, color: ink }}>
          <ChordGlyph upper={r.upper} bass={r.bass} w={40} h={38} color={rest ? '#6E665C' : ink} />
        </div>
        <div class="mixer-title">
          <strong>{r.swatch.name}</strong>
          {r.source?.reason && <small>{r.source.reason}</small>}
          {r.edited && <small>這一格的音在別處改過；調整會重新產生</small>}
        </div>
        <div class="mixer-tools">
          <IconButton icon="ear" label="單獨聽這一格" size="sm" onClick={() => void s.audition('solo', 'work')} />
          <IconButton icon="loop" label={s.loopSel ? '取消只循環這一格' : '只循環這一格'} size="sm" active={s.loopSel} pressed={s.loopSel} onClick={() => s.setLoopSel(!s.loopSel)} />
          <IconButton icon="left" label="往前移一拍" size="sm" onClick={() => s.moveSel(-960)} />
          <IconButton icon="right" label="往後移一拍" size="sm" onClick={() => s.moveSel(960)} />
          <IconButton icon="squeeze" label="短一拍" size="sm" onClick={() => s.resizeSel(-960)} />
          <IconButton icon="stretch" label="長一拍" size="sm" onClick={() => s.resizeSel(960)} />
          <IconButton icon="copy" label="重複到後面" size="sm" onClick={() => s.duplicateSel()} />
          <IconButton icon="fliph" label="分成兩格" size="sm" onClick={() => s.splitSel()} />
          <IconButton icon="pin" label={r.locked ? '解開鎖定' : '鎖住（整段重新配色和底稿不會改它）'} size="sm" active={!!r.locked} pressed={!!r.locked} onClick={() => s.toggleLock()} />
          {r.bass !== null && <button type="button" class={`ibtn ibtn-sm${(r as { bassLock?: boolean }).bassLock ? ' is-active' : ''}`} aria-pressed={!!(r as { bassLock?: boolean }).bassLock} aria-label={(r as { bassLock?: boolean }).bassLock ? '解開低音' : '鎖住低音（煉金和育種不會改它）'} title={(r as { bassLock?: boolean }).bassLock ? '解開低音' : '鎖住低音'} onClick={() => s.bp.toggleBassLock()}><BassLockGlyph on={!!(r as { bassLock?: boolean }).bassLock} /></button>}
          {!rest && <IconButton icon="heart" label="收藏成我的色票" size="sm" onClick={() => setSaving(true)} />}
          <IconButton icon="trash" label="刪除這一格" size="sm" onClick={() => s.deleteSel()} />
        </div>
      </div>

      <div class="mixer-body">
      {!rest && (
          <div class="voices" aria-label="聲音成分">
            <div class="voice-col">
              {[...r.upper].map((p, i) => ({ p, i })).reverse().map(({ p, i }) => (
                <div class="voice-row">
                  <button type="button" class="voice-dot" style={{ background: r.swatch.color, color: ink }} onClick={() => void s.listenChord([p], null, `v${i}`)} aria-label={`聽這個聲音 ${s.settings.showTheory ? noteName(p) : ''}`}>
                    {s.settings.showTheory ? noteName(p) : ''}
                  </button>
                  <IconButton icon="down" label="這個聲音低一點" size="sm" onClick={() => void s.editSel({ upper: moveVoice({ upper: r.upper, bass: r.bass }, i, step(p, -1)).upper }, '移動一個聲音')} />
                  <IconButton icon="up" label="這個聲音高一點" size="sm" onClick={() => void s.editSel({ upper: moveVoice({ upper: r.upper, bass: r.bass }, i, step(p, 1)).upper }, '移動一個聲音')} />
                  <IconButton icon="octUp" label="高八度" size="sm" onClick={() => void s.editSel({ upper: moveVoice({ upper: r.upper, bass: r.bass }, i, 12).upper }, '移動一個聲音')} />
                  <IconButton icon="close" label="拿掉這個聲音" size="sm" disabled={r.upper.length <= 1} onClick={() => void s.editSel({ upper: removeVoice({ upper: r.upper, bass: r.bass }, i).upper }, '拿掉一個聲音')} />
                </div>
              ))}
              <button type="button" class="voice-add" onClick={addOne} disabled={r.upper.length >= 8}><Icon name="plus" size={18} /><span>加一個聲音</span></button>
              {r.bass !== null && (
                <div class="voice-row voice-bass">
                  <button type="button" class="voice-dot voice-dot-bass" onClick={() => void s.listenChord([], r.bass, 'bass')} aria-label="聽低音">{s.settings.showTheory ? noteName(r.bass) : ''}</button>
                  <IconButton icon="down" label="低音低一點" size="sm" onClick={() => void s.editSel({ bass: r.bass! - 1 }, '移動低音')} />
                  <IconButton icon="up" label="低音高一點" size="sm" onClick={() => void s.editSel({ bass: r.bass! + 1 }, '移動低音')} />
                </div>
              )}
            </div>
          </div>
      )}
      <div class="mixer-ctl">
      {!rest && (
        <>
          <div class="mix-group">
            <span class="mix-label">距離</span>
            <div class="opt-row">
              {SPREADS.map((o) => (
                <button type="button" class={`opt${r.voicing.spread === o.id && !r.custom ? ' is-active' : ''}`} disabled={free} aria-pressed={r.voicing.spread === o.id && !r.custom} onClick={() => void s.editSel({ voicing: { spread: o.id } }, o.name)}>
                  <SpreadGlyph spread={o.id} /><span>{o.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div class="mix-group">
            <span class="mix-label">高度</span>
            <div class="opt-row">
              <button type="button" class="opt opt-small" onClick={() => void s.editSel({ transpose: rootStep(r.root, -1) }, '整組低一點')}><Icon name="down" size={18} /><span>整組低一點</span></button>
              <button type="button" class="opt opt-small" onClick={() => void s.editSel({ transpose: rootStep(r.root, 1) }, '整組高一點')}><Icon name="up" size={18} /><span>整組高一點</span></button>
            </div>
          </div>
          <div class="mix-group">
            <span class="mix-label">厚薄</span>
            <div class="opt-row">
              <button type="button" class="opt" disabled={free || r.voicing.thickness <= -2} onClick={() => void s.editSel({ voicing: { thickness: r.voicing.thickness - 1 } }, '薄一點')}><ThickGlyph n={2} /><span>薄一點</span></button>
              <span class="thick-now" aria-label={`現在 ${r.upper.length} 個聲音`}><ThickGlyph n={Math.min(7, r.upper.length)} w={34} h={32} /></span>
              <button type="button" class="opt" disabled={free || r.voicing.thickness >= 2} onClick={() => void s.editSel({ voicing: { thickness: r.voicing.thickness + 1 } }, '厚一點')}><ThickGlyph n={5} /><span>厚一點</span></button>
            </div>
          </div>
          <div class="mix-group">
            <span class="mix-label">底色</span>
            <div class="opt-row opt-wrap">
              {BASSES.map((o) => (
                <button type="button" class={`opt${r.voicing.bass === o.id ? ' is-active' : ''}`} aria-pressed={r.voicing.bass === o.id} disabled={free && o.id !== 'none'} onClick={() => void s.editSel({ voicing: { bass: o.id } }, `底色：${o.name}`)}>
                  <BassGlyph bass={o.id} /><span>{o.name}</span>
                </button>
              ))}
            </div>
          </div>
          {free && <p class="hint-line">這一格有落在半音之間的聲音：用上面的上下鍵一個一個調，不會被拉回格子上。</p>}
        </>
      )}

      {!rest && (
        <div class="mix-group">
          <span class="mix-label">演奏</span>
          {morePerf && <FamilyChips families={familiesOf(PERFORMANCES, PERF_META)} value={perfFamily} onChange={setPerfFamily} names={PERF_FAMILIES} total={PERFORMANCES.length} />}
          <div class="opt-row opt-wrap">
            {(morePerf ? PERFORMANCES.filter((o) => !perfFamily || PERF_META[o.id]?.family === perfFamily) : PERFORMANCES.filter((o, i) => i < BASE_PERF_COUNT || o.id === r.perf)).map((o) => (
              <button type="button" class={`opt opt-perf${r.perf === o.id ? ' is-active' : ''}`} aria-pressed={r.perf === o.id} title={o.hint} onClick={() => void s.editSel({ perf: o.id as PerfId }, o.name)}>
                <PerfGlyph perf={o.id} /><span>{o.name}</span>
              </button>
            ))}
            {PERFORMANCES.length > BASE_PERF_COUNT && <button type="button" class={`opt opt-small${morePerf ? ' is-active' : ''}`} aria-expanded={morePerf} onClick={() => setMorePerf(!morePerf)}><Icon name="more" size={18} /><span>{morePerf ? '收起' : `更多演奏方式 ${PERFORMANCES.length - BASE_PERF_COUNT}`}</span></button>}
          </div>
          <div class="opt-row">
            <button type="button" class="opt opt-small" disabled={r.velocity <= 0.4} onClick={() => void s.editSel({ velocity: Math.round((r.velocity - 0.15) * 100) / 100 }, '輕一點')}><Icon name="quieter" size={18} /><span>輕</span></button>
            <button type="button" class="opt opt-small" disabled={r.velocity >= 1.15} onClick={() => void s.editSel({ velocity: Math.round((r.velocity + 0.15) * 100) / 100 }, '重一點')}><Icon name="louder" size={18} /><span>重</span></button>
            {(r.perf === 'ripple' || r.perf === 'cut' || r.perf === 'sparse') && (
              <button type="button" class={`opt opt-small${(r.density ?? 0.5) > 0.66 ? ' is-active' : ''}`} aria-pressed={(r.density ?? 0.5) > 0.66} onClick={() => void s.editSel({ density: (r.density ?? 0.5) > 0.66 ? 0.5 : 0.9 }, '疏密')}><Icon name="spray" size={18} /><span>密一點</span></button>
            )}
          </div>
        </div>
      )}

      </div>
      </div>
      {s.mix && <MixTable />}
      <SaveSwatchDialog open={saving} onClose={() => setSaving(false)} />
    </section>
  );
}

function MixTable() {
  const s = palette;
  const m = s.mix!;
  const r = s.selected!;
  const bDef = s.swatchDefs().find((d) => d.id === m.bId);
  const pc = (p: number) => ((Math.round(p) % 12) + 12) % 12;
  const shared = new Set(r.upper.map(pc).filter((x) => m.b.upper.some((q) => pc(q) === x)));
  return (
    <div class="mixtable" aria-label="混色桌">
      <div class="mix-ab">
        <button type="button" class="mix-chord" onClick={() => void s.listenMix('A')} aria-label="聽 A">
          <span class="mix-tag">A</span>
          <Dots upper={r.upper} shared={shared} color={r.swatch.color} />
        </button>
        <span class="mix-plus"><Icon name="plus" size={18} /></span>
        <button type="button" class="mix-chord" onClick={() => void s.listenMix('B')} aria-label="聽 B">
          <span class="mix-tag">B</span>
          <Dots upper={m.b.upper} shared={shared} color={bDef?.color ?? '#999'} />
        </button>
        <IconButton icon="close" label="關閉混色桌" size="sm" onClick={() => s.closeMix()} />
      </div>
      {m.note && <p class="hint-line">{m.note}</p>}
      <div class="mix-options">
        {m.options.map((o, i) => (
          <div class={`mix-opt${m.picked === i ? ' is-picked' : ''}`}>
            <button type="button" class="mix-opt-main" onClick={() => void s.listenMix(i)}>
              <ChordGlyph upper={o.chord.upper} bass={o.chord.bass} w={36} h={34} />
              <span><strong>{o.name}</strong><small>{o.hint}</small></span>
            </button>
            <button type="button" class="pill" onClick={() => void s.useMix(i)}>用這個</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Dots({ upper, shared, color }: { upper: number[]; shared: Set<number>; color: string }) {
  const lo = Math.min(...upper, 55) - 1;
  const hi = Math.max(...upper, 80) + 1;
  const h = 56;
  return (
    <svg width="40" height={h} viewBox={`0 0 40 ${h}`} aria-hidden="true">
      {upper.map((p) => {
        const y = h - 4 - ((p - lo) / (hi - lo)) * (h - 8);
        const s = shared.has(((Math.round(p) % 12) + 12) % 12);
        return <circle cx="20" cy={y} r="5" fill={s ? '#2B2722' : color} stroke="#2B2722" stroke-width={s ? 0 : 1} />;
      })}
    </svg>
  );
}
