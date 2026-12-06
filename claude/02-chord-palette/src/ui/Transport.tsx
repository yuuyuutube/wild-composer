import { MyRhythmSection } from '@core/ui/myRhythmSection';
import { editRhythmIn03 } from '../app/handoff';
/** Play / stop, what to hear, tempo, length, groove and layer volumes. */
import { useState } from 'preact/hooks';
import { engine } from '@core/audio/engine';
import { IconButton, Panel, Segmented, Slider, Switch } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { GrooveGlyph, MetroGlyph, BarsGlyph } from '@core/ui/artGlyphs';
import { GROOVES, grooveById, METRONOME_SOUNDS } from '@core/domain/grooves';
import { BAR_CHOICES, download, usePalette, type Hear } from '../app/palette';
import { HARMONY_TIMBRE_CHOICES, BASS_TIMBRE_CHOICES } from '../app/ops';
import { HearGlyph } from './glyphs';
import { TimbreGlyph } from '@core/ui/artGlyphs';
import { timbreById } from '@core/audio/patches';

export function Transport() {
  const s = usePalette();
  const [panel, setPanel] = useState<null | 'groove' | 'sound'>(null);
  const c = s.grooveCfg;
  return (
    <div class="cp-transport">
      <IconButton icon={s.playing && !s.spanAudition ? 'pause' : 'play'} label={s.playing && !s.spanAudition ? '暫停（空白鍵）' : '播放（空白鍵）'} size="lg" class="play-btn" onClick={() => void s.togglePlay()} />
      <IconButton icon="stop" label="停止" onClick={() => s.stop()} />
      <Segmented<Hear> label="聽什麼" class="seg-art hear-seg" value={s.hear} onChange={(v) => s.setHear(v)} options={[
        { value: 'melody', label: '原旋律', art: <HearGlyph mode="melody" /> },
        { value: 'harmony', label: '和聲', art: <HearGlyph mode="harmony" /> },
        { value: 'mix', label: '合奏', art: <HearGlyph mode="mix" /> },
      ]} />
      <div class="cp-tempo">
        <Slider label="速度" value={s.project.tempoBpm} min={50} max={160} step={1} left="慢" right="快" valueText={s.settings.showTheory ? `${s.project.tempoBpm}` : undefined} onInput={(v) => s.setTempo(v, false)} onCommit={(v) => s.setTempo(v, true)} showLabel={false} />
      </div>
      <button type="button" data-panel-toggle class={`ibtn ibtn-md groove-toggle${c.on ? ' is-active' : ''}`} aria-label="律動與節拍器" title="律動與節拍器" aria-pressed={c.on} onClick={() => setPanel(panel === 'groove' ? null : 'groove')}>
        <Icon name="drum" />
      </button>
      <button type="button" data-panel-toggle class="ibtn ibtn-md" aria-label="音色與音量" title="音色與音量" onClick={() => setPanel(panel === 'sound' ? null : 'sound')}>
        <Icon name="sliders" />
      </button>
      <GroovePanel open={panel === 'groove'} onClose={() => setPanel(null)} />
      <SoundPanel open={panel === 'sound'} onClose={() => setPanel(null)} />
    </div>
  );
}

function GroovePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = usePalette();
  const c = s.grooveCfg;
  const preset = grooveById(c.preset)!;
  const st = s.settings;
  return (
    <Panel open={open} onClose={onClose} title="律動" class="panel-groove">
      <Switch checked={c.on} label="鼓點" hint="可以先放鼓點再挑和聲。換鼓點不會改和聲或速度；預設不匯出。" onChange={(v) => s.setGroove({ on: v })} />
      {engine.grooveSwitchAt !== null && s.playing && <p class="panel-note">下一小節換成「{preset.name}」。</p>}
      <div class="groove-grid">
        {GROOVES.map((g) => {
          const active = g.id === c.preset;
          return (
            <button type="button" class={`groove-card${active ? ' is-active' : ''}${active && c.on ? ' is-on' : ''}`} aria-pressed={active} onClick={() => void s.auditionGroove(g.id)} title={g.feel}>
              <span class="groove-name">{g.name}</span>
              <GrooveGlyph preset={g} variant={active ? c.variant : 0} />
            </button>
          );
        })}
      </div>
      <Segmented label="變化" value={Math.min(c.variant, preset.variants.length - 1)} onChange={(v) => s.setGroove({ variant: v })} options={preset.variants.map((v, i) => ({ value: i, label: v.name }))} />
      <Slider label="鼓的音量" value={c.volume} min={0} max={1} step={0.01} onInput={(v) => s.setGroove({ volume: v })} />
      <MyRhythmSection rhythm={c.rhythm} presetName={preset.name}
        onImport={(text, name) => s.importRhythmText(text, name)}
        onEdit03={() => void editRhythmIn03(s)}
        onExport={() => { const f = s.exportRhythmFile(); if (f) { download(f.name, f.blob); s.say(`已匯出 ${f.name}`); } else s.say('目前沒有鼓點可以匯出', 'warn'); }}
        onClear={() => { s.setRhythm(null, '改回風格鼓點'); s.say(`改回「${preset.name}」（可復原）`); }} />
      <Switch checked={!!st.metronome} label="節拍器" hint="只在試聽時出現，不會匯出。" onChange={(v) => s.setMetronome({ on: v })} />
      <Segmented label="節拍器聲音" class="seg-art seg-stack" value={(st.metronomeSound as string) ?? 'wood'} onChange={(v) => s.setMetronome({ sound: v as never, on: true })} options={METRONOME_SOUNDS.map((m) => ({ value: m.id, label: m.name, art: <MetroGlyph sound={m.id} /> }))} />
    </Panel>
  );
}

function SoundPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = usePalette();
  const hv = s.voiceTimbre('harmony');
  const bv = s.voiceTimbre('bass');
  return (
    <Panel open={open} onClose={onClose} title="音色與音量" class="panel-sound">
      <section>
        <h3>和聲的聲音</h3>
        <div class="timbre-grid">
          {HARMONY_TIMBRE_CHOICES.map((id) => {
            const t = timbreById(id)!;
            return <button type="button" class={`timbre-card${hv === id ? ' is-active' : ''}`} aria-pressed={hv === id} title={t.feel} onClick={() => s.setVoice('harmony', id)}><TimbreGlyph t={t} w={72} h={22} /><span>{t.name}</span></button>;
          })}
        </div>
        <h3>低音的聲音</h3>
        <div class="timbre-grid">
          {BASS_TIMBRE_CHOICES.map((id) => {
            const t = timbreById(id)!;
            return <button type="button" class={`timbre-card${bv === id ? ' is-active' : ''}`} aria-pressed={bv === id} title={t.feel} onClick={() => s.setVoice('bass', id)}><TimbreGlyph t={t} w={72} h={22} /><span>{t.name}</span></button>;
          })}
        </div>
      </section>
      <section>
        <h3>音量</h3>
        {(['melody', 'harmony', 'bass'] as const).map((l) => (
          <div class="layer-row">
            <IconButton icon={s.layerMuted(l) ? 'mute' : 'volume'} label={s.layerMuted(l) ? '取消靜音' : '靜音'} size="sm" pressed={s.layerMuted(l)} onClick={() => s.toggleLayerMute(l)} />
            <Slider label={l === 'melody' ? '原旋律' : l === 'harmony' ? '和聲' : '低音'} value={s.layerGain(l)} min={0} max={1} step={0.01} onInput={(v) => s.setLayerGain(l, v, false)} onCommit={(v) => s.setLayerGain(l, v, true)} />
          </div>
        ))}
        <Slider label="總音量" value={s.settings.master ?? 0.7} min={0} max={1} step={0.01} onInput={(v) => s.setMaster(v)} />
      </section>
      <section>
        <h3>長度</h3>
        <div class="opt-row">
          {BAR_CHOICES.map((b) => {
            const on = s.project.lengthTicks === b * 3840;
            return <button type="button" class={`opt opt-small${on ? ' is-active' : ''}`} aria-pressed={on} onClick={() => void s.setBars(b)}><BarsGlyph bars={b} max={16} /><span>{b}</span></button>;
          })}
        </div>
        {!BAR_CHOICES.some((b) => b * 3840 === s.project.lengthTicks) && <p class="panel-note">這首的長度是 {Math.round((s.project.lengthTicks / 3840) * 100) / 100} 小節，照原樣保留。</p>}
        <Switch checked={!!s.settings.showTheory} label="顯示音名與和弦" hint="給想知道的人；平常不需要" onChange={(v) => { s.updateSettings({ showTheory: v }); s.emit(); }} />
      </section>
    </Panel>
  );
}
