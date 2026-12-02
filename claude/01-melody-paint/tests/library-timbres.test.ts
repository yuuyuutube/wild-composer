/**
 * LIBRARY EXPANSION VOL. 01 — timbres.
 *
 * 1. No-op guarantee for the engine features added in lib-01 (tremolo,
 *    filterLfo, body, layer shape, keyDecay): every pre-existing timbre must
 *    build exactly the same Web Audio graph and automation as before. A mock
 *    AudioContext records every node, connection, property and automation
 *    call; the hashes below were taken with the ORIGINAL voice.ts, before any
 *    lib-01 engine change.
 * 2. New timbres: families covered, names / ids / gm sane, the new features
 *    really build nodes, nothing produces non-finite automation.
 */
import { describe, expect, it } from 'vitest';
import { BASE_TIMBRES, HARMONY_TIMBRES, TIMBRES, patchFromTimbre, type Timbre } from '../src/audio/patches';
import { buildVoice, createGraph, type VoiceSpec } from '../src/audio/voice';
import { LIB01_TIMBRES, TIMBRE_META } from '../src/library/timbres-lib01';
import { TIMBRE_FAMILIES } from '../src/library/meta';

// ── mock Web Audio (records everything) ──
const num = (v: unknown) => (typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : `!${v}`) : typeof v === 'object' && v && 'id' in (v as object) ? `#${(v as { id: string }).id}` : String(v));

function mockContext(log: string[], sampleRate = 44100) {
  let n = 0;
  const param = (owner: string, name: string, init: number) => {
    let value = init;
    const id = `${owner}.${name}`;
    const p = {
      id,
      get value() { return value; },
      set value(v: number) { value = v; log.push(`${id}=${num(v)}`); },
      setValueAtTime(v: number, t: number) { log.push(`${id}.set(${num(v)},${num(t)})`); return p; },
      linearRampToValueAtTime(v: number, t: number) { log.push(`${id}.lin(${num(v)},${num(t)})`); return p; },
      exponentialRampToValueAtTime(v: number, t: number) { log.push(`${id}.exp(${num(v)},${num(t)})`); return p; },
      setTargetAtTime(v: number, t: number, c: number) { log.push(`${id}.tgt(${num(v)},${num(t)},${num(c)})`); return p; },
      cancelScheduledValues(t: number) { log.push(`${id}.cancel(${num(t)})`); return p; },
    };
    return p;
  };
  const node = (kind: string, params: Record<string, number>) => {
    const id = `${kind}${n++}`;
    log.push(`new ${id}`);
    const base: Record<string, unknown> = { id };
    for (const [k, v] of Object.entries(params)) base[k] = param(id, k, v);
    base.connect = (dst: { id: string }) => { log.push(`${id}->${dst.id}`); return dst; };
    base.disconnect = () => undefined;
    base.start = (...a: number[]) => { log.push(`${id}.start(${a.map(num).join(',')})`); };
    base.stop = (t: number) => { log.push(`${id}.stop(${num(t)})`); };
    base.setPeriodicWave = (w: { id: string }) => { log.push(`${id}.wave(${w.id})`); };
    return new Proxy(base, {
      set(target, prop, value) {
        if (prop !== 'onended') log.push(`${id}.${String(prop)}=${prop === 'curve' ? `curve${(value as Float32Array).length}:${num((value as Float32Array)[100])}` : num(value)}`);
        target[prop as string] = value;
        return true;
      },
    });
  };
  const ctx = {
    sampleRate,
    currentTime: 0,
    destination: { id: 'dest' },
    createGain: () => node('gain', { gain: 1 }),
    createOscillator: () => node('osc', { frequency: 440, detune: 0 }),
    createConstantSource: () => node('const', { offset: 1 }),
    createBiquadFilter: () => node('biquad', { frequency: 350, Q: 1, detune: 0, gain: 0 }),
    createWaveShaper: () => node('shaper', {}),
    createBufferSource: () => node('buf', { playbackRate: 1, detune: 0 }),
    createStereoPanner: () => node('pan', { pan: 0 }),
    createConvolver: () => node('conv', {}),
    createDynamicsCompressor: () => node('comp', { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }),
    createPeriodicWave: (_real: Float32Array, imag: Float32Array) => { const id = `pw${n++}`; log.push(`${id}:${Array.from(imag).map(num).join(',')}`); return { id }; },
    createBuffer: (ch: number, len: number, sr: number) => {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { id: `ab${n++}`, numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (c: number) => data[c] };
    },
  };
  return ctx as unknown as BaseAudioContext;
}

const hash = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16); };

const SPECS: Array<Omit<VoiceSpec, 'curve' | 'on'> & { curve?: VoiceSpec['curve'] }> = [
  { pitch: 60, hold: 0.5, velocity: 0.8, gain: 1 },
  { pitch: 40, hold: 1.6, velocity: 0.4, gain: 0.7 },
  { pitch: 88, hold: 0.1, velocity: 1, gain: 1, curve: [[0, 0], [0.05, 200]] },
  { pitch: 67, hold: null, velocity: 0.6, gain: 1, sustainFloor: 0.55 },
  { pitch: 72, hold: 2.5, velocity: 0.9, gain: 1, soft: 0.6 },
];

/** Every Web Audio call made to build `t` for every spec (+ a release and a kill), as one log. */
function graphLog(t: Timbre, portable = false): string[] {
  const log: string[] = [];
  const ctx = mockContext(log);
  const g = createGraph(ctx, 0.8);
  log.length = 0; // the shared graph is not the timbre
  const patch = patchFromTimbre(t);
  for (const s of SPECS) {
    log.push(`-- spec ${s.pitch}`);
    const v = buildVoice(g, patch, { ...s, curve: s.curve ?? [], on: 0.1 }, g.input, portable);
    if (s.hold === null) v.release(1.2);
    else v.kill(3);
  }
  return log;
}

/** Hashes of graphLog() for the 15 pre-lib-01 timbres, taken with the original voice.ts. */
const BASELINE: Record<string, string> = {"amber":"6102af08","wood":"f5172c3a","glass":"142fe1da","mist":"77ebaf38","whisper":"c19698af","breath":"c97e3fa","reed":"df5233eb","metal":"e6132af3","gummy":"61fe2180","paper":"36b01e7b","deep":"66a4bab2","felt":"e9ebcee","velvet":"184543fb","roundbass":"b7804ea2","lantern":"190e4fd9"};
const BASELINE_PORTABLE: Record<string, string> = {"amber":"9679fc11","wood":"fc12a7","glass":"8d47ad5c","mist":"d6315e30","whisper":"931d454f","breath":"2560e200","reed":"28d0e724","metal":"c985c806","gummy":"2eea8e52","paper":"d350cdb7","deep":"5f4365a9","felt":"d9712b94","velvet":"720dd4cd","roundbass":"70ae938d","lantern":"7ad27233"};

describe('lib-01 engine features are no-ops for existing timbres', () => {
  const existing = [...BASE_TIMBRES, ...HARMONY_TIMBRES];
  it('baseline covers all 15 existing timbres', () => {
    expect(existing.length).toBe(15);
    if (process.env.PRINT_TIMBRE_BASELINE === '1') {
      console.log(JSON.stringify(Object.fromEntries(existing.map((t) => [t.id, hash(graphLog(t).join('\n'))]))));
      console.log(JSON.stringify(Object.fromEntries(existing.map((t) => [t.id, hash(graphLog(t, true).join('\n'))]))));
    }
    expect(Object.keys(BASELINE).sort()).toEqual(existing.map((t) => t.id).sort());
  });
  for (const t of [...BASE_TIMBRES, ...HARMONY_TIMBRES]) {
    it(`${t.id} builds the identical graph (rich and portable)`, () => {
      expect(hash(graphLog(t).join('\n'))).toBe(BASELINE[t.id]);
      expect(hash(graphLog(t, true).join('\n'))).toBe(BASELINE_PORTABLE[t.id]);
    });
  }
});

describe('lib-01 timbres', () => {
  const all = [...TIMBRES, ...HARMONY_TIMBRES];
  it('about 30 new timbres, after the base ones, with honest plain names', () => {
    expect(LIB01_TIMBRES.length).toBeGreaterThanOrEqual(28);
    expect(TIMBRES.slice(0, BASE_TIMBRES.length).map((t) => t.id)).toEqual(BASE_TIMBRES.map((t) => t.id));
    for (const t of LIB01_TIMBRES) {
      expect(/^l1-[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id), t.id).toBe(true);
      expect(/^[\u4e00-\u9fff]{2,4}$/.test(t.name), `${t.id} name ${t.name}`).toBe(true);
      expect(t.feel.endsWith('。') && t.feel.split('。').length === 2, `${t.id} feel is one sentence`).toBe(true);
      expect(Number.isInteger(t.recipe.gm), t.id).toBe(true);
    }
    expect(new Set(all.map((t) => t.name)).size).toBe(all.length);
  });
  it('every family has at least two voices', () => {
    for (const fam of Object.keys(TIMBRE_FAMILIES)) {
      const n = all.filter((t) => TIMBRE_META[t.id]?.family === fam).length;
      expect(n, fam).toBeGreaterThanOrEqual(2);
    }
  });
  it('every timbre has a role and a register', () => {
    for (const t of all) { expect(TIMBRE_META[t.id]?.role, t.id).toBeTruthy(); expect(TIMBRE_META[t.id]?.register, t.id).toBeTruthy(); }
  });
  it('new timbres build finite graphs at every spec (rich and portable)', () => {
    for (const t of LIB01_TIMBRES) {
      for (const portable of [false, true]) {
        const bad = graphLog(t, portable).filter((l) => l.includes('!'));
        expect(bad, `${t.id} ${portable ? 'portable' : 'rich'}`).toEqual([]);
      }
    }
  });
  it('the new recipe features really build their nodes', () => {
    for (const t of LIB01_TIMBRES) {
      const r = t.recipe;
      const log = graphLog(t).join('\n');
      if (r.body) expect(log.match(/\.type=peaking/g)?.length ?? 0, `${t.id} body`).toBe(r.body.length * SPECS.length);
      if (r.tremolo) expect(log.includes(`.frequency=${r.tremolo.rate}`), `${t.id} tremolo`).toBe(true);
      if (r.filterLfo) expect(log.includes(`.frequency=${r.filterLfo.rate}`), `${t.id} filterLfo`).toBe(true);
      if (r.filterLfo) expect(r.filter, `${t.id} filterLfo needs a filter`).toBeTruthy();
    }
    expect(LIB01_TIMBRES.filter((t) => t.recipe.layers.some((l) => l.shape)).length).toBeGreaterThanOrEqual(3);
  });
  it('keyDecay shortens high notes and lengthens low ones', () => {
    const t = LIB01_TIMBRES.find((x) => x.recipe.keyDecay)!;
    const decayEnd = (pitch: number) => {
      const log: string[] = [];
      const g = createGraph(mockContext(log), 0.8);
      log.length = 0;
      buildVoice(g, patchFromTimbre(t), { pitch, curve: [], on: 0, hold: 10, velocity: 0.8, gain: 1 }, g.input, false);
      // env gain: set(0) → lin(peak, a) → lin(s, a + d)
      const env = log.filter((l) => /^gain\d+\.gain\.lin\(/.test(l));
      return Number(env[1].match(/,([\d.]+)\)$/)![1]);
    };
    expect(decayEnd(84)).toBeLessThan(decayEnd(60));
    expect(decayEnd(36)).toBeGreaterThan(decayEnd(60));
  });
});
