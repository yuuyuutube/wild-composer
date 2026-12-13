/**
 * What each card plays (pure score building + one render call).
 *
 *   伴奏    4-bar loop: comping + bass + light drums (the chosen rhythm, or the scene's first one)
 *   節奏    4-bar loop: the drums with the chosen accompaniment and its bass (kick-locked modes follow)
 *   主旋律  4-bar loop: melody over the accompaniment and rhythm
 *   第二段  A's last bar, then B (5 bars, looped)
 *   整首安排 sections 4–6 (a representative stretch: the change and the return), or the whole piece
 *   結尾    the last 6 bars and the ring-out (not looped)
 */
import { BAR } from '../music/theory';
import { genBass } from '../music/bass';
import { level, parseSteps } from '../music/drums';
import { SECTION, buildScore, loopScore, makeEnding, makeRhythm, sliceScore } from '../music/song';
import type { GHit, Score, StepId } from '../music/types';
import { genre } from '../music/genres';
import { buildInput, type Candidate, type Picks, type Work } from '../store/work';
import { renderScore, tickSec } from './render';
import type { PlayRequest } from './player';

const two = (hits: GHit[], bars: number) => {
  const out: GHit[] = [];
  for (let b = 0; b < bars; b += 2) for (const h of hits) out.push({ ...h, t: h.t + b * BAR });
  return out;
};

function defaultRhythm(w: Work) {
  return w.picks.rhythm ?? makeRhythm(genre(w.genre).rhythm[0], 1);
}

function twice(s: Score): Score {
  const L = s.lengthTicks;
  return {
    ...s, lengthTicks: 2 * L,
    notes: [...s.notes, ...s.notes.map((n) => ({ ...n, t: n.t + L }))],
    hits: [...s.hits, ...s.hits.map((h) => ({ ...h, t: h.t + L }))],
    sections: [{ at: 0, len: 2 * L, label: '', level: 1 }],
  };
}

export interface Preview { score: Score; loop: boolean; length: number }

export function previewScore(w: Work, step: StepId, c: Candidate, full = false): Preview {
  const g = genre(w.genre);
  const over: Partial<Picks> = { [step]: c.pick } as Partial<Picks>;
  const p = { ...w.picks, ...over };
  if (step === 'harmony' || step === 'rhythm' || step === 'melodyA') {
    const h = p.harmony!;
    const r = step === 'harmony' ? defaultRhythm(w) : p.rhythm!;
    const mode = r.bassMode ?? h.bassMode;
    const bass = genBass(h.chords, h.key, mode, r.main, h.seed, g.bass.center);
    const hits = two(step === 'harmony' && !w.picks.rhythm ? level(r.main, 1, !!r.half) : r.main, 4);
    const parts = step === 'melodyA' ? { lead: p.melodyA!.notes, comp: h.comp, bass } : { comp: h.comp, bass };
    const s = loopScore(g, parts, hits, r.tempo, r.feel, h.key, 4, h.compTimbre);
    return { score: s, loop: true, length: tickSec(s.lengthTicks, s.tempo) };
  }
  if (step === 'melodyB') {
    const h = p.harmony!, r = p.rhythm!, a = p.melodyA!, b = p.melodyB!;
    const bass = genBass(h.chords, h.key, r.bassMode ?? h.bassMode, r.main, h.seed, g.bass.center);
    const shift = (ns: typeof a.notes, dt: number) => ns.map((n) => ({ ...n, t: n.t + dt }));
    // bar 0 = A's last bar (it plays over the loop's 4th bar), then B over bars 1–4
    const lastA = a.notes.filter((n) => n.t >= 3 * BAR).map((n) => ({ ...n, t: n.t - 3 * BAR }));
    const lead = [...lastA, ...shift(b.notes, BAR)];
    const comp = [...h.comp.filter((n) => n.t >= 3 * BAR).map((n) => ({ ...n, t: n.t - 3 * BAR })), ...shift(h.comp, BAR)];
    const bas = [...bass.filter((n) => n.t >= 3 * BAR).map((n) => ({ ...n, t: n.t - 3 * BAR })), ...shift(bass, BAR)];
    const hits = [...r.main.filter((x) => x.t >= BAR).map((x) => ({ ...x, t: x.t - BAR })), ...two(r.main, 4).map((x) => ({ ...x, t: x.t + BAR }))];
    const s = loopScore(g, { lead, comp, bass: bas }, hits, r.tempo, r.feel, h.key, 5, h.compTimbre);
    return { score: s, loop: true, length: tickSec(s.lengthTicks, s.tempo) };
  }
  const input = buildInput(w, over)
    ?? buildInput(w, { ...over, ending: makeEnding(g.ending.find((e) => e.kind === 'resolve')!, 1) });
  if (!input) throw new Error('earlier steps missing');
  const whole = buildScore(input, input.ending.kind);
  if (full) return { score: whole, loop: false, length: tickSec(whole.lengthTicks, whole.tempo) };
  if (step === 'arrange') {
    const s = sliceScore(whole, 3 * SECTION, 6 * SECTION);
    return { score: s, loop: false, length: tickSec(s.lengthTicks, s.tempo) };
  }
  // ending: the last six bars and the ring-out
  const from = whole.lengthTicks - 6 * BAR;
  const s = sliceScore(whole, from, whole.lengthTicks, true);
  return { score: s, loop: false, length: tickSec(s.lengthTicks, s.tempo) };
}

const keyOf = (w: Work, step: StepId, c: Candidate, full: boolean) =>
  `${w.genre}|${step}|${c.id}|${w.chosen.harmony ?? ''}|${w.chosen.rhythm ?? ''}|${w.chosen.melodyA ?? ''}|${w.chosen.melodyB ?? ''}|${w.chosen.arrange ?? ''}|${w.chosen.ending ?? ''}|${full ? 'full' : 'part'}`;

export function cardRequest(w: Work, step: StepId, c: Candidate, owner: string, full = false): PlayRequest {
  const pv = () => previewScore(w, step, c, full);
  const meta = pv();
  return {
    key: keyOf(w, step, c, full),
    owner,
    // a loop is rendered twice and the SECOND pass loops: its start already carries the first
    // pass's ringing notes and reverb, so the jump back is seamless
    make: () => renderScore(meta.loop ? twice(meta.score) : meta.score),
    loop: meta.loop ? { start: meta.length, end: 2 * meta.length } : undefined,
    match: !full,
    length: meta.length,
  };
}

/** The finished piece (raw mix, no loudness matching). */
export function songRequest(w: Work, owner = 'song', offset = 0): PlayRequest {
  const s = w.score!;
  return {
    key: `song|${w.id}|${w.updatedAt}|${s.notes.length}|${s.hits.length}`,
    owner, offset,
    make: () => renderScore(s),
    length: tickSec(s.lengthTicks, s.tempo),
  };
}

/** Scene 試聽 on the scene screen: a fixed demo (same picks every time), sections 2–3. */
export function sceneDemo(w: Work): PlayRequest {
  const s = sliceScore(w.score!, SECTION, 3 * SECTION);
  return { key: `scene|${w.genre}|${w.seed}`, owner: `scene:${w.genre}`, make: () => renderScore(s), match: true, length: tickSec(s.lengthTicks, s.tempo) };
}

export { parseSteps };
