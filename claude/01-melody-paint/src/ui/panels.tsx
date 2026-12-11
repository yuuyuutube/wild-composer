import { backingOf } from '../harmony/backings';
import { harmonyOf } from '../harmony/model';
import { suggestRoles } from '../harmony/importBacking';
import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { timbreById, timbreIdOf, TIMBRES } from '../audio/patches';
import { TIMBRE_META } from '../library/timbres-lib01';
import { TIMBRE_FAMILIES } from '../library/meta';
import { prefs } from '../library/prefs';
import { FamilyChips, familiesOf } from './FamilyChips';
import { ADVANCED_BRUSHES, brushById, BRUSHES } from '../domain/brushes';
import { DEMOS } from '../domain/demos';
import { ticksToSec } from '../domain/music';
import { trackExt } from '../domain/project';
import { NOTE_NAMES, PALETTES, paletteFor, paletteMotif } from '../domain/scales';
import { grooveById } from '../domain/grooves';
import { TICKS_PER_BAR, type Project } from '../domain/types';
import * as db from '../storage/db';
import { midiLosses } from '../storage/midi';
import type { ImportResult } from '../storage/wmf';
import { Dialog, IconButton, Panel, Pill, Segmented, Slider, Switch, TextField } from './controls';
import { Icon } from './icons';
import { BarsGlyph, ExportGlyph, PitchSnapGlyph, RangeGlyph, TimbreGlyph, TimeGridGlyph, ZoomGlyph } from './artGlyphs';
import { download, studio, useStudio } from './studio';
import { sendTo02, sendTo05 } from './handoff';
import { pigment } from './theme';

/** Twelve-dot ring showing which pitch classes a palette allows. */
export function ScaleRing({ intervals, size = 26 }: { intervals: number[]; size?: number }) {
  const r = size / 2 - 3;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" class="ring">
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const on = intervals.includes(i);
        return <circle cx={size / 2 + r * Math.cos(a)} cy={size / 2 + r * Math.sin(a)} r={on ? 2.3 : 1.1} fill={on ? 'currentColor' : 'currentColor'} opacity={on ? (i === 0 ? 1 : 0.8) : 0.25} />;
      })}
    </svg>
  );
}

export function playMotif(root: number, intervals: number[]) {
  studio.ensureAudio().then((ok) => {
    if (!ok) return;
    const patch = studio.project.patches.find((x) => x.id === studio.activeTrack.patchId)!;
    const eighth = 0.25;
    for (const m of paletteMotif(root, intervals)) {
      engine.playNote(patch, { pitch: m.pitch, durationTicks: Math.round(m.dur * 480 * 0.92), velocity: 0.7 }, studio.activeTrack.gain, 120, m.start * eighth);
    }
  });
}

export function PalettePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const a = s.project.assistance;
  const [more, setMore] = useState(false);
  const current = paletteFor(a.scaleIntervals);
  return (
    <Panel open={open} onClose={onClose} title="音高色票" class="panel-palette">
      <p class="panel-note">{a.pitchSnap === 'scale' ? '畫的音會落在這組音上。' : a.pitchSnap === 'chromatic' ? '野生模式：所有半音都能用，這組音只是淡淡的參考線。' : '無重力：音高不會吸附，這組音只是參考。'}</p>
      <div class="palette-grid">
        {PALETTES.map((pl) => {
          const active = current?.id === pl.id;
          return (
            <div class={`palette-chip${active ? ' is-active' : ''}`}>
              <button type="button" class="palette-pick" aria-pressed={active} onClick={() => { s.setAssist({ scaleIntervals: [...pl.intervals] }); playMotif(a.rootPitchClass, pl.intervals); }}>
                <ScaleRing intervals={pl.intervals} />
                <span>{pl.name}</span>
              </button>
              <IconButton icon="play" label={`試聽「${pl.name}」`} size="sm" onClick={() => playMotif(a.rootPitchClass, pl.intervals)} />
            </div>
          );
        })}
      </div>
      <button type="button" class="disclosure" aria-expanded={more} onClick={() => setMore(!more)}>
        <Icon name={more ? 'up' : 'down'} size={16} />
        <span>音樂資訊</span>
      </button>
      {more && (
        <div class="theory">
          <p>{current ? `${current.theory}，起點 ${NOTE_NAMES[a.rootPitchClass]}` : `自訂音集合，起點 ${NOTE_NAMES[a.rootPitchClass]}`}</p>
          <div class="root-row" role="radiogroup" aria-label="起點音">
            {NOTE_NAMES.map((n, i) => (
              <button type="button" role="radio" aria-checked={a.rootPitchClass === i} class={`root-btn${a.rootPitchClass === i ? ' is-active' : ''}`} onClick={() => { s.setAssist({ rootPitchClass: i }); playMotif(i, a.scaleIntervals); }}>{n}</button>
            ))}
          </div>
          <p class="panel-note">自選音：點下面的音加入或移除。</p>
          <div class="root-row">
            {NOTE_NAMES.map((_, i) => {
              const iv = i;
              const on = a.scaleIntervals.includes(iv);
              const label = NOTE_NAMES[(a.rootPitchClass + iv) % 12];
              return (
                <button type="button" aria-pressed={on} disabled={iv === 0} class={`root-btn${on ? ' is-on' : ''}`} onClick={() => {
                  const next = on ? a.scaleIntervals.filter((x) => x !== iv) : [...a.scaleIntervals, iv].sort((x, y) => x - y);
                  s.setAssist({ scaleIntervals: next });
                }}>{label}</button>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}

export function TimbrePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tFamily, setTFamily] = useState<string | null>(null);
  const s = useStudio();
  const track = s.activeTrack;
  const patch = s.project.patches.find((x) => x.id === track.patchId);
  const tid = patch ? timbreIdOf(patch) : null;
  const foreign = patch && !s.isRich(patch.id);
  const tryTimbre = (id: string) => {
    s.ensureAudio().then((ok) => {
      if (!ok) return;
      const t = timbreById(id)!;
      const pp = { id: 'try', name: t.name, portable: t.portable, extensions: { 'claude.wild-composer': { recipe: t.recipe } } };
      const seq: Array<[number, number, number]> = [[64, 0, 0.3], [67, 0.32, 0.3], [71, 0.64, 0.9]];
      for (const [pitch, at, dur] of seq) engine.playNote(pp, { pitch, durationTicks: Math.round(dur * 1600), velocity: 0.72 }, track.gain, 100, at);
    });
  };
  const timbreList = TIMBRES.filter((t) => !prefs().hidden.includes(`timbre:${t.id}`) || t.id === tid);
  return (
    <Panel open={open} onClose={onClose} title={`音色 · ${track.name}`} class="panel-timbre">
      {foreign && <p class="panel-note warn">目前的「{patch!.name}」來自匯入的檔案，以可攜近似版本播放，可能和原作的聲音不同。</p>}
      <FamilyChips families={familiesOf(timbreList, TIMBRE_META)} value={tFamily} onChange={setTFamily} names={TIMBRE_FAMILIES} total={timbreList.length} />
      <div class="timbre-list">
        {(tFamily ? timbreList.filter((t) => TIMBRE_META[t.id]?.family === tFamily) : timbreList).map((t) => (
          <div class={`timbre-row${tid === t.id && !foreign ? ' is-active' : ''}`}>
            <button type="button" class="timbre-pick" aria-pressed={tid === t.id} onClick={() => { s.setTimbre(t.id); tryTimbre(t.id); }}>
              <TimbreGlyph t={t} />
              <span class="timbre-text">
                <span class="timbre-name">{t.name}</span>
                <span class="timbre-feel">{t.feel}</span>
              </span>
            </button>
            <IconButton icon="play" label={`試聽「${t.name}」`} size="sm" onClick={() => tryTimbre(t.id)} />
          </div>
        ))}
      </div>
      <ToneSection />
      <Switch checked={engine.portable} label="可攜音色" hint="只用檔案內的簡易版本發聲，方便和其他實作比較。" onChange={(v) => { engine.portable = v; s.updateSettings({ portable: v }); s.emit(); }} />
    </Panel>
  );
}

/** P2: reversible tone tweak for the active voice (on top of the timbre; 回到原本 removes it). */
function ToneSection() {
  const s = useStudio();
  const track = s.activeTrack;
  const tone = s.toneOf(track.id);
  const base = useRef<typeof s.project | null>(null);
  const changed = Math.abs(tone.bright) > 1e-3 || Math.abs(tone.attack) > 1e-3 || Math.abs(tone.release) > 1e-3;
  const live = (k: 'bright' | 'attack' | 'release') => (v: number) => {
    if (!base.current) base.current = s.project;
    s.setTone(track.id, { [k]: v });
  };
  const done = () => { if (base.current) s.commitToneFrom(base.current); base.current = null; };
  const hear = () => {
    s.ensureAudio().then((ok) => {
      if (!ok) return;
      const patch = s.project.patches.find((x) => x.id === track.patchId);
      if (!patch) return;
      for (const [pitch, at, dur] of [[64, 0, 0.3], [67, 0.32, 0.3], [71, 0.64, 0.9]] as const) engine.playNote(patch, { pitch, durationTicks: Math.round(dur * 1600), velocity: 0.72 }, track.gain, 100, at, s.toneOf(track.id));
    });
  };
  return (
    <section class="tone-section" data-tone>
      <h3>微調這個聲部</h3>
      <Slider label="亮度" value={tone.bright} min={-1} max={1} step={0.05} left="暗" right="亮" onInput={live('bright')} onCommit={() => { done(); hear(); }} />
      <Slider label="起音" value={tone.attack} min={-1} max={1} step={0.05} left="快" right="慢" onInput={live('attack')} onCommit={() => { done(); hear(); }} />
      <Slider label="尾音" value={tone.release} min={-1} max={1} step={0.05} left="短" right="長" onInput={live('release')} onCommit={() => { done(); hear(); }} />
      <div class="row-2">
        <button type="button" class="pill" onClick={hear}><Icon name="play" size={14} /> 試聽</button>
        {changed && <button type="button" class="pill" data-tone-reset onClick={() => s.resetTone(track.id)}><Icon name="undo" size={14} /> 回到原本</button>}
      </div>
    </section>
  );
}

export function TracksPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  return (
    <Panel open={open} onClose={onClose} title="聲部" class="panel-tracks">
      <div class="track-list">
        {s.project.tracks.map((t, i) => {
          const ext = trackExt(t);
          const active = t.id === s.activeTrackId;
          const count = s.project.notes.filter((n) => n.trackId === t.id).length;
          return (
            <div class={`track-row${active ? ' is-active' : ''}`}>
              <button type="button" class="track-pick" aria-pressed={active} onClick={() => s.setActiveTrack(t.id)} aria-label={`在「${t.name}」上畫`}>
                <span class="swatch" style={{ background: pigment(ext.color ?? i) }} />
              </button>
              <div class="track-main">
                <TextField value={t.name} label="聲部名稱" maxLength={60} onCommit={(v) => s.renameTrack(t.id, v)} class="track-name" />
                <span class="track-meta">{s.timbreName(t.patchId)}{!s.isRich(t.patchId) ? '（近似）' : ''} · {count} 個音</span>
                <Slider label="音量" value={t.gain} min={0} max={1} step={0.01} onInput={(v) => s.setTrackGain(t.id, v, false)} onCommit={(v) => s.setTrackGain(t.id, v, true)} showLabel={false} />
              </div>
              <div class="track-actions">
                <IconButton icon={ext.mute ? 'mute' : 'volume'} label={ext.mute ? '取消靜音' : '靜音'} size="sm" pressed={!!ext.mute} active={!!ext.mute} onClick={() => s.toggleMute(t.id)} />
                <IconButton icon="solo" label={ext.solo ? '取消獨奏' : '獨奏'} size="sm" pressed={!!ext.solo} active={!!ext.solo} onClick={() => s.toggleSolo(t.id)} />
                <IconButton icon="trash" label="移除聲部" size="sm" disabled={s.project.tracks.length <= 1} onClick={() => s.removeVoice(t.id)} />
              </div>
            </div>
          );
        })}
      </div>
      <button type="button" class="wide-btn" onClick={() => s.addVoice('glass')} disabled={s.project.tracks.length >= 8}>
        <Icon name="plus" size={18} /><span>新增聲部</span>
      </button>
      <p class="panel-note">在色塊上點一下，就是要在那個聲部上畫。靜音與獨奏會記在作品裡。</p>
    </Panel>
  );
}

export function BrushPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const b = brushById(s.brush);
  const params = s.brushParams[b.id];
  return (
    <Panel open={open} onClose={onClose} title={b.advanced ? '進階筆' : b.name} class="panel-brush" anchor="rail">
      {b.advanced && (
        <Segmented label="進階筆" class="seg-art" value={b.id} onChange={(v) => s.setBrush(v)} options={ADVANCED_BRUSHES.map((x) => ({ value: x.id, label: x.name, art: <Icon name={x.id} size={22} /> }))} />
      )}
      <p class="panel-note">{b.hint}</p>
      {b.advanced && <p class="panel-note">畫完會先預覽：可以先聽原本的比一比{b.random ? '、換一個' : ''}，按「套用」才會寫進作品。</p>}
      {b.params.map((spec) => (
        <Slider
          label={spec.label}
          value={params[spec.key] ?? spec.def}
          min={spec.min}
          max={spec.max}
          step={spec.step ?? 0.01}
          valueText={spec.choices ? spec.choices[Math.round((params[spec.key] ?? spec.def) - spec.min)] : undefined}
          onInput={(v) => s.setBrushParam(spec.key, v)}
        />
      ))}
      <Switch checked={s.layer} label="疊加" hint="新的一筆疊在舊的音上，而不是取代同一段時間的音。" onChange={(v) => s.setLayer(v)} />
    </Panel>
  );
}

export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const a = s.project.assistance;
  const bars = s.project.lengthTicks / TICKS_PER_BAR;
  const span = s.view.pitchHigh - s.view.pitchLow;
  const st = s.settings;
  const set = (patch: Partial<db.Settings>) => { s.updateSettings(patch); s.emit(); };
  return (
    <Panel open={open} onClose={onClose} title="更多設定" class="panel-settings">
      <section>
        <h3>片段</h3>
        <Segmented label="片段長度" class="seg-art seg-stack" value={Number.isInteger(bars) ? bars : 0} options={s.clipBarOptions.map((b) => ({ value: b, label: `${b} 小節`, art: <BarsGlyph bars={b} max={16} /> }))} onChange={(v) => s.setClipBars(v)} />
        <div class="row-2">
          <span class="row-label">音域</span>
          <IconButton icon="down" label="音域往下" size="sm" onClick={() => s.shiftRegister(-5)} />
          <IconButton icon="up" label="音域往上" size="sm" onClick={() => s.shiftRegister(5)} />
          <Segmented label="可見音域" class="seg-art" value={span <= 22 ? 20 : span <= 30 ? 28 : 40} options={[{ value: 20, label: '窄', art: <RangeGlyph span={20} /> }, { value: 28, label: '中', art: <RangeGlyph span={28} /> }, { value: 40, label: '寬', art: <RangeGlyph span={40} /> }]} onChange={(v) => s.setRange(v)} />
        </div>
        <div class="row-2">
          <span class="row-label">放大</span>
          <Segmented label="橫向放大" class="seg-art" value={s.view.zoom} options={[{ value: 1, label: '全部', art: <ZoomGlyph zoom={1} /> }, { value: 2, label: '×2', art: <ZoomGlyph zoom={2} /> }, { value: 4, label: '×4', art: <ZoomGlyph zoom={4} /> }]} onChange={(v) => s.setZoom(v)} />
        </div>
      </section>
      <section>
        <h3>吸附</h3>
        <Segmented label="音高吸附" class="seg-art seg-stack" value={a.pitchSnap} options={[{ value: 'scale', label: '色票的音', art: <PitchSnapGlyph snap="scale" /> }, { value: 'chromatic', label: '半音', art: <PitchSnapGlyph snap="chromatic" /> }, { value: 'off', label: '不吸附', art: <PitchSnapGlyph snap="off" /> }]} onChange={(v) => s.setAssist({ pitchSnap: v })} />
        <Segmented label="時間格" class="seg-art seg-stack" value={a.timeSnapTicks} options={([[480, '粗'], [240, '中'], [120, '細'], [60, '極細'], [0, '不吸附']] as const).map(([v, l]) => ({ value: v as number, label: l, art: <TimeGridGlyph ticks={v} /> }))} onChange={(v) => s.setAssist({ timeSnapTicks: v })} />
      </section>
      <section>
        <h3>聆聽</h3>
        <Slider label="總音量" value={st.master ?? 0.7} min={0} max={1} step={0.01} onInput={(v) => { engine.setMaster(v); set({ master: v }); }} />
        <Switch checked={st.livePreview !== false} label="畫的時候即時發聲" onChange={(v) => set({ livePreview: v })} />
        <Switch checked={!!st.auditionAfterDraw} label="畫完自動試聽那一段" onChange={(v) => set({ auditionAfterDraw: v })} />
      </section>
      <section>
        <h3>顯示</h3>
        <Switch checked={st.showStrokes !== false} label="顯示原始筆跡" onChange={(v) => set({ showStrokes: v })} />
        <Switch checked={!!st.showBpm} label="顯示 BPM" onChange={(v) => set({ showBpm: v })} />
        <Switch checked={!!st.proScale} label="專業刻度" hint="小節編號與音名。" onChange={(v) => set({ proScale: v })} />
      </section>
    </Panel>
  );
}

function ago(ts: number) {
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return '剛剛';
  if (d < 3600) return `${Math.floor(d / 60)} 分鐘前`;
  if (d < 86400) return `${Math.floor(d / 3600)} 小時前`;
  return new Date(ts).toLocaleDateString('zh-TW');
}

export function WorksPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const [list, setList] = useState<Array<{ key: string; title: string; updatedAt: number; noteCount: number }>>([]);
  const [err, setErr] = useState('');
  const refresh = () => db.listProjects().then((l) => { setList(l); setErr(''); }).catch((e) => setErr((e as Error).message));
  useEffect(() => { if (open) { s.saveNow().then(refresh); } }, [open, s.v]);
  return (
    <Panel open={open} onClose={onClose} title="作品" class="panel-works" anchor="top">
      <div class="works-actions">
        <button type="button" class="wide-btn" onClick={async () => { await s.newWork(); onClose(); }}><Icon name="plus" size={18} /><span>新作品</span></button>
        <button type="button" class="wide-btn" onClick={async () => { await s.duplicateWork(); refresh(); }}><Icon name="copy" size={18} /><span>複製這份</span></button>
      </div>
      <button type="button" class="btn btn-ink wide" onClick={async () => { const { startWizard } = await import('./wizard'); await startWizard(s); onClose(); }}><Icon name="sparkle" size={18} /><span>用精靈一步步做一首</span></button>
      {err && <p class="panel-note warn">本機儲存無法使用：{err}。請用「匯出」保存 .wild.json。</p>}
      <ul class="works-list">
        {list.map((w) => (
          <li class={w.key === s.localKey ? 'is-current' : ''}>
            <button type="button" class="work-open" onClick={async () => { await s.openWork(w.key); onClose(); }}>
              <span class="work-title">{w.title}</span>
              <span class="work-meta">{w.noteCount} 個音 · {ago(w.updatedAt)}</span>
            </button>
            <IconButton icon="trash" label={`刪除「${w.title}」`} size="sm" onClick={async () => { if (await s.deleteWork(w.key, w.title)) refresh(); }} />
          </li>
        ))}
      </ul>
      <h3>示例</h3>
      <div class="demo-row">
        {DEMOS.map((d) => (
          <button type="button" class="pill" onClick={async () => { await s.loadAsNew(d.make(), `已開啟示例「${d.name}」，修改不會影響原本的示例。`); onClose(); }}>{d.name}</button>
        ))}
      </div>
    </Panel>
  );
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState('');
  const [onlyAudible, setOnlyAudible] = useState(true);
  const [withGroove, setWithGroove] = useState(false);
  const [withPartner, setWithPartner] = useState(false);
  const [bendOn, setBendOn] = useState(true);
  const [scope, setScope] = useState<'all' | 'melody'>('all');
  const p = s.project;
  const backingIds = new Set(backingOf(p)?.trackIds ?? []);
  const hasBacking = backingIds.size > 0;
  const hasMute = p.tracks.some((t) => trackExt(t).mute || trackExt(t).solo);
  const audibleAll = p.tracks.filter((t) => { const anySolo = p.tracks.some((x) => trackExt(x).solo); return anySolo ? trackExt(t).solo : !trackExt(t).mute; }).map((t) => t.id);
  const inScope = (ids: string[]) => (scope === 'melody' ? ids.filter((id) => !backingIds.has(id)) : ids);
  const audible = inScope(audibleAll);
  const scoped = hasBacking && scope === 'melody';
  const midiIds = hasMute && onlyAudible ? audible : scoped ? inScope(p.tracks.map((t) => t.id)) : undefined;
  const midiUse = new Set(midiIds ?? p.tracks.map((t) => t.id));
  const hasBends = p.notes.some((n) => midiUse.has(n.trackId) && (Math.abs(n.pitch - Math.round(n.pitch)) > 1e-6 || !!n.pitchCurve?.some((c) => Math.abs(c.semitones) > 1e-6)));
  const losses = midiLosses(p, midiIds, { pitchBend: hasBends && bendOn });
  useEffect(() => { if (open) { setResult(''); setBusy(null); } }, [open]);
  const sec = ticksToSec(p.lengthTicks, p.tempoBpm);
  const wav = async () => {
    setBusy('wav'); setProgress(0); setResult('');
    try {
      const ids = hasMute && !onlyAudible ? inScope(p.tracks.map((t) => t.id)) : scoped ? audible : undefined;
      const r = await s.exportWavFile(ids ? new Set(ids) : undefined, setProgress, withGroove, withPartner && s.partnerCfg.on);
      download(r.name, r.blob);
      setResult(`已匯出 ${r.name}（${r.seconds.toFixed(1)} 秒，峰值 ${r.peak.toFixed(2)}${r.scaled < 1 ? '，已自動降低音量避免破音' : ''}）`);
    } catch (e) {
      setResult(`WAV 匯出失敗：${(e as Error).message}`);
    }
    setBusy(null);
  };
  return (
    <Dialog open={open} title="帶走這段旋律" onClose={onClose} wide actions={<button type="button" class="btn" onClick={onClose}>完成</button>}>
      {hasBacking && (
        <Segmented label="要帶走什麼" value={scope} options={[{ value: 'all', label: '旋律＋伴奏' }, { value: 'melody', label: '只有旋律' }]} onChange={setScope} />
      )}
      {hasMute && (
        <Segmented label="匯出哪些聲部" value={onlyAudible ? 'aud' : 'all'} options={[{ value: 'aud', label: '只有聽得到的聲部' }, { value: 'all', label: '全部聲部' }]} onChange={(v) => setOnlyAudible(v === 'aud')} />
      )}
      <div class="export-grid">
        <div class="export-card">
          <ExportGlyph kind="wav" />
          <h3>WAV 聲音檔</h3>
          <p>直接能聽、能分享。44.1 kHz、16-bit、立體聲，約 {sec.toFixed(1)} 秒加上自然的尾音。不含節拍器。</p>
          <Switch checked={withGroove} label="包含目前鼓點" hint={`預設只有你的音樂。打開會把「${grooveById(s.grooveCfg.preset)?.name}」照目前的音量、鬆緊一起混進去。`} onChange={setWithGroove} />
          {s.partnerCfg.on && <Switch checked={withPartner} label="包含伴奏夥伴" hint="預設不含。打開會把現在的伴奏夥伴照目前的音量一起混進去。" onChange={setWithPartner} />}
          <button type="button" class="btn btn-ink" disabled={!!busy} onClick={wav}><Icon name="download" size={18} /><span>{busy === 'wav' ? `渲染中 ${Math.round(progress * 100)}%` : '下載 WAV'}</span></button>
        </div>
        <div class="export-card">
          <ExportGlyph kind="midi" />
          <h3>MIDI</h3>
          <p>給其他作曲軟體繼續編曲。</p>
          {hasBends && <Switch checked={bendOn} label="保留滑音" hint="把滑音和兩個半音之間的音寫成彎音（Pitch Bend）。關掉就只留每個音起頭的半音。" onChange={setBendOn} />}
          <ul class="loss">{losses.map((l) => <li>{l}</li>)}</ul>
          <button type="button" class="btn" disabled={!!busy} onClick={() => { const f = s.exportMidiFile(midiIds, hasBends && bendOn); download(f.name, f.blob); setResult(`已匯出 ${f.name}`); }}><Icon name="download" size={18} /><span>下載 MIDI</span></button>
        </div>
        <div class="export-card">
          <ExportGlyph kind="wild" />
          <h3>.wild.json</h3>
          <p>完整保存筆觸、音符、滑音與音色，之後可以在野生作曲家的工具裡繼續編輯。也是最好的備份。</p>
          <button type="button" class="btn" disabled={!!busy} onClick={() => { const f = s.exportWildFile(scoped ? 'melody' : 'all'); download(f.name, f.blob); setResult(`已匯出 ${f.name}${scoped ? '（只有旋律，不含伴奏）' : ''}`); }}><Icon name="download" size={18} /><span>下載 .wild.json</span></button>
        </div>
      </div>
      <button type="button" class="btn export-handoff" disabled={!!busy || !p.notes.length} onClick={() => void sendTo02(s)} data-send02>
        <Icon name="chords" size={18} /><span>帶去 02 配和聲</span><small>在和聲調色盤替這段旋律找和聲；這裡的作品不會變</small>
      </button>
      <button type="button" class="btn export-handoff" disabled={!!busy || !p.notes.length} onClick={() => void sendTo05(s)} data-send05>
        <Icon name="vine" size={18} /><span>帶去 05 育種旋律</span><small>在旋律花園把這段旋律當種子，演化、生長、親手改；這裡的作品不會變</small>
      </button>
      {result && <p class="export-result" role="status">{result}</p>}
    </Dialog>
  );
}

export function ImportDialog({ result, onClose }: { result: ImportResult | null; onClose: () => void }) {
  const s = useStudio();
  const p = result?.project as Project | undefined;
  if (!result) return null;
  if (!result.ok || !p) {
    return (
      <Dialog open title="無法開啟這個檔案" onClose={onClose} actions={<button type="button" class="btn btn-ink" onClick={onClose}>知道了</button>}>
        <ul class="errors">{result.errors.map((e) => <li>{e}</li>)}</ul>
        <p class="panel-note">目前的作品沒有任何改變。</p>
      </Dialog>
    );
  }
  const bars = p.lengthTicks / TICKS_PER_BAR;
  return (
    <Dialog open title={`開啟「${p.title}」`} onClose={onClose} actions={
      <>
        <button type="button" class="btn" onClick={onClose}>取消</button>
        <button type="button" class="btn" onClick={() => { s.replaceCurrent(p); onClose(); }}>取代目前作品</button>
        {harmonyOf(p) && !backingOf(p) && <button type="button" class="btn" title="和聲聲部鎖住當伴奏，其他聲部照原樣當旋律" onClick={() => { void s.importBacking(p, suggestRoles(p), 'new'); onClose(); }}>當伴奏，在上面畫</button>}
        <button type="button" class="btn btn-ink" onClick={() => { s.loadAsNew(p, `已開啟「${p.title}」`); onClose(); }}>開成新作品</button>
      </>
    }>
      <dl class="facts">
        <div><dt>長度</dt><dd>{Number.isInteger(bars) ? `${bars} 小節` : `${p.lengthTicks} ticks`} · {ticksToSec(p.lengthTicks, p.tempoBpm).toFixed(1)} 秒</dd></div>
        <div><dt>音符</dt><dd>{p.notes.length} 個，{p.tracks.length} 個聲部</dd></div>
        <div><dt>筆觸</dt><dd>{(p.strokes ?? []).length} 筆</dd></div>
      </dl>
      {result.warnings.map((w) => <p class="panel-note warn">{w}</p>)}
      {harmonyOf(p) && !backingOf(p) && <p class="panel-note">這個檔案有 02 的和聲。選「當伴奏，在上面畫」：和聲會鎖住、循環播放，畫布上會出現導引色帶。也可以在「和聲」面板把它加進目前的作品。</p>}
      <p class="panel-note">「取代」可以用復原找回原本的內容。</p>
    </Dialog>
  );
}

export function ConfirmDialog() {
  const s = useStudio();
  const r = s.confirmReq;
  if (!r) return null;
  return (
    <Dialog open title={r.title} onClose={() => r.resolve(false)} actions={
      <>
        <button type="button" class="btn" onClick={() => r.resolve(false)}>取消</button>
        <button type="button" class={`btn ${r.danger ? 'btn-danger' : 'btn-ink'}`} onClick={() => r.resolve(true)}>{r.confirm}</button>
      </>
    }>
      <p>{r.body}</p>
    </Dialog>
  );
}

export { BRUSHES, Pill };
