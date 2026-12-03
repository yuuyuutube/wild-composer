import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handoffFromHash, putHandoff, siblingUrl, takeHandoff, toolUrl } from '../src/storage/handoff';
import { returnInfoOf, withReturnInfo } from '../src/storage/collageReturn';
import { parseWild, exportWild } from '../src/storage/wmf';
import { newProject } from '../src/domain/project';

describe('handoff between 01 and 02', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  });
  it('finds the sibling app on the deployed layout only', () => {
    expect(siblingUrl('02', 'https://yuuyuutube.github.io/wild-composer/claude/')).toBe('https://yuuyuutube.github.io/wild-composer/claude/02-chord-palette/');
    expect(siblingUrl('02', 'https://yuuyuutube.github.io/wild-composer/claude/index.html#guide')).toBe('https://yuuyuutube.github.io/wild-composer/claude/02-chord-palette/');
    expect(siblingUrl('01', 'https://yuuyuutube.github.io/wild-composer/claude/02-chord-palette/#x')).toBe('https://yuuyuutube.github.io/wild-composer/claude/');
    // dev servers / previews at the root: no sibling → the caller downloads the file instead
    expect(siblingUrl('02', 'http://localhost:5180/')).toBeNull();
    expect(siblingUrl('01', 'http://localhost:5190/')).toBeNull();
  });
  it('finds 04 and the way back from it (deployed layout only)', () => {
    const base = 'https://yuuyuutube.github.io/wild-composer/claude/';
    expect(toolUrl('04', base)).toBe(`${base}04-music-collage/`);
    expect(toolUrl('04', `${base}02-chord-palette/#x`)).toBe(`${base}04-music-collage/`);
    expect(toolUrl('01', `${base}04-music-collage/index.html`)).toBe(base);
    expect(toolUrl('02', `${base}04-music-collage/`)).toBe(`${base}02-chord-palette/`);
    expect(toolUrl('04', `${base}04-music-collage/`)).toBeNull();
    expect(toolUrl('04', 'http://localhost:5180/')).toBeNull();
    expect(toolUrl('01', 'http://localhost:5200/')).toBeNull();
  });
  it('keeps the 04 return note through a WMF round trip', () => {
    const r = { ok: true, project: newProject('t') };
    const info = { v: 1 as const, songKey: 'k', songTitle: 's', sectionId: 'sec', sectionTitle: 'A', start: 3840, length: 3840, tempoBpm: 100, sentLaneIds: ['l1'], target: '01' as const, revision: 1, sentAt: 2 };
    const back = parseWild(exportWild(withReturnInfo(r.project!, info)));
    expect(returnInfoOf(back.project!)).toEqual(info);
    expect(returnInfoOf(withReturnInfo(back.project!, null))).toBeNull();
  });
  it('reads a hand-over once, only with the right id, and not after it expired', () => {
    const h = putHandoff({ from: '02', title: 't', wmf: '{}', intent: 'free' });
    expect(takeHandoff('nope')).toBeNull();
    expect(takeHandoff(h.id)?.wmf).toBe('{}');
    expect(takeHandoff(h.id)).toBeNull();
    const old = putHandoff({ from: '01', title: 't', wmf: '{}', intent: 'free' });
    localStorage.setItem('wild-composer-claude:handoff', JSON.stringify({ ...old, at: Date.now() - 11 * 60 * 1000 }));
    expect(takeHandoff(old.id)).toBeNull();
  });
  it('parses the hash', () => {
    expect(handoffFromHash('#handoff=abc123')).toEqual({ id: 'abc123', intent: 'free' });
    expect(handoffFromHash('#handoff=abc123&guide')).toEqual({ id: 'abc123', intent: 'guide' });
    expect(handoffFromHash('#guide')).toBeNull();
  });
});
