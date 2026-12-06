/**
 * Tap latency calibration (spec §4.2, P1). You tap along with clicks you hear; each tap is read on
 * the same audio clock the clicks were scheduled on. The offset is how late your taps arrive
 * after the click you heard (output delay + reaction + input), as the MEDIAN over the taps that
 * clearly belong to a click (within ±45 % of a beat). The first two clicks are a warm-up.
 *
 * It is NOT end-to-end hardware latency and never claims zero latency: it is your own offset with
 * this device, and it is applied (when on) only to new recordings; each take keeps the time as
 * played too.
 */
export interface Calibration { offsetMs: number; spreadMs: number; used: number; ignored: number; ok: boolean; why: string }

export function analyzeTaps(clicks: number[], taps: number[], beatSec: number, warmup = 2): Calibration {
  const usable = clicks.slice(warmup);
  const diffs: number[] = [];
  let ignored = 0;
  for (const t of taps) {
    let best = Infinity;
    for (const c of usable) if (Math.abs(t - c) < Math.abs(best)) best = t - c;
    if (Math.abs(best) <= beatSec * 0.45) diffs.push(best * 1000); else ignored++;
  }
  if (diffs.length < 4) return { offsetMs: 0, spreadMs: 0, used: diffs.length, ignored, ok: false, why: `只有 ${diffs.length} 下對得上拍子（至少要 4 下）` };
  const sorted = [...diffs].sort((a, b) => a - b);
  const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const mad = [...diffs.map((d) => Math.abs(d - med))].sort((a, b) => a - b)[Math.floor(diffs.length / 2)];
  const spread = Math.round(mad * 1.4826);
  const offsetMs = Math.round(med);
  const ok = spread <= 45 && Math.abs(offsetMs) <= 250;
  return { offsetMs, spreadMs: spread, used: diffs.length, ignored, ok, why: ok ? '' : spread > 45 ? `每一下差很多（±${spread} ms），再試一次會比較準` : '差太多了，可能沒有跟著拍子敲' };
}

export const msToTicks = (ms: number, bpm: number) => Math.round((ms / 1000) * (bpm / 60) * 960);
