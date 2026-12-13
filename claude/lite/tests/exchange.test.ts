import { describe, expect, it } from 'vitest';
import { parseWild } from '@core/storage/wmf';
import { harmonyOf } from '@core/harmony/model';
import { parseWrf, serializeWrf } from '@core/storage/wrf';
import { readBackup } from '@collage/model/io';
import { songLength } from '@collage/model/song';
import { quickWork } from '../src/store/work';
import { collageBackup, harmonyWmf, melodyWmf, rhythmWrf } from '../src/io/exchange';
import { GENRES } from '../src/music/genres';
import type { GenreId } from '../src/music/types';

describe('exports', () => {
  for (const gid of Object.keys(GENRES) as GenreId[]) {
    it(`${gid}: WMF ×3 valid, WRF valid, 04 backup reads back with all parts`, () => {
      const w = quickWork(gid, 314);
      w.name = '測試作品';
      for (const p of [melodyWmf(w, 'melodyA'), melodyWmf(w, 'melodyB'), harmonyWmf(w)]) {
        const r = parseWild(JSON.stringify(p));
        expect(r.ok, JSON.stringify((r as { errors?: string[] }).errors)).toBe(true);
        expect(p.lengthTicks).toBe(4 * 3840);
        expect(harmonyOf(p)).toBeTruthy();
        expect(((p.extensions!['claude.wild-composer'] as { groove: { rhythm: { hits: unknown[] } } }).groove.rhythm.hits.length)).toBeGreaterThan(4);
      }
      const wrf = rhythmWrf(w);
      const back = parseWrf(serializeWrf(wrf));
      expect(back.ok).toBe(true);
      expect(wrf.lengthTicks).toBe(32 * 3840);
      expect(wrf.hits.length).toBe(w.score!.hits.length);
      const b = readBackup(collageBackup(w));
      expect(b.ok, b.errors.join()).toBe(true);
      expect(songLength(b.song!)).toBe(32 * 3840);
      expect(b.song!.sections.length).toBe(8);
      const notes = b.song!.blocks.reduce((n, x) => n + x.snapshot.notes.length, 0);
      expect(notes).toBe(w.score!.notes.length);
      expect(b.song!.lanes.some((l) => l.role === 'drums')).toBe(true);
    });
  }
});
