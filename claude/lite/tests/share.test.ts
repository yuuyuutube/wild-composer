import { describe, expect, it } from 'vitest';
import links from './fixtures/links.json';
import { LIB, SCENES } from '../src/music/lib';
import { STEPS } from '../src/music/types';
import { choose, newPiece, quick, type Piece } from '../src/state/piece';
import { heard, linkOf, longCode, openCode, samePiece, shortCode, siteOf } from '../src/share/link';

const some = SCENES.flatMap((s) => Array.from({ length: 40 }, (_, i) => ({ ...quick(s, (i * 2654435761 + 77) >>> 0), title: ['週五晚上的餐酒館', '', 'a.b-c_<b>&"', '雨🌧️天'][i % 4] })));
const open = async (code: string): Promise<Piece> => { const r = await openCode(`#${code}`); if (!r.ok) throw new Error(`${r.why}: ${code}`); return r.piece; };
const why = async (code: string) => { const r = await openCode(`#${code}`); return r.ok ? 'opened' : r.why; };

describe('links already sent to friends', () => {
  it('cover every material', () => {
    const used = new Set(links.flatMap((l) => { const f = l.slice(2).split('.'); return STEPS.map((s, i) => `${f[1]} ${s} ${f[4 + i]}`); }));
    for (const s of SCENES) for (const k of STEPS) for (const m of LIB[s][k]) expect(used, m.id).toContain(`${s} ${k} ${m.id.split('-').pop()}`);
  });
  it('still open as the same notes. If this fails, the engine or a material changed: keep the old one for version 1, do not refresh the fixture', async () => { for (const l of links) expect(await why(l), l).toBe('opened'); });
});
describe('a piece in an address', () => {
  it('comes back with every note, its name, and all six choices', async () => {
    for (const p of some) { const q = await open(shortCode(p)!); expect(q.music).toEqual(p.music); expect(samePiece(p, q)).toBe(true); expect([q.title, q.picks, q.bpm, q.key, q.seed, q.shift]).toEqual([p.title, p.picks, p.bpm, p.key, p.seed, p.shift]); expect(q.id).not.toBe(p.id); }
  });
  it('is short, safe to paste, and ends in a letter or number', () => { for (const p of some) { const c = shortCode({ ...p, title: '名'.repeat(40) })!; expect(c.length).toBeLessThan(260); expect(shortCode(p)).toMatch(/^p=[\w.-]+[0-9a-z]$/); } });
  it('also works after changing a card and keeping the rest', async () => { for (const p of some) { const o = LIB[p.scene].comp.find((c) => c.id !== p.picks.comp)!.id, q = choose(p, 'melody', LIB[p.scene].melody.find((m) => m.id !== p.picks.melody)!.id, 'keep'); expect((await open(shortCode(q)!)).music).toEqual(q.music); expect(o).toBeTruthy(); } });
  it('is not made for an unfinished piece', () => expect(shortCode(newPiece('fest', 3))).toBeNull());
  it('is refused when any part is missing or altered', async () => {
    for (const p of some.slice(0, 12)) {
      const c = shortCode(p)!; for (let n = 3; n < c.length; n += 5) expect(await why(c.slice(0, n)), c.slice(0, n)).toBe('broken');
      const f = c.split('.'); f[2] = (p.seed ^ 1).toString(36); expect(await why(f.join('.'))).toBe('broken');
    }
    for (const x of ['p=', 'p=1', 'n=', 'n=1.x.z', 'p=1.beach.1.c.a.b.c.d.e.f..x', 'p=1.__proto__.1.c.a.b.c.d.e.f..x']) expect(await why(x), x).toBe('broken');
    expect(await why('p=2.whatever')).toBe('newer'); expect(await why('n=2.whatever')).toBe('newer');
  });
});
describe('the notes themselves in an address', () => {
  const old = (p: Piece): Piece => { const q = structuredClone(p); q.engine = 'lite-1.9'; q.music![2].parts[0].notes[0].v = 0.123456; return q; };
  it('is used when the choices no longer give the same notes, and loses nothing', async () => {
    for (const p of some.slice(0, 60)) { const q = old(p); expect(shortCode(q)).toBeNull(); const l = await linkOf(q, 'https://x.io/lite/'); expect(l).toContain('#n='); expect(l.length).toBeLessThan(5000); const r = await open(l.split('#')[1]); expect(r.music).toEqual(q.music); expect([r.engine, r.title, r.picks]).toEqual([q.engine, q.title, q.picks]); expect(heard(r)).toBe(heard(q)); }
  });
  it('is refused when cut or altered', async () => { const c = await longCode(old(some[0])); expect(await why(c.slice(0, -40))).toBe('broken'); expect(await why(`${c.slice(0, -40)}.z`)).toBe('broken'); expect(await why(c.replace(/.{3}\.z$/, 'AAA.z'))).toBe('broken'); });
});
it('the address points to the page of its place, from any page of the site', async () => {
  for (const h of ['https://x.io/lite/', 'https://x.io/lite/?seed=3#p=1', 'https://x.io/lite/index.html', 'https://x.io/lite/fest/#p=1', 'https://x.io/lite/bistro/?a#b']) expect(siteOf(h)).toBe('https://x.io/lite/');
  expect(await linkOf(some[0], 'https://x.io/lite/isekai/')).toMatch(/^https:\/\/x\.io\/lite\/bistro\/#p=1\.bistro\./);
});
