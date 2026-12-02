import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetPrefsCache, exportPrefs, importPrefs, prefs, setRating, setTags, toggleHidden, restoreAllHidden, addToList } from '../src/library/prefs';
import { explore } from '../src/library/explore';
import type { MaterialMeta } from '../src/library/meta';

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  _resetPrefsCache();
});

const items = Array.from({ length: 30 }, (_, i) => ({ id: `x${i}` }));
const chars = ['familiar', 'refined', 'bold', 'strange'] as const;
const meta = (id: string): MaterialMeta => ({ id, version: 1, kind: 'stamp', family: 'main', styles: ['pop'], moods: [], uses: [], character: chars[Number(id.slice(1)) % 4], added: 'base', source: 'claude-original' });

describe('library prefs', () => {
  it('marks, hides, restores, tags and lists survive a reload; export → import merges', () => {
    setRating('stamp:a', 'love'); setRating('stamp:b', 'dislike'); toggleHidden('stamp:c'); setTags('stamp:a', ['夜', '夜', ' 雨 ']); addToList('睡前', 'stamp:a');
    _resetPrefsCache();
    const p = prefs();
    expect(p.rating).toEqual({ 'stamp:a': 'love', 'stamp:b': 'dislike' });
    expect(p.hidden).toEqual(['stamp:c']);
    expect(p.tags['stamp:a']).toEqual(['夜', '雨']);
    expect(p.lists[0].keys).toEqual(['stamp:a']);
    const backup = exportPrefs();
    restoreAllHidden('stamp'); setRating('stamp:a', null);
    expect(prefs().hidden).toEqual([]);
    importPrefs(backup);
    expect(prefs().rating['stamp:a']).toBe('love');
    expect(prefs().hidden).toEqual(['stamp:c']);
    expect(() => importPrefs('{"format":"x"}')).toThrow();
  });
});

describe('explore picks', () => {
  it('three picks mixing comfortable and exploratory, deterministic for a seed', () => {
    const a = explore(items, meta, 'stamp', 5);
    expect(a).toHaveLength(3);
    expect(a.map((x) => x.item.id)).toEqual(explore(items, meta, 'stamp', 5).map((x) => x.item.id));
    for (let s = 0; s < 40; s++) {
      const r = explore(items, meta, 'stamp', s).map((x) => meta(x.item.id).character);
      expect(r.includes('familiar') || r.includes('refined')).toBe(true);
      expect(r.includes('strange') || r.includes('bold')).toBe(true);
    }
  });
  it('never offers hidden or disliked items; favourites appear sometimes', () => {
    toggleHidden('stamp:x0'); setRating('stamp:x4', 'dislike'); setRating('stamp:x9', 'love');
    let fav = 0;
    for (let s = 0; s < 60; s++) {
      const ids = explore(items, meta, 'stamp', s).map((x) => x.item.id);
      expect(ids).not.toContain('x0'); expect(ids).not.toContain('x4');
      if (ids.includes('x9')) fav++;
    }
    expect(fav).toBeGreaterThan(5);
  });
});
