import { describe, expect, it } from 'vitest';

describe('groove timing does not depend on what was played before', () => {
  it('a library groove expands the same whether or not other grooves were played first', async () => {
    const a = await import('../src/domain/grooves?first' as string);
    const g1 = a.GROOVES.find((g: { id: string }) => g.id.startsWith('l1-'))!;
    const first = JSON.stringify(a.expandGroove(g1, { variant: 0, swing: null, density: 1, dynamics: 0.5 }));
    const b = await import('../src/domain/grooves?second' as string);
    for (const g of [...b.GROOVES].reverse()) b.expandGroove(g, { variant: 0, swing: null, density: 1, dynamics: 0.5 });
    const g2 = b.GROOVES.find((g: { id: string }) => g.id === g1.id)!;
    expect(JSON.stringify(b.expandGroove(g2, { variant: 0, swing: null, density: 1, dynamics: 0.5 }))).toBe(first);
  });
});
