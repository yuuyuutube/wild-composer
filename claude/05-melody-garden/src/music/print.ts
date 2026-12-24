/** Read a phrase as note names over the chord sounding there. For tests, reports and my own reading. */
import { coreAt, spanAt, stress, type Ground } from './harmony';
import { BAR, BEAT, nameOf, pc, type Phrase } from './model';

export function printed(p: Phrase, g: Ground): string {
  const bars: string[] = [];
  for (let b = 0; b * BAR < p.len; b++) {
    const ch = spanAt(g, b * BAR);
    const ns = p.notes.filter((n) => n.s >= b * BAR && n.s < (b + 1) * BAR);
    bars.push(`${(ch?.label ?? '—').padEnd(7)} ${ns.map((n) => {
      const core = coreAt(g, n.s);
      const out = core.length && !core.includes(pc(n.p)) ? (stress(n) > 0.6 ? '*' : '·') : '';
      return `${nameOf(n.p)}${out}@${+((n.s - b * BAR) / BEAT + 1).toFixed(2)}(${+(n.d / BEAT).toFixed(2)})`;
    }).join(' ') || '（靜）'}`);
  }
  return bars.join('\n');
}
