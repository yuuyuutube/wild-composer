/** Card pictures. Every mark is a real note, hit or section of what the card plays. */
import { useMemo } from 'preact/hooks';
import type { Preview } from '../state/piece';
import { BAR } from '../music/theory';
import type { FormDef, H, N, SectionMusic, Step } from '../music/types';

const W = 240, HH = 72;
const r1 = (x: number) => Math.round(x * 10) / 10;
interface Flat { lane: string; notes: N[] }
function flat(music: SectionMusic[]): { parts: Flat[]; drums: H[]; len: number; cuts: number[] } {
  const by = new Map<string, N[]>(), drums: H[] = [], cuts: number[] = []; let at = 0;
  for (const s of music) {
    for (const p of s.parts) { const l = by.get(p.lane) ?? []; for (const n of p.notes) l.push({ ...n, t: n.t + at }); by.set(p.lane, l); }
    for (const h of s.drums) drums.push({ ...h, t: h.t + at });
    at += Math.max(1, Math.round(s.chords.reduce((m, c) => Math.max(m, c.start + c.dur), 0) / BAR)) * BAR; cuts.push(at);
  }
  return { parts: [...by].map(([lane, notes]) => ({ lane, notes })), drums, len: at, cuts };
}
const ROW: Record<string, number> = { crash: 0, ride: 0, triangle: 0, hatO: 1, hatC: 1, hatSoft: 1, chipHat: 1, shaker: 1, tambourine: 1, brush: 2, clap: 2, snap: 2, snare: 2, snareSoft: 2, rim: 2, chipSnare: 2, clave: 2, cowbell: 1, woodHigh: 1, woodLow: 2, bongo: 3, conga: 3, tomHigh: 3, tomMid: 3, tomLow: 4, kick: 4, kickSoft: 4, chipKick: 4, taiko: 4 };

/** Notes as strokes of a flat brush: pressed at the start, lifted at the end. */
const strokes = (ns: N[], x: (t: number) => number, y: (p: number) => number, th: number) => ns.map((n) => { const a = x(n.t), b = Math.max(a + th * 0.9, x(n.t + n.d) - 1), c = y(n.p), h = th * (0.7 + n.v * 0.5); return `M${r1(a)} ${r1(c - h * 0.3)}q${r1(h * 0.2)} ${r1(-h * 0.35)} ${r1(h * 0.55)} ${r1(-h * 0.2)}L${r1(b)} ${r1(c - h * 0.12)}L${r1(b - h * 0.1)} ${r1(c + h * 0.2)}L${r1(a + h * 0.3)} ${r1(c + h * 0.5)}Q${r1(a - h * 0.2)} ${r1(c + h * 0.3)} ${r1(a)} ${r1(c - h * 0.3)}Z`; }).join('');

export function Notes({ step, pv }: { step: Step; pv: Preview }) {
  const d = useMemo(() => {
    const f = flat(pv.music), x = (t: number) => 4 + (t / f.len) * (W - 8);
    const pick = (...l: string[]) => f.parts.filter((p) => l.includes(p.lane)).flatMap((p) => p.notes);
    const lead = pick('lead'), second = pick('second'), chords = pick('chords', 'chords2', 'chords3'), bass = pick('bass');
    const scale = (ns: N[], top: number, bot: number) => { const ps = ns.map((n) => n.p), lo = Math.min(...ps), hi = Math.max(...ps), w = Math.max(9, hi - lo), m = (hi + lo) / 2; return (p: number) => (top + bot) / 2 - ((p - m) / w) * (bot - top); };
    if (step === 'rhythm') return { ink: f.drums.map((h) => { const row = ROW[h.s] ?? 2, big = 2 + h.v * (row === 4 ? 6 : row === 2 ? 5 : 3.2), a = x(h.t), y = 9 + row * 13.5; return row < 2 ? `M${r1(a)} ${r1(y - big)}L${r1(a + 1.6)} ${r1(y - big * 0.9)}L${r1(a + 1.1)} ${r1(y + big)}L${r1(a - 0.4)} ${r1(y + big * 0.8)}Z` : `M${r1(a - big * 0.5)} ${r1(y)}Q${r1(a - big * 0.4)} ${r1(y - big * 0.75)} ${r1(a + big * 0.25)} ${r1(y - big * 0.6)}Q${r1(a + big * 0.85)} ${r1(y - big * 0.2)} ${r1(a + big * 0.55)} ${r1(y + big * 0.45)}Q${r1(a - big * 0.1)} ${r1(y + big * 0.8)} ${r1(a - big * 0.5)} ${r1(y)}Z`; }).join(''), soft: '', accent: '', cuts: [] };
    const tune = [...lead, ...second];
    if (step === 'comp') return { ink: bass.length ? strokes(bass, x, scale(bass, 52, 66), 4.4) : '', soft: '', accent: chords.length ? strokes(chords, x, scale(chords, 8, 40), 3.6) : '', cuts: [f.len / 2].map(x) };
    const y = scale(tune.length ? tune : chords, 10, step === 'ending' ? 40 : 58), split = f.cuts[0];
    const back = step === 'ending' ? strokes(chords, x, scale(chords.length ? chords : tune, 46, 58), 2.6) + strokes(bass, x, scale(bass.length ? bass : tune, 63, 68), 3) : '';
    if (step === 'second' || step === 'ending') return { ink: strokes(tune.filter((n) => n.t < split), x, y, 4.6), soft: back, accent: strokes(tune.filter((n) => n.t >= split), x, y, 5.6), cuts: [x(split)] };
    return { ink: '', soft: '', accent: strokes(tune, x, y, 6), cuts: [] };
  }, [pv, step]);
  return (
    <svg class="art" viewBox={`0 0 ${W} ${HH}`} preserveAspectRatio="none" aria-hidden="true">
      {d.cuts.map((c) => <path d={`M${r1(c)} 3l.8 ${HH - 6}`} class="a-cut" />)}
      {d.soft && <path d={d.soft} class="a-soft" />}{d.ink && <path d={d.ink} class="a-ink" />}{d.accent && <path d={d.accent} class="a-hot" />}
    </svg>
  );
}

/** An arrangement as eight stacks: who plays, how much, and which tune. */
export function Plan({ form, at }: { form: FormDef; at?: number | null }) {
  const cw = W / 8, lev = { '-': 0, one: 0.25, hold: 0.35, soft: 0.6, full: 1, root: 0.4, two: 0.65, top: 0.35, kick: 0.4, light: 0.6 } as Record<string, number>;
  const bar = (i: number, y: number, h: number, k: number, cls: string) => { if (!k) return null; const x = i * cw + 2.5, w = cw - 5, hh = h * (0.35 + 0.65 * k), t = y + (h - hh) / 2, j = ((i * 7) % 3) * 0.5; return <path class={cls} d={`M${r1(x)} ${r1(t + j)}L${r1(x + w)} ${r1(t - j * 0.6)}L${r1(x + w - 0.6)} ${r1(t + hh)}L${r1(x + 0.8)} ${r1(t + hh - j)}Z`} />; };
  return (
    <svg class="art" viewBox={`0 0 ${W} ${HH}`} preserveAspectRatio="none" aria-hidden="true">
      {form.secs.map((s, i) => {
        const x = i * cw + 3, w = cw - 6, b = s.lead[0] === 'B' || (s.lead === 'C' && s.on === 'B'), y = s.oct === -1 ? 24 : 15;
        const tune = s.lead === '-' ? null : b ? `M${x} ${y - 6}q${w * 0.3} ${2} ${w * 0.45} ${8}t${w * 0.5} ${3}` : `M${x} ${y + 5}q${w * 0.25} ${-12} ${w * 0.5} ${-7}t${w * 0.48} ${-2}`;
        return <g class={at === i ? 'now' : ''}>{tune && <path d={tune} class={`a-line${s.by === 'second' ? ' alt' : ''}${s.lead === 'C' || s.lead === 'head' ? ' thin' : ''}`} />}{s.other && tune && <path d={`M${x + 2} ${y + 13}h${w - 4}`} class="a-line thin alt" />}{bar(i, 33, 13, lev[s.chords], 'a-soft')}{bar(i, 48, 9, lev[s.bass], 'a-ink')}{bar(i, 60, 9, lev[s.drums], 'a-ink dim')}</g>;
      })}
      <path class="a-ink dim" d={`M${7 * cw + 3} 61l${cw - 7} 3.4l${-(cw - 7)} 3.4z`} /><path class="a-soft" d={`M${7 * cw + 3} 33l${cw - 6} 6.5l${-(cw - 6)} 6.5z`} />
    </svg>
  );
}

/** Six small signs for the six steps. */
export function StepMark({ step }: { step: Step }) {
  const p: Record<Step, preact.JSX.Element> = {
    comp: <g><path d="M4 17.5h6.5M13.5 17.5H20" stroke-width="3" /><path d="M4.5 11.5h5M4.5 7.5h5M14 9.8h5M14 5.8h5" /></g>,
    rhythm: <g><path d="M5 17.5v-1M12 17.5v-1M19 17.5v-1" stroke-width="4.4" /><path d="M5 10V6M8.5 10V8M12 10V6M15.5 10V8M19 10V6" /></g>,
    melody: <path d="M3.5 15.5C6 15 6.500 8 9.500 7.800S13 13.500 15.500 12.800 18.500 6 20.500 5.500" stroke-width="2.4" />,
    second: <g><path d="M3.500 10.500C5 10 6 6 8 6s2 3.500 4 3.300" opacity=".45" /><path d="M11 11.500c2-.5 2.500 6 5 5.800s2.500-6 4.500-6.800" stroke-width="2.400" /></g>,
    form: <g stroke-width="3"><path d="M5 18v-4M9.700 18V9M14.300 18v-6.500M19 18V6" /></g>,
    ending: <g><path d="M4 8.500c3-1.500 5 .5 7 3s3.500 4.500 6 4.500" stroke-width="2.400" /><path d="M20 6.500v11.500" stroke-width="3" /></g>,
  };
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{p[step]}</svg>;
}
