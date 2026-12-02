/**
 * LIBRARY EXPANSION VOL. 01 — melody stamp curation checks (beyond the shared
 * quality gate): family coverage, naming rules, variant links, timbres, style
 * spread and realisation in every palette.
 */
import { describe, expect, it } from 'vitest';
import { STAMPS, BASE_STAMPS, realizeStamp } from '../src/domain/stamps';
import { LIB01_STAMPS, STAMP_META } from '../src/library/stamps-lib01';
import { STAMP_FAMILIES, STYLE_NAMES, type Style } from '../src/library/meta';
import { timbreById } from '../src/audio/patches';
import { PALETTES } from '../src/domain/scales';

const byFamily = (fam: string) => STAMPS.filter((s) => STAMP_META[s.id]?.family === fam);

describe('lib-01 stamps', () => {
  it('adds about 120 new stamps after the 29 base ones', () => {
    expect(BASE_STAMPS.length).toBe(29);
    expect(LIB01_STAMPS.length).toBeGreaterThanOrEqual(110);
    expect(STAMPS.length).toBe(BASE_STAMPS.length + LIB01_STAMPS.length);
  });

  it('every family has at least 4 stamps; phrase-building families get extra weight', () => {
    for (const fam of Object.keys(STAMP_FAMILIES)) expect(byFamily(fam).length, fam).toBeGreaterThanOrEqual(4);
    for (const fam of ['question', 'answer', 'tobe', 'ending', 'opening', 'hook']) expect(byFamily(fam).length, fam).toBeGreaterThanOrEqual(8);
  });

  it('ids, names, hints and provenance follow the house rules', () => {
    for (const s of LIB01_STAMPS) {
      expect(s.id, s.id).toMatch(/^l1-[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(s.name, s.id).toMatch(/^[一-鿿]{2,4}$/);
      expect(s.hint.length, s.id).toBeGreaterThan(5);
      expect(/[A-Za-z]/.test(s.hint), `${s.id} hint has latin letters`).toBe(false);
      const m = STAMP_META[s.id];
      expect(m.added, s.id).toBe('lib-01');
      expect(m.source, s.id).toBe('claude-original');
      expect(m.version, s.id).toBe(1);
      expect(m.note && m.note.length > 20, `${s.id} note`).toBe(true);
    }
    for (const s of BASE_STAMPS) expect(STAMP_META[s.id].added, s.id).toBe('base');
    expect(new Set(STAMPS.map((s) => s.name)).size, 'names unique').toBe(STAMPS.length);
  });

  it('variants point at an existing parent', () => {
    for (const s of LIB01_STAMPS) {
      const p = STAMP_META[s.id].parent;
      if (!p) continue;
      expect(STAMPS.some((x) => x.id === p.id), `${s.id} → ${p.id}`).toBe(true);
      expect(p.id).not.toBe(s.id);
    }
  });

  it('suggested timbres exist; bass lines sit low on a bass timbre', () => {
    for (const s of STAMPS) if (s.timbre) expect(timbreById(s.timbre), `${s.id} ${s.timbre}`).toBeTruthy();
    for (const s of byFamily('bass')) {
      expect(s.role, s.id).toBe('bg');
      expect(s.register, s.id).toBe('low');
      expect(['roundbass', 'deep'].includes(s.timbre ?? ''), s.id).toBe(true);
    }
  });

  it('covers every style in the brief', () => {
    const used = new Set<Style>(LIB01_STAMPS.flatMap((s) => STAMP_META[s.id].styles));
    for (const st of Object.keys(STYLE_NAMES) as Style[]) expect(used.has(st), st).toBe(true);
  });

  it('realises inside the clip in every palette and in every mode, mirrored or not', () => {
    for (const s of LIB01_STAMPS) {
      for (const p of PALETTES) {
        for (const pitchSnap of ['scale', 'chromatic', 'off'] as const) {
          for (const mirror of [false, true]) {
            const ev = realizeStamp(s, { anchorTick: 0, anchorPitch: s.register === 'low' ? 48 : s.register === 'high' ? 76 : 62, stretch: 1, steps: 0, mirrorTime: mirror, mirrorPitch: mirror, variant: mirror ? 3 : 0, assistance: { pitchSnap, timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: p.intervals }, lengthTicks: s.lengthTicks });
            expect(ev.length, `${s.id} ${p.id} ${pitchSnap}`).toBe(s.events.length);
            for (const e of ev) {
              expect(e.tick >= 0 && e.tick + e.dur <= s.lengthTicks, `${s.id} ${p.id}`).toBe(true);
              expect(e.pitch >= 21 && e.pitch <= 108, `${s.id} ${p.id} pitch ${e.pitch}`).toBe(true);
            }
          }
        }
      }
    }
  });
});
