/**
 * Curator previews: one player on the shared engine (never two sounds at once),
 * loudness-matched so a louder item doesn't win by being louder.
 *
 * Loudness: the first time an item is heard, its first two bars are rendered
 * offline (same voice code as live playback) and the RMS is cached; playback
 * then trims the master so every item lands near the same RMS. The trim is
 * bounded (±8 dB) and the user's master volume is restored afterwards.
 */
import { engine } from '../../audio/engine';
import { bufferChannels, renderProject } from '../../audio/render';
import { audioStats } from '../../storage/wav';
import type { GrooveSettings } from '../../domain/grooves';
import type { Project } from '../../domain/types';

export interface PreviewSpec {
  project: Project;
  /** Drums for this preview (null = no drums). */
  groove?: { settings: GrooveSettings; volume: number } | null;
  /** Play once instead of looping. */
  once?: boolean;
}

const TARGET_RMS = 0.075; // ≈ −22.5 dBFS before the limiter
const rmsCache = new Map<string, number>();

async function measure(key: string, s: PreviewSpec): Promise<number> {
  const hit = rmsCache.get(key);
  if (hit !== undefined) return hit;
  const len = Math.min(s.project.lengthTicks, 2 * 3840);
  const short: Project = { ...s.project, lengthTicks: len, notes: s.project.notes.filter((n) => n.startTick < len).map((n) => (n.startTick + n.durationTicks > len ? { ...n, durationTicks: len - n.startTick } : n)) };
  let rms = TARGET_RMS;
  try {
    const buf = await renderProject(short, { groove: s.groove ?? null, maxTailSec: 0.3 });
    const st = audioStats(bufferChannels(buf), buf.sampleRate);
    rms = st.rms > 1e-4 ? st.rms : TARGET_RMS;
  } catch { /* render unavailable (very old browser): no trim */ }
  rmsCache.set(key, rms);
  return rms;
}

class CuratorPlayer {
  key: string | null = null;
  private baseMaster = 0.7;
  private restoreGroove: (() => void) | null = null;
  private gen = 0;
  onChange: (() => void) | null = null;

  /** Remember the app's state to put back on close. */
  begin(baseMaster: number, restoreGroove: () => void) { this.baseMaster = baseMaster; this.restoreGroove = restoreGroove; }

  async play(key: string, spec: PreviewSpec, matchLoudness = true) {
    const my = ++this.gen;
    if (!(await engine.ensure())) return;
    engine.stop();
    engine.stopPreviews();
    const rms = matchLoudness ? await measure(key, spec) : TARGET_RMS;
    if (my !== this.gen) return; // another item was chosen meanwhile
    const trim = Math.max(0.4, Math.min(2.5, TARGET_RMS / rms));
    engine.setMaster(this.baseMaster * trim);
    const g = spec.groove;
    engine.setGroove(!!g, g ? g.settings : undefined);
    if (g) engine.setGrooveVolume(g.volume);
    const p = spec.project;
    engine.play(0, () => p, { start: 0, end: p.lengthTicks });
    this.key = key;
    this.onChange?.();
    if (spec.once) {
      const ms = (p.lengthTicks / 960) * (60 / p.tempoBpm) * 1000;
      setTimeout(() => { if (my === this.gen) this.stop(); }, ms + 200);
    }
  }
  stop() {
    this.gen++;
    engine.stop();
    engine.stopPreviews();
    engine.setMaster(this.baseMaster);
    this.key = null;
    this.onChange?.();
  }
  /** Close: silence, the app's volume and drums come back. */
  end() { this.stop(); this.restoreGroove?.(); }
  get playing() { return !!this.key && engine.playing; }
}

export const curatorPlayer = new CuratorPlayer();
export const _rmsCacheForTests = rmsCache;
