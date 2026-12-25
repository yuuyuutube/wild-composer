/**
 * Levels the library again after a sound (or the voice / effect engine) changed. Not part of the app; run it in real Chrome:
 *   node ../kit/scripts/web.mjs src/library/measure.ts 'window.level()' --out=src/library   → writes trims.ts
 *   node ../kit/scripts/web.mjs src/library/measure.ts 'window.check()' --table             → loudness and peaks with the trims in use
 */
import { matchTrim, measure, refPlan } from '@kit/loud';
import { plan, render } from '@kit/play';
import { SPECIMENS } from './index';

const round = (x: number) => Math.round(x * 10) / 10;
async function level() {
  const rows: string[] = [];
  for (const { id, inst } of SPECIMENS) rows.push(`  '${id}': ${(await matchTrim(inst)).trim},`);
  const text = `/** dB, measured in Chrome with kit/src/loud.ts matchTrim (REF_LUFS −22, reference phrase in the sweet range, effects on). Written by measure.ts: run it again after changing a sound. */\nexport const TRIMS: Record<string, number> = {\n${rows.join('\n')}\n};\n`;
  return { files: { 'trims.ts': btoa(String.fromCharCode(...new TextEncoder().encode(text))) } };
}
/** The hardest touch: as many notes at once as the instrument allows, up to a four-note chord. */
async function check() {
  const rows = [];
  for (const { id, inst } of SPECIMENS) {
    const [lo, hi] = inst.play.sweet, mid = Math.round((lo + hi) / 2), n = inst.play.voices === 'mono' ? 1 : Math.min(4, inst.play.polyphony), ps = [0, 4, 7, -5].slice(0, n);
    const hit = async (qs: number[]) => (await measure(await render(plan({ bpm: 60, len: 2400, lanes: [{ id: 'x', name: '', role: 'melody', inst, gain: 0.8, pan: 0, notes: qs.map((q, k) => ({ id: `${k}`, t: 48, d: 1440, p: Math.max(inst.play.range[0], Math.min(inst.play.range[1], q)), v: 1 })) }] }), { seconds: 2.5 }))).peakDb;
    const ref = await measure(await render(refPlan(inst)));
    rows.push({ id, trim: inst.trim, lufs: round(ref.lufs), one: round(Math.max(await hit([mid]), await hit([lo]), await hit([hi]))), chord: round(await hit(ps.map((x) => mid + x))) });
  }
  return rows;
}
Object.assign(globalThis, { level, check });
