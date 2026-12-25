/** Measured level of a new sound before anybody hears it: rendered, not calculated. Nothing here runs while a hand is dragging. */
import type { Instrument } from '@kit/instrument';
import { measure, refPlan, REF_LUFS } from '@kit/loud';
import { plan, render } from '@kit/play';
import { levelGuess } from '../model/acoustics';

/** dBFS the hardest chord may reach. */
export const CEIL = -0.5;
interface Known { peak: number; lufs?: number }
const known = new WeakMap<Instrument, Known>(), asked = new WeakMap<Instrument, Promise<Instrument>>(), fitted = new WeakMap<Instrument, Promise<Instrument>>();
/** Four notes at full force in the middle of its range: the loudest thing a hand can do. */
export async function hardest(i: Instrument): Promise<number> {
  const [lo, hi] = i.play.sweet, mid = Math.round((lo + hi) / 2), b = await render(plan({ bpm: 120, len: 3840, lanes: [{ id: 'x', name: '', role: 'melody', inst: i, gain: 0.8, pan: 0, notes: [0, 4, 7, 11].map((k) => ({ id: `h${k}`, t: 0, d: 2880, p: Math.max(i.play.range[0], Math.min(i.play.range[1], mid + k)), v: 1 })) }] }), { rate: 44100, seconds: 1.4, tail: false });
  let pk = 0; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) pk = Math.max(pk, Math.abs(v)); return 20 * Math.log10(Math.max(1e-6, pk));
}
export const measured = (i: Instrument) => known.has(i);
export const levelOf = (i: Instrument) => known.get(i)?.lufs ?? levelGuess(i);
/** dB it may still be raised for a fair comparison. */
export const headroom = (i: Instrument) => { const k = known.get(i); return k ? Math.max(0, CEIL - k.peak) : Infinity; };
/** The same sound under another name keeps what was measured. */
export const sameAs = (from: Instrument, to: Instrument) => { const k = known.get(from); if (k) known.set(to, k); return to; };
/** Lowered until its hardest chord stays under the ceiling. Quick (one short render), so it can come before the first listen. The same object comes back when nothing had to change. */
export function safe(i: Instrument): Promise<Instrument> {
  if (known.has(i)) return Promise.resolve(i); const had = asked.get(i); if (had) return had;
  const go = async () => {
    let x = i, peak = -99;
    // the limiter at the end hides part of the excess, so look again after every step down
    try { for (let k = 0; k < 5; k++) { peak = await hardest(x); if (peak <= CEIL) break; x = { ...x, trim: Math.round((x.trim - Math.ceil((peak - CEIL + 0.4) * 10) / 10) * 10) / 10 }; } } catch { /* it cannot be measured here: it stays as calculated */ }
    known.set(x, { peak }); return x;
  };
  const p = go(); asked.set(i, p); return p;
}
export const matched = (i: Instrument) => known.get(i)?.lufs !== undefined;
/** For sounds made from nothing: also at the level of the library, measured like the kit's matchTrim but at its real level, because a loud sound at trim 0 is already held by the limiter. */
export function match(i: Instrument): Promise<Instrument> {
  if (matched(i)) return Promise.resolve(i); const had = fitted.get(i); if (had) return had;
  const go = async () => {
    let x = i, lufs = REF_LUFS;
    try { for (let k = 0; k < 3; k++) { lufs = (await measure(await render(refPlan(x), { rate: 44100 }))).lufs; const off = REF_LUFS - lufs; if (Math.abs(off) < 0.3) break; x = { ...x, trim: Math.round(Math.max(-30, Math.min(18, x.trim + off)) * 10) / 10 }; lufs = REF_LUFS; if (Math.abs(off) < 1.5) break; } } catch { x = i; }
    const y = await safe(x); known.set(y, { peak: known.get(y)!.peak, lufs: lufs + y.trim - x.trim }); return y;
  };
  const p = go(); fitted.set(i, p); return p;
}
