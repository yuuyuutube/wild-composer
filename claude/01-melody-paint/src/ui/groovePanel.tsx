import { engine } from '../audio/engine';
import { expandGroove, GROOVES, grooveById, METRONOME_SOUNDS, type GroovePreset } from '../domain/grooves';
import { Panel, Segmented, Slider, Switch } from './controls';
import { Icon } from './icons';
import { ListenGlyph, MetroGlyph } from './artGlyphs';
import { useStudio } from './studio';

/** Tiny rhythm picture: one row of dots per drum voice, size = velocity. */
export function GrooveGlyph({ preset, variant }: { preset: GroovePreset; variant: number }) {
  const exp = expandGroove(preset, { variant, swing: null, density: 1, dynamics: 0.5 });
  const voices = [...new Set(exp.hits.map((h) => h.voice))];
  const W = 96;
  const H = Math.max(14, voices.length * 6 + 2);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" class="groove-glyph">
      {[0.25, 0.5, 0.75].map((f) => <line x1={f * W} x2={f * W} y1="0" y2={H} stroke="currentColor" opacity=".12" />)}
      {exp.hits.map((h) => (
        <circle cx={2 + (h.tick / exp.lengthTicks) * (W - 4)} cy={4 + voices.indexOf(h.voice) * 6} r={0.8 + h.vel * 1.8} fill="currentColor" opacity={0.35 + h.vel * 0.6} />
      ))}
    </svg>
  );
}

export function GroovePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const c = s.grooveCfg;
  const preset = grooveById(c.preset)!;
  const switchAt = engine.grooveSwitchAt;
  const empty = s.project.notes.length === 0;
  const st = s.settings;
  return (
    <Panel open={open} onClose={onClose} title="律動" class="panel-groove">
      <Switch checked={c.on} label="鼓點" hint={empty ? '空白畫布也能先放著鼓點，邊聽邊畫。' : '只是創作參考，預設不會進入匯出的作品。'} onChange={(v) => s.setGroove({ on: v })} />
      <Segmented label="聽什麼" class="seg-art" value={s.listen} onChange={(v) => s.setListen(v)} options={[{ value: 'all', label: '全部', art: <ListenGlyph mode="all" /> }, { value: 'groove', label: '只聽鼓點', art: <ListenGlyph mode="groove" /> }, { value: 'melody', label: '只聽旋律', art: <ListenGlyph mode="melody" /> }]} />
      {switchAt !== null && s.playing && <p class="panel-note">下一小節換成「{preset.name}」。</p>}
      <div class="groove-grid">
        {GROOVES.map((g) => {
          const active = g.id === c.preset;
          return (
            <button type="button" class={`groove-card${active ? ' is-active' : ''}${active && c.on ? ' is-on' : ''}`} aria-pressed={active} onClick={() => s.auditionGroove(g.id)} title={g.feel}>
              <span class="groove-name">{g.name}</span>
              <GrooveGlyph preset={g} variant={active ? c.variant : 0} />
              <span class="groove-feel">{g.feel}</span>
            </button>
          );
        })}
      </div>
      <section>
        <h3>{preset.name}</h3>
        <Segmented label="變化" value={Math.min(c.variant, preset.variants.length - 1)} onChange={(v) => s.setGroove({ variant: v })} options={preset.variants.map((v, i) => ({ value: i, label: v.name }))} />
        <Slider label="音量" value={c.volume} min={0} max={1} step={0.01} onInput={(v) => s.setGroove({ volume: v })} />
        <Slider label="鬆緊" value={c.swing ?? preset.swing} min={0} max={0.6} step={0.01} left="直" right="晃" valueText={c.swing === null ? '原樣' : undefined} onInput={(v) => s.setGroove({ swing: v })} />
        <Slider label="疏密" value={c.density} min={0} max={1} step={0.01} left="疏" right="密" onInput={(v) => s.setGroove({ density: v })} />
        <Slider label="起伏" value={c.dynamics} min={0} max={1} step={0.01} left="平" right="強烈" onInput={(v) => s.setGroove({ dynamics: v })} />
        <div class="row-2">
          {c.swing !== null && <button type="button" class="pill" onClick={() => s.setGroove({ swing: null })}>鬆緊回到原樣</button>}
          {s.project.tempoBpm !== preset.suggestedBpm && (
            <button type="button" class="pill" onClick={() => s.setTempo(preset.suggestedBpm, true)}>用建議速度 {preset.suggestedBpm}</button>
          )}
        </div>
      </section>
      <section>
        <h3>節拍器</h3>
        <Switch checked={!!st.metronome} label="節拍器" hint={c.on && st.metronome ? '鼓點和節拍器同時開著。' : '只在試聽時出現，不會匯出。'} onChange={(v) => s.setMetronome({ on: v })} />
        <Segmented label="節拍器聲音" class="seg-art seg-stack" value={(st.metronomeSound as string) ?? 'click'} onChange={(v) => s.setMetronome({ sound: v as never, on: true })} options={METRONOME_SOUNDS.map((m) => ({ value: m.id, label: m.name, art: <MetroGlyph sound={m.id} /> }))} />
        <Slider label="音量" value={st.metronomeVolume ?? 0.5} min={0} max={1} step={0.01} onInput={(v) => s.setMetronome({ volume: v })} />
      </section>
      <p class="panel-note"><Icon name="drum" size={14} /> 鼓點與節拍器都跟同一個播放時鐘走；換風格會在下一小節生效。</p>
    </Panel>
  );
}
