import { useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { GROOVES, grooveById, METRONOME_SOUNDS } from '../domain/grooves';
import { GROOVE_META } from '../library/grooves-lib01';
import { GROOVE_FAMILIES } from '../library/meta';
import { prefs } from '../library/prefs';
import { FamilyChips, familiesOf } from './FamilyChips';
import { Panel, Segmented, Slider, Switch } from './controls';
import { Icon } from './icons';
import { ListenGlyph, MetroGlyph } from './artGlyphs';
import { useStudio } from './studio';
import { PARTNER_KINDS, type PartnerKind } from '../domain/partner';
import { backingOf } from '../harmony/backings';
import { MyRhythmSection } from './myRhythmSection';
import { editRhythmIn03 } from './handoff';
import { download } from './studio';

/** Small picture of each companion: a held line, steps, or a soft stack. */
function PartnerGlyph({ kind }: { kind: PartnerKind }) {
  return (
    <svg viewBox="0 0 48 24" width="48" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      {kind === 'drone' && <><path d="M4 18h40" /><path d="M4 12h40" opacity=".45" /></>}
      {kind === 'bass' && <><path d="M4 18h9M24 18h9" /><path d="M14 12h9M34 12h9" opacity=".7" /></>}
      {kind === 'pad' && <><path d="M4 19h40" opacity=".8" /><path d="M4 14h40" opacity=".55" /><path d="M4 9h40" opacity=".35" /><path d="M4 4h40" opacity=".2" /></>}
    </svg>
  );
}

export { GrooveGlyph } from './artGlyphs';
import { GrooveGlyph } from './artGlyphs';

export function GroovePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const c = s.grooveCfg;
  const preset = grooveById(c.preset)!;
  const switchAt = engine.grooveSwitchAt;
  const empty = s.project.notes.length === 0;
  const st = s.settings;
  const [gFamily, setGFamily] = useState<string | null>(null);
  const pc = s.partnerCfg;
  const hasBacking = !!backingOf(s.project);
  const grooveList = GROOVES.filter((g) => !prefs().hidden.includes(`groove:${g.id}`) || g.id === c.preset);
  return (
    <Panel open={open} onClose={onClose} title="律動" class="panel-groove">
      <Switch checked={c.on} label="鼓點" hint={empty ? '空白畫布也能先放著鼓點，邊聽邊畫。' : '只是創作參考，預設不會進入匯出的作品。'} onChange={(v) => s.setGroove({ on: v })} />
      <Segmented label="聽什麼" class="seg-art" value={s.listen} onChange={(v) => s.setListen(v)} options={[{ value: 'all', label: '全部', art: <ListenGlyph mode="all" /> }, { value: 'groove', label: '只聽鼓點', art: <ListenGlyph mode="groove" /> }, { value: 'melody', label: '只聽旋律', art: <ListenGlyph mode="melody" /> }]} />
      {switchAt !== null && s.playing && <p class="panel-note">下一小節換成「{preset.name}」。</p>}
      <FamilyChips families={familiesOf(grooveList, GROOVE_META)} value={gFamily} onChange={setGFamily} names={GROOVE_FAMILIES} total={grooveList.length} />
      <div class="groove-grid">
        {(gFamily ? grooveList.filter((g) => GROOVE_META[g.id]?.family === gFamily) : grooveList).map((g) => {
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
        <Switch checked={!!c.adaptive} label="跟著旋律" hint="旋律忙的地方，細碎的鈸聲退後；旋律休息的小節，鼓多說一點。大鼓和主要的小鼓不變。" onChange={(v) => s.setGroove({ adaptive: v })} />
        <div class="row-2">
          {c.swing !== null && <button type="button" class="pill" onClick={() => s.setGroove({ swing: null })}>鬆緊回到原樣</button>}
          {s.project.tempoBpm !== preset.suggestedBpm && (
            <button type="button" class="pill" onClick={() => s.setTempo(preset.suggestedBpm, true)}>用建議速度 {preset.suggestedBpm}</button>
          )}
        </div>
      </section>
      <MyRhythmSection rhythm={c.rhythm} presetName={preset.name}
        onImport={(text, name) => s.importRhythmText(text, name)}
        onEdit03={() => void editRhythmIn03(s)}
        onExport={() => { const f = s.exportRhythmFile(); if (f) { download(f.name, f.blob); s.say(`已匯出 ${f.name}`); } else s.say('目前沒有鼓點可以匯出', 'warn'); }}
        onClear={() => { s.setRhythm(null, '改回風格鼓點'); s.say(`改回「${preset.name}」（可復原）`); }} />
      <section data-partner>
        <h3>伴奏夥伴</h3>
        <Switch checked={pc.on} label="伴奏夥伴" hint={hasBacking ? '跟著和聲底色每一段的根音走。' : '跟著色票的根音走，只用色票裡有的音。不會寫進作品。'} onChange={(v) => { s.setPartner({ on: v }); if (v && !s.playing) void s.togglePlay(); }} />
        <Segmented label="夥伴的樣子" class="seg-art seg-stack" value={pc.kind} onChange={(v: PartnerKind) => { s.setPartner({ kind: v, on: true }); if (!s.playing) void s.togglePlay(); }} options={PARTNER_KINDS.map((k) => ({ value: k.id, label: k.name, hint: k.hint, art: <PartnerGlyph kind={k.id} /> }))} />
        <Slider label="音量" value={pc.volume} min={0} max={1} step={0.01} onInput={(v) => s.setPartner({ volume: v })} />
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
