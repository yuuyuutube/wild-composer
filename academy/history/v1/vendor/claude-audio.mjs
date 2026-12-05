// ../claude/01-melody-paint/src/domain/rng.ts
function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    /** Approximately normal, mean 0, sd 1 (sum of uniforms). */
    gauss: () => (next() + next() + next() + next() - 2) * 1.732,
    pick: (arr) => arr[Math.floor(next() * arr.length) % arr.length]
  };
}

// ../claude/01-melody-paint/src/domain/types.ts
var PPQ = 960;
var EXT = "claude.wild-composer";
var TICKS_PER_BAR = PPQ * 4;

// ../claude/01-melody-paint/src/domain/music.ts
var pitchToHz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);

// ../claude/01-melody-paint/src/audio/recipe.ts
var RECIPE_ENGINE = "claude-voice/1";

// ../claude/01-melody-paint/src/library/meta.ts
var LIB_VOLUME = "lib-01";

// ../claude/01-melody-paint/src/library/timbres-lib01.ts
var P = (partials, attackSec, decaySec, sustain, releaseSec, gain) => ({
  partials: partials.map(([ratio, amplitude]) => ({ ratio, amplitude })),
  attackSec,
  decaySec,
  sustain,
  releaseSec,
  gain
});
var E = RECIPE_ENGINE;
var LIB01_TIMBRES = [
  // ── piano ──
  {
    id: "l1-bright-piano",
    name: "\u6674\u7A97\u7434",
    feel: "\u660E\u4EAE\u6E05\u695A\u7684\u92FC\u7434\u611F\uFF0C\u4E0B\u9375\u6709\u4E00\u9EDE\u69CC\u64CA\u8072\uFF0C\u9AD8\u97F3\u6536\u5F97\u6BD4\u4F4E\u97F3\u5FEB\u3002",
    portable: P([[1, 0.466], [2, 0.254], [3, 0.135], [4, 0.076], [5, 0.042], [6, 0.025]], 3e-3, 2.6, 0.1, 0.45, 0.384),
    recipe: {
      engine: E,
      gm: 1,
      layers: [
        // slightly stretched partials (stiff string), upper ones die first
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.62 }, { ratio: 2.002, amplitude: 0.34, decay: 2.6 }, { ratio: 3.006, amplitude: 0.2, decay: 1.6 }, { ratio: 4.012, amplitude: 0.12, decay: 1.1 }, { ratio: 5.02, amplitude: 0.07, decay: 0.7 }, { ratio: 6.03, amplitude: 0.05, decay: 0.45 }, { ratio: 8.05, amplitude: 0.025, decay: 0.25 }], gain: 0.7 },
        // second string of the unison, a few cents apart: slow beating
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.002, amplitude: 0.2, decay: 1.8 }], gain: 0.22, detune: 3 },
        // hammer felt on string
        { kind: "noise", filter: "bandpass", freqRatio: 5, q: 0.9, gain: 0.16, decay: 0.022 }
      ],
      env: { a: 2e-3, d: 3.4, s: 0.12, r: 0.42 },
      filter: { type: "lowpass", base: 9, q: 0.5, env: 1.4, envDecay: 0.35, keytrack: 0.8 },
      body: [{ hz: 240, q: 0.9, db: 2 }],
      keyDecay: 0.5,
      velToBright: 0.7,
      space: 0.22,
      gain: 0.477
    }
  },
  {
    id: "l1-honky",
    name: "\u820A\u76F4\u7ACB\u7434",
    feel: "\u8D70\u97F3\u4E00\u9EDE\u9EDE\u7684\u8001\u76F4\u7ACB\u92FC\u7434\uFF0C\u5169\u689D\u5F26\u4E92\u76F8\u6416\u6643\uFF0C\u8072\u97F3\u5E36\u6728\u7BB1\u5473\u3002",
    portable: P([[1, 0.518], [2, 0.245], [3, 0.132], [4, 0.066], [5, 0.037]], 3e-3, 2, 0.08, 0.35, 0.381),
    recipe: {
      engine: E,
      gm: 3,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.003, amplitude: 0.3, decay: 1.8 }, { ratio: 3.008, amplitude: 0.18, decay: 1.1 }, { ratio: 4.016, amplitude: 0.1, decay: 0.6 }, { ratio: 5.03, amplitude: 0.05, decay: 0.35 }], gain: 0.45, detune: -9 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.003, amplitude: 0.3, decay: 1.8 }, { ratio: 3.008, amplitude: 0.18, decay: 1.1 }, { ratio: 4.016, amplitude: 0.1, decay: 0.6 }], gain: 0.45, detune: 10 },
        { kind: "noise", filter: "bandpass", freqRatio: 3, q: 1.2, gain: 0.22, decay: 0.03 }
      ],
      env: { a: 2e-3, d: 2.4, s: 0.08, r: 0.32 },
      filter: { type: "lowpass", base: 6, q: 0.6, env: 1.2, envDecay: 0.25, keytrack: 0.8 },
      body: [{ hz: 180, q: 1.4, db: 3 }, { hz: 900, q: 1.8, db: 2.5 }],
      keyDecay: 0.6,
      velToBright: 0.6,
      space: 0.16,
      gain: 0.692
    }
  },
  // ── electric piano ──
  {
    id: "l1-tine-ep",
    name: "\u9234\u820C\u96FB\u7434",
    feel: "\u91D1\u5C6C\u7C27\u820C\u7684\u96FB\u92FC\u7434\u611F\uFF1A\u8D77\u97F3\u6709\u4E00\u8072\u5C0F\u9234\uFF0C\u4E4B\u5F8C\u662F\u5713\u6F64\u7684\u9577\u97F3\uFF0C\u8F15\u8F15\u5DE6\u53F3\u6416\u3002",
    portable: P([[1, 0.7], [2, 0.12], [3, 0.04], [14, 0.02]], 3e-3, 2.2, 0.25, 0.35, 0.307),
    recipe: {
      engine: E,
      gm: 4,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.75 }, { ratio: 2, amplitude: 0.1 }], gain: 0.5 },
        { kind: "fm", ratio: 1, index: 1.5, indexSustain: 0.12, indexDecay: 0.5, gain: 0.32 },
        // the tine "ping": a high modulator that only lives for the attack
        { kind: "fm", ratio: 14, index: 0.9, indexSustain: 0, indexDecay: 0.06, gain: 0.12 }
      ],
      env: { a: 2e-3, d: 2.8, s: 0.24, r: 0.38 },
      filter: { type: "lowpass", base: 8, q: 0.5, keytrack: 0.9 },
      tremolo: { rate: 4.6, depth: 0.32 },
      keyDecay: 0.4,
      velToBright: 0.7,
      space: 0.2,
      gain: 0.531
    }
  },
  {
    id: "l1-reed-ep",
    name: "\u7C27\u7247\u96FB\u7434",
    feel: "\u92FC\u7247\u7C27\u7684\u96FB\u92FC\u7434\u611F\uFF1A\u5E36\u9F3B\u97F3\uFF0C\u5F48\u91CD\u6642\u6703\u300C\u5420\u300D\u4E00\u8072\uFF0C\u8072\u97F3\u6BD4\u8F03\u77ED\u3002",
    portable: P([[1, 0.6], [2, 0.14], [3, 0.18], [5, 0.06]], 3e-3, 1.4, 0.3, 0.25, 0.365),
    recipe: {
      engine: E,
      gm: 4,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 3, amplitude: 0.12 }, { ratio: 5, amplitude: 0.04 }], gain: 0.45 },
        // bark: index grows with velocity, dies fast
        { kind: "fm", ratio: 1, index: 2.6, indexSustain: 0.15, indexDecay: 0.3, gain: 0.35 },
        { kind: "fm", ratio: 3, index: 0.5, indexSustain: 0.1, indexDecay: 0.2, gain: 0.08 }
      ],
      env: { a: 3e-3, d: 1.6, s: 0.3, r: 0.24 },
      filter: { type: "lowpass", base: 6, q: 0.8, env: 1.5, envDecay: 0.2, keytrack: 0.9 },
      body: [{ hz: 1200, q: 1.6, db: 3.5 }],
      tremolo: { rate: 5.6, depth: 0.22 },
      keyDecay: 0.3,
      velToBright: 0.8,
      drive: 0.28,
      space: 0.16,
      gain: 0.352
    }
  },
  // ── organ ──
  {
    id: "l1-drawbar",
    name: "\u62C9\u687F\u98A8\u7434",
    feel: "\u8F49\u52D5\u5587\u53ED\u7684\u98A8\u7434\u611F\uFF1A\u6301\u7E8C\u4E0D\u8870\u6E1B\uFF0C\u958B\u982D\u4E00\u8072\u8F15\u300C\u5580\u300D\uFF0C\u8072\u97F3\u5728\u7A7A\u9593\u88E1\u6253\u8F49\u3002",
    portable: P([[0.5, 0.228], [1, 0.326], [1.5, 0.196], [2, 0.13], [3, 0.078], [4, 0.039]], 5e-3, 0.05, 1, 0.06, 0.465),
    recipe: {
      engine: E,
      gm: 17,
      layers: [
        // drawbars 16' 8' 5⅓' 4' 2⅔' 2' (sub, unison, fifth, octave, twelfth, fifteenth)
        { kind: "partials", partials: [{ ratio: 0.5, amplitude: 0.42 }, { ratio: 1, amplitude: 0.55 }, { ratio: 1.5, amplitude: 0.34 }, { ratio: 2, amplitude: 0.2 }, { ratio: 3, amplitude: 0.1 }, { ratio: 4, amplitude: 0.08 }], gain: 0.6 },
        // percussion: a third harmonic that decays even while the key is held
        { kind: "partials", partials: [{ ratio: 3, amplitude: 1, decay: 0.28 }], gain: 0.2 },
        // key click
        { kind: "noise", filter: "highpass", freqRatio: 8, q: 0.7, gain: 0.14, decay: 8e-3 }
      ],
      env: { a: 4e-3, d: 0.05, s: 1, r: 0.07 },
      tremolo: { rate: 6.4, depth: 0.2 },
      vibrato: { rate: 6.4, depth: 5, delay: 0 },
      drive: 0.22,
      space: 0.22,
      gain: 0.376
    }
  },
  {
    id: "l1-harmonium",
    name: "\u8173\u8E0F\u98A8\u7434",
    feel: "\u8173\u8E29\u98A8\u7BB1\u7684\u7C27\u7247\u98A8\u7434\uFF1A\u8D77\u97F3\u6162\u534A\u62CD\uFF0C\u8072\u97F3\u539A\u3001\u5E36\u4E00\u9EDE\u7A7A\u6C23\uFF0C\u8F15\u8F15\u8D77\u4F0F\u3002",
    portable: P([[1, 0.39], [2, 0.234], [3, 0.156], [4, 0.101], [5, 0.07], [6, 0.046]], 0.06, 0.3, 0.88, 0.14, 0.477),
    recipe: {
      engine: E,
      gm: 20,
      layers: [
        // free reed: full series, close to 1/n
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.32 }, { ratio: 3, amplitude: 0.24 }, { ratio: 4, amplitude: 0.17 }, { ratio: 5, amplitude: 0.13 }, { ratio: 6, amplitude: 0.1 }, { ratio: 7, amplitude: 0.07 }, { ratio: 8, amplitude: 0.05 }], gain: 0.45, detune: -4 },
        // a second rank a few cents sharp (celeste)
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.3 }, { ratio: 3, amplitude: 0.2 }, { ratio: 4, amplitude: 0.12 }], gain: 0.3, detune: 5 },
        { kind: "noise", filter: "bandpass", freqRatio: 4, q: 1.5, gain: 0.05 }
      ],
      env: { a: 0.07, d: 0.3, s: 0.88, r: 0.14 },
      filter: { type: "lowpass", base: 7, q: 0.5, keytrack: 0.8 },
      body: [{ hz: 800, q: 1.2, db: 2.5 }, { hz: 2500, q: 1.5, db: 2 }],
      // bellows: slow, shallow swell
      tremolo: { rate: 0.9, depth: 0.12 },
      space: 0.26,
      gain: 0.841
    }
  },
  // ── bass ──
  {
    id: "l1-upright-bass",
    name: "\u6728\u8EAB\u4F4E\u97F3",
    feel: "\u64A5\u594F\u7684\u6728\u982D\u4F4E\u97F3\u63D0\u7434\u611F\uFF1A\u624B\u6307\u4E00\u300C\u5657\u300D\uFF0C\u8072\u97F3\u5713\u800C\u77ED\uFF0C\u6728\u7BB1\u5171\u9CF4\u3002",
    portable: P([[1, 0.666], [2, 0.249], [3, 0.083]], 4e-3, 1.2, 0.05, 0.16, 0.389),
    recipe: {
      engine: E,
      gm: 32,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.35, decay: 0.7 }, { ratio: 3, amplitude: 0.14, decay: 0.35 }, { ratio: 4, amplitude: 0.06, decay: 0.2 }], gain: 0.85 },
        // finger thump
        { kind: "noise", filter: "lowpass", freqRatio: 3, q: 0.8, gain: 0.3, decay: 0.035 }
      ],
      env: { a: 4e-3, d: 1.6, s: 0.04, r: 0.16 },
      filter: { type: "lowpass", base: 4, q: 0.7, env: 1.2, envDecay: 0.15, keytrack: 0.5 },
      // string pulled sharp for an instant
      pitchEnv: { semis: 0.25, decay: 0.03 },
      body: [{ hz: 110, q: 1.5, db: 4 }, { hz: 420, q: 1.6, db: 2 }],
      keyDecay: 0.3,
      velToBright: 0.5,
      space: 0.1,
      gain: 0.359
    }
  },
  {
    id: "l1-finger-bass",
    name: "\u6307\u5F48\u4F4E\u97F3",
    feel: "\u6307\u5F48\u96FB\u8C9D\u65AF\u611F\uFF1A\u7A69\u5B9A\u3001\u6709\u4E2D\u983B\u7684\u300C\u54AC\u52C1\u300D\uFF0C\u7528\u529B\u6642\u6703\u5FAE\u5FAE\u4F4E\u543C\u3002",
    portable: P([[1, 0.546], [2, 0.234], [3, 0.125], [4, 0.062], [5, 0.031]], 5e-3, 1, 0.45, 0.12, 0.43),
    recipe: {
      engine: E,
      gm: 33,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.36 }, { ratio: 3, amplitude: 0.2, decay: 1.2 }, { ratio: 4, amplitude: 0.1, decay: 0.6 }, { ratio: 5, amplitude: 0.06, decay: 0.3 }], gain: 0.6 },
        // growl that follows velocity (fm index)
        { kind: "fm", ratio: 1, index: 1.3, indexSustain: 0.25, indexDecay: 0.25, gain: 0.25 },
        { kind: "noise", filter: "bandpass", freqRatio: 6, q: 1.4, gain: 0.08, decay: 0.012 }
      ],
      env: { a: 5e-3, d: 1.2, s: 0.45, r: 0.12 },
      filter: { type: "lowpass", base: 3, q: 1.4, env: 2, envDecay: 0.12, keytrack: 0.5 },
      body: [{ hz: 700, q: 1.3, db: 3 }],
      velToBright: 0.6,
      drive: 0.15,
      space: 0.08,
      gain: 0.335
    }
  },
  {
    id: "l1-filter-bass",
    name: "\u6FFE\u6CE2\u4F4E\u97F3",
    feel: "\u6703\u300C\u54C7\u300D\u4E00\u8072\u7684\u96FB\u5B50\u4F4E\u97F3\uFF1A\u6FFE\u6CE2\u5668\u5F35\u958B\u53C8\u5408\u4E0A\uFF0C\u8D8A\u7528\u529B\u8D8A\u5C16\u3002",
    portable: P([[1, 0.461], [2, 0.23], [3, 0.153], [4, 0.092], [5, 0.061]], 3e-3, 0.5, 0.55, 0.1, 0.525),
    recipe: {
      engine: E,
      gm: 39,
      layers: [
        { kind: "wave", wave: "sawtooth", gain: 0.45 },
        { kind: "wave", wave: "square", detune: -6, gain: 0.3 }
      ],
      env: { a: 3e-3, d: 0.5, s: 0.6, r: 0.1 },
      filter: { type: "lowpass", base: 1.2, q: 9, env: 6, envDecay: 0.22, keytrack: 0.6 },
      velToBright: 0.85,
      drive: 0.4,
      space: 0.06,
      gain: 0.315
    }
  },
  // ── plucked strings ──
  {
    id: "l1-nylon",
    name: "\u5C3C\u9F8D\u5F26\u611F",
    feel: "\u6EAB\u6696\u7684\u5C3C\u9F8D\u5F26\u64A5\u594F\uFF1A\u6307\u5C16\u64A5\u4E0B\u7684\u67D4\u8EDF\u8D77\u97F3\uFF0C\u6728\u7BB1\u5171\u9CF4\uFF0C\u6162\u6162\u6D88\u5931\u3002",
    portable: P([[1, 0.487], [2, 0.243], [3, 0.146], [4, 0.081], [6, 0.04]], 2e-3, 2.2, 0, 0.25, 0.406),
    recipe: {
      engine: E,
      gm: 24,
      layers: [
        // plucked about a fifth of the way along: the 5th harmonic is nearly missing
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.38, decay: 2.2 }, { ratio: 3, amplitude: 0.24, decay: 1.4 }, { ratio: 4, amplitude: 0.13, decay: 0.9 }, { ratio: 5, amplitude: 0.015, decay: 0.6 }, { ratio: 6, amplitude: 0.07, decay: 0.45 }, { ratio: 7, amplitude: 0.04, decay: 0.3 }], gain: 0.75 },
        { kind: "noise", filter: "bandpass", freqRatio: 3, q: 1, gain: 0.12, decay: 0.012 }
      ],
      env: { a: 2e-3, d: 3, s: 0, r: 0.25 },
      filter: { type: "lowpass", base: 6, q: 0.5, env: 1.5, envDecay: 0.08, keytrack: 0.9 },
      pitchEnv: { semis: 0.12, decay: 0.03 },
      // guitar body: air mode and top plate
      body: [{ hz: 100, q: 1.6, db: 3 }, { hz: 210, q: 1.6, db: 3 }],
      keyDecay: 0.5,
      velToBright: 0.6,
      space: 0.2,
      gain: 0.474
    }
  },
  {
    id: "l1-harp",
    name: "\u8C4E\u7434\u611F",
    feel: "\u7D14\u6DE8\u7684\u64A5\u5F26\uFF0C\u6CDB\u97F3\u5C11\u3001\u9918\u97FB\u9577\uFF0C\u9B06\u624B\u5F8C\u9084\u6703\u8F15\u8F15\u97FF\u4E00\u4E0B\u3002",
    portable: P([[1, 0.694], [2, 0.231], [3, 0.074]], 3e-3, 3, 0, 1, 0.254),
    recipe: {
      engine: E,
      gm: 46,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.32, decay: 2.4 }, { ratio: 3, amplitude: 0.1, decay: 1.3 }, { ratio: 4, amplitude: 0.04, decay: 0.7 }], gain: 0.8 },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 2, gain: 0.05, decay: 0.01 }
      ],
      env: { a: 3e-3, d: 4, s: 0, r: 1.1 },
      filter: { type: "lowpass", base: 7, q: 0.5, env: 1, envDecay: 0.05, keytrack: 1 },
      body: [{ hz: 300, q: 0.8, db: 2 }],
      keyDecay: 0.6,
      velToBright: 0.4,
      space: 0.36,
      gain: 0.337
    }
  },
  {
    id: "l1-zither",
    name: "\u7D72\u5F26\u64A5",
    feel: "\u7528\u6307\u7532\u64A5\u7684\u9577\u7434\u611F\uFF1A\u6E05\u8106\u5E36\u9F3B\u97F3\uFF0C\u64A5\u4E0B\u6642\u97F3\u9AD8\u5148\u7565\u9AD8\u518D\u843D\u5B9A\u3002",
    portable: P([[1, 0.362], [2, 0.231], [3, 0.173], [4, 0.115], [5, 0.072], [6, 0.043]], 1e-3, 1.6, 0, 0.3, 0.495),
    recipe: {
      engine: E,
      gm: 107,
      layers: [
        // plucked near the bridge: a flat, bright series whose top dies quickly
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.42, decay: 1.6 }, { ratio: 3, amplitude: 0.34, decay: 0.9 }, { ratio: 4, amplitude: 0.24, decay: 0.55 }, { ratio: 5, amplitude: 0.16, decay: 0.35 }, { ratio: 6, amplitude: 0.1, decay: 0.22 }, { ratio: 8, amplitude: 0.06, decay: 0.12 }], gain: 0.62 },
        // pick click
        { kind: "noise", filter: "highpass", freqRatio: 6, q: 0.8, gain: 0.12, decay: 6e-3 }
      ],
      env: { a: 1e-3, d: 2.2, s: 0, r: 0.3 },
      pitchEnv: { semis: 0.28, decay: 0.07 },
      body: [{ hz: 1400, q: 2, db: 5 }, { hz: 350, q: 1.2, db: 2 }],
      keyDecay: 0.5,
      space: 0.3,
      gain: 0.627
    }
  },
  // ── mallets ──
  {
    id: "l1-marimba",
    name: "\u6DF1\u6728\u7434",
    feel: "\u4E0B\u65B9\u6709\u5171\u9CF4\u7BA1\u7684\u6728\u7434\u611F\uFF1A\u4F4E\u97F3\u98FD\u6EFF\u6709\u300C\u55E1\u300D\u7684\u5C3E\u5DF4\uFF0C\u9AD8\u97F3\u77ED\u800C\u4E7E\u3002",
    portable: P([[1, 0.809], [3.93, 0.152], [10.3, 0.038]], 2e-3, 1.2, 0, 0.3, 0.312),
    recipe: {
      engine: E,
      gm: 12,
      layers: [
        // bar tuned near 1 : 4 : 10, overtones die much faster than the fundamental
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85, decay: 1.4 }, { ratio: 3.93, amplitude: 0.2, decay: 0.18 }, { ratio: 10.3, amplitude: 0.05, decay: 0.04 }], gain: 0.75 },
        // resonator tube: the fundamental builds a little after the strike
        { kind: "partials", partials: [{ ratio: 1, amplitude: 1 }], gain: 0.3, shape: { a: 0.02, d: 1.2, s: 0 } },
        // yarn mallet
        { kind: "noise", filter: "lowpass", freqRatio: 2, q: 0.7, gain: 0.12, decay: 0.012 }
      ],
      env: { a: 2e-3, d: 1.8, s: 0, r: 0.3 },
      keyDecay: 0.8,
      velToBright: 0.4,
      space: 0.2,
      gain: 0.597
    }
  },
  {
    id: "l1-vibes",
    name: "\u6416\u5149\u9435\u7434",
    feel: "\u91D1\u5C6C\u7434\u7247\u52A0\u4E0A\u8F49\u52D5\u7684\u6247\u8449\uFF1A\u9577\u9577\u7684\u9918\u97F3\u4E00\u9583\u4E00\u9583\u5730\u6416\u6643\u3002",
    portable: P([[1, 0.8], [4, 0.14], [10, 0.04]], 2e-3, 3, 0, 0.6, 0.252),
    recipe: {
      engine: E,
      gm: 11,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 4, amplitude: 0.2, decay: 1.1 }, { ratio: 10, amplitude: 0.06, decay: 0.2 }], gain: 0.75 },
        { kind: "noise", filter: "bandpass", freqRatio: 4, q: 2, gain: 0.05, decay: 8e-3 }
      ],
      env: { a: 2e-3, d: 4.5, s: 0, r: 0.6 },
      filter: { type: "lowpass", base: 10, q: 0.5, keytrack: 1 },
      // the motor-driven discs over the resonators
      tremolo: { rate: 5.4, depth: 0.45 },
      keyDecay: 0.4,
      velToBright: 0.5,
      space: 0.3,
      gain: 0.581
    }
  },
  // ── bowed strings ──
  {
    id: "l1-ensemble",
    name: "\u5F26\u6A02\u7FA4",
    feel: "\u4E00\u7FA4\u4EBA\u4E00\u8D77\u62C9\u7684\u5F26\u6A02\uFF1A\u6162\u6162\u9032\u4F86\uFF0C\u6EAB\u6696\u3001\u5BEC\uFF0C\u5E36\u4E00\u9EDE\u677E\u9999\u6469\u64E6\u8072\u3002",
    portable: P([[1, 0.413], [2, 0.231], [3, 0.148], [4, 0.099], [5, 0.066], [6, 0.041]], 0.28, 0.6, 0.85, 0.7, 0.43),
    recipe: {
      engine: E,
      gm: 48,
      layers: [
        // several players, slightly out of tune with each other
        { kind: "wave", wave: "sawtooth", detune: -11, gain: 0.26 },
        { kind: "wave", wave: "sawtooth", detune: 2, gain: 0.26 },
        { kind: "wave", wave: "sawtooth", detune: 13, gain: 0.26 },
        // rosin: scratchy at the start, a little stays
        { kind: "noise", filter: "bandpass", freqRatio: 6, q: 0.8, gain: 0.06, decay: 0.25, floor: 0.3 }
      ],
      env: { a: 0.3, d: 0.6, s: 0.85, r: 0.7 },
      filter: { type: "lowpass", base: 5, q: 0.5, env: 0.4, envDecay: 0.8, keytrack: 0.5 },
      body: [{ hz: 500, q: 1.2, db: 2.5 }, { hz: 2600, q: 1.4, db: 3 }],
      vibrato: { rate: 5.2, depth: 7, delay: 0.35 },
      velToBright: 0.5,
      space: 0.42,
      gain: 0.977
    }
  },
  {
    id: "l1-solo-string",
    name: "\u7368\u594F\u5F26",
    feel: "\u4E00\u628A\u5F26\u6A02\u5668\u7368\u594F\uFF1A\u5F13\u4E00\u62C9\u97F3\u8272\u6162\u6162\u8B8A\u4EAE\uFF0C\u97F3\u9AD8\u7A0D\u5FAE\u6ED1\u4E0A\u4F86\uFF0C\u7136\u5F8C\u63C9\u5F26\u3002",
    portable: P([[1, 0.44], [2, 0.24], [3, 0.16], [4, 0.096], [5, 0.064]], 0.09, 0.4, 0.9, 0.3, 0.416),
    recipe: {
      engine: E,
      gm: 40,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.3 }], gain: 0.38 },
        // upper harmonics bloom as the bow grips the string
        { kind: "wave", wave: "sawtooth", gain: 0.4, shape: { a: 0.12 } },
        { kind: "noise", filter: "bandpass", freqRatio: 3, q: 2, gain: 0.1, decay: 0.12, floor: 0.15 }
      ],
      env: { a: 0.09, d: 0.4, s: 0.9, r: 0.3 },
      filter: { type: "lowpass", base: 7, q: 0.5, keytrack: 0.6 },
      pitchEnv: { semis: -0.25, decay: 0.1 },
      // violin-family body: air resonance, wood resonance, bridge hill
      body: [{ hz: 280, q: 2, db: 3 }, { hz: 520, q: 2, db: 2 }, { hz: 2800, q: 1.2, db: 5 }],
      vibrato: { rate: 5.8, depth: 16, delay: 0.25 },
      velToBright: 0.7,
      space: 0.3,
      gain: 0.485
    }
  },
  {
    id: "l1-pizz",
    name: "\u6307\u64A5\u5F26",
    feel: "\u5F26\u6A02\u5718\u7528\u624B\u6307\u64A5\uFF1A\u77ED\u3001\u5713\u3001\u6709\u6728\u982D\u5473\uFF0C\u597D\u5E7E\u628A\u4E00\u8D77\u6240\u4EE5\u7A0D\u5FAE\u6563\u958B\u3002",
    portable: P([[1, 0.675], [2, 0.234], [3, 0.09]], 2e-3, 0.6, 0, 0.15, 0.461),
    recipe: {
      engine: E,
      gm: 45,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.3, decay: 0.5 }, { ratio: 3, amplitude: 0.12, decay: 0.25 }, { ratio: 4, amplitude: 0.05, decay: 0.12 }], gain: 0.6 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.25, decay: 0.4 }], gain: 0.3, detune: 8 },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 1.4, gain: 0.14, decay: 0.015 }
      ],
      env: { a: 2e-3, d: 0.9, s: 0, r: 0.15 },
      body: [{ hz: 280, q: 1.8, db: 3 }, { hz: 520, q: 1.8, db: 2 }],
      keyDecay: 0.7,
      velToBright: 0.3,
      space: 0.32,
      gain: 0.536
    }
  },
  // ── woodwind ──
  {
    id: "l1-clarinet",
    name: "\u6728\u7C27",
    feel: "\u4F4E\u97F3\u5340\u6EAB\u6696\u3001\u5E36\u7A7A\u5FC3\u611F\u7684\u55AE\u7C27\u6728\u7BA1\uFF1A\u5947\u6578\u6CDB\u97F3\u70BA\u4E3B\uFF0C\u5E7E\u4E4E\u4E0D\u63C9\u97F3\u3002",
    portable: P([[1, 0.469], [3, 0.268], [5, 0.147], [7, 0.08], [9, 0.033]], 0.045, 0.2, 0.85, 0.12, 0.437),
    recipe: {
      engine: E,
      gm: 71,
      layers: [
        // cylindrical bore closed at the reed: odd harmonics strong, even ones weak
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.75 }, { ratio: 2, amplitude: 0.04 }, { ratio: 3, amplitude: 0.45 }, { ratio: 4, amplitude: 0.05 }, { ratio: 5, amplitude: 0.26 }, { ratio: 6, amplitude: 0.04 }, { ratio: 7, amplitude: 0.15 }, { ratio: 9, amplitude: 0.07 }], gain: 0.55 },
        // tongue on reed, then a thin steady breath
        { kind: "noise", filter: "bandpass", freqRatio: 3, q: 2, gain: 0.1, decay: 0.04, floor: 0.25 }
      ],
      env: { a: 0.045, d: 0.2, s: 0.86, r: 0.12 },
      filter: { type: "lowpass", base: 6, q: 0.5, env: 0.8, envDecay: 0.2, keytrack: 0.6 },
      vibrato: { rate: 5, depth: 3, delay: 0.6 },
      velToBright: 0.6,
      space: 0.24,
      gain: 0.635
    }
  },
  {
    id: "l1-double-reed",
    name: "\u96D9\u7C27",
    feel: "\u7D30\u7D30\u7684\u96D9\u7C27\u6728\u7BA1\uFF1A\u9F3B\u97F3\u660E\u986F\u3001\u7A7F\u900F\uFF0C\u5E36\u4E00\u9EDE\u6296\u52D5\u7684\u63C9\u97F3\u3002",
    portable: P([[1, 0.269], [2, 0.239], [3, 0.191], [4, 0.143], [5, 0.095], [6, 0.059]], 0.035, 0.2, 0.85, 0.12, 0.549),
    recipe: {
      engine: E,
      gm: 68,
      layers: [
        // conical bore: the full series
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.45 }, { ratio: 2, amplitude: 0.42 }, { ratio: 3, amplitude: 0.36 }, { ratio: 4, amplitude: 0.28 }, { ratio: 5, amplitude: 0.2 }, { ratio: 6, amplitude: 0.14 }, { ratio: 7, amplitude: 0.1 }, { ratio: 8, amplitude: 0.06 }], gain: 0.5 },
        { kind: "fm", ratio: 2, index: 0.4, indexSustain: 0.5, indexDecay: 0.1, gain: 0.1 },
        { kind: "noise", filter: "bandpass", freqRatio: 4, q: 2.5, gain: 0.05, decay: 0.03, floor: 0.3 }
      ],
      env: { a: 0.035, d: 0.2, s: 0.86, r: 0.12 },
      filter: { type: "lowpass", base: 10, q: 0.5, keytrack: 0.7 },
      pitchEnv: { semis: -0.15, decay: 0.04 },
      // fixed formants: the nasal colour stays put whatever the note
      body: [{ hz: 1100, q: 2.5, db: 7 }, { hz: 2900, q: 3, db: 4 }],
      vibrato: { rate: 5.4, depth: 9, delay: 0.3 },
      velToBright: 0.5,
      space: 0.24,
      gain: 0.547
    }
  },
  // ── brass ──
  {
    id: "l1-horn",
    name: "\u67D4\u865F\u89D2",
    feel: "\u5713\u6F64\u7684\u865F\u89D2\uFF1A\u97F3\u91CF\u6162\u6162\u9F13\u8D77\uFF0C\u9AD8\u6CDB\u97F3\u8DDF\u8457\u9577\u51FA\u4F86\uFF0C\u8072\u97F3\u6EAB\u6696\u4E0D\u523A\u3002",
    portable: P([[1, 0.507], [2, 0.253], [3, 0.13], [4, 0.072], [5, 0.036]], 0.08, 0.5, 0.85, 0.3, 0.385),
    recipe: {
      engine: E,
      gm: 60,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.4 }], gain: 0.55 },
        // brass gets brighter as it gets louder: upper harmonics grow in late
        { kind: "partials", partials: [{ ratio: 3, amplitude: 0.3 }, { ratio: 4, amplitude: 0.2 }, { ratio: 5, amplitude: 0.12 }, { ratio: 6, amplitude: 0.07 }, { ratio: 7, amplitude: 0.04 }], gain: 0.5, shape: { a: 0.16 } },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 1.5, gain: 0.04, decay: 0.05 }
      ],
      env: { a: 0.08, d: 0.5, s: 0.85, r: 0.3 },
      filter: { type: "lowpass", base: 3.5, q: 0.6, keytrack: 0.6 },
      // lips find the note from slightly below
      pitchEnv: { semis: -0.4, decay: 0.06 },
      body: [{ hz: 450, q: 1.4, db: 3 }],
      vibrato: { rate: 4.8, depth: 4, delay: 0.5 },
      velToBright: 0.8,
      space: 0.34,
      gain: 0.489
    }
  },
  {
    id: "l1-brass",
    name: "\u9285\u7BA1\u9F4A\u594F",
    feel: "\u660E\u4EAE\u6709\u529B\u7684\u9285\u7BA1\u9F4A\u594F\uFF1A\u8D77\u97F3\u5E36\u4E00\u8072\u300C\u53ED\u300D\uFF0C\u4E4B\u5F8C\u7A69\u4F4F\uFF0C\u9069\u5408\u77ED\u800C\u6709\u529B\u7684\u53E5\u5B50\u3002",
    portable: P([[1, 0.314], [2, 0.238], [3, 0.176], [4, 0.125], [5, 0.088], [6, 0.056]], 0.03, 0.3, 0.8, 0.2, 0.525),
    recipe: {
      engine: E,
      gm: 61,
      layers: [
        { kind: "wave", wave: "sawtooth", detune: -7, gain: 0.3 },
        { kind: "wave", wave: "sawtooth", detune: 8, gain: 0.3 },
        // the "blat": a bright upper band that flares at the attack and settles
        { kind: "partials", partials: [{ ratio: 4, amplitude: 0.3 }, { ratio: 5, amplitude: 0.25 }, { ratio: 6, amplitude: 0.2 }, { ratio: 8, amplitude: 0.1 }], gain: 0.3, shape: { a: 0.03, d: 0.4, s: 0.4 } }
      ],
      env: { a: 0.03, d: 0.3, s: 0.8, r: 0.2 },
      filter: { type: "lowpass", base: 2.2, q: 1.1, env: 2.5, envDecay: 0.35, keytrack: 0.7 },
      pitchEnv: { semis: -0.3, decay: 0.05 },
      body: [{ hz: 1200, q: 1.5, db: 4 }],
      velToBright: 0.9,
      drive: 0.22,
      space: 0.28,
      gain: 0.482
    }
  },
  // ── synth lead ──
  {
    id: "l1-soft-lead",
    name: "\u67D4\u5149\u4E3B\u594F",
    feel: "\u50CF\u5728\u5531\u6B4C\u7684\u67D4\u548C\u96FB\u5B50\u4E3B\u594F\uFF1A\u5713\u5713\u7684\uFF0C\u97F3\u8272\u6162\u6162\u547C\u5438\uFF0C\u9577\u97F3\u6703\u63C9\u8D77\u4F86\u3002",
    portable: P([[1, 0.776], [2, 0.145], [3, 0.077]], 0.02, 0.3, 0.8, 0.25, 0.301),
    recipe: {
      engine: E,
      gm: 82,
      layers: [
        { kind: "wave", wave: "triangle", gain: 0.55 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.2 }], gain: 0.3, detune: 6 },
        { kind: "wave", wave: "sawtooth", detune: -5, gain: 0.1 }
      ],
      env: { a: 0.02, d: 0.3, s: 0.8, r: 0.25 },
      filter: { type: "lowpass", base: 3, q: 1.5, keytrack: 0.8 },
      filterLfo: { rate: 0.35, depth: 350 },
      vibrato: { rate: 5.5, depth: 12, delay: 0.3 },
      velToBright: 0.5,
      space: 0.3,
      gain: 0.644
    }
  },
  {
    id: "l1-chip",
    name: "\u50CF\u7D20\u65B9\u6CE2",
    feel: "\u8001\u904A\u6232\u6A5F\u7684\u65B9\u6CE2\u4E3B\u594F\uFF1A\u4E7E\u3001\u76F4\u63A5\uFF0C\u8D77\u97F3\u4E00\u500B\u5C0F\u8DF3\u97F3\uFF0C\u9577\u97F3\u5EF6\u9072\u5F8C\u624D\u986B\u52D5\u3002",
    portable: P([[1, 0.6], [3, 0.2], [5, 0.12], [7, 0.08]], 1e-3, 0.12, 0.7, 0.04, 0.456),
    recipe: {
      engine: E,
      gm: 80,
      layers: [
        { kind: "wave", wave: "square", gain: 0.4 },
        // a quiet square an octave up thins the pulse (narrower duty feel)
        { kind: "wave", wave: "square", ratio: 2, gain: 0.14 }
      ],
      env: { a: 1e-3, d: 0.12, s: 0.7, r: 0.04 },
      pitchEnv: { semis: 12, decay: 0.012 },
      vibrato: { rate: 6, depth: 20, delay: 0.3 },
      space: 0.08,
      gain: 0.795
    }
  },
  // ── synth pad ──
  {
    id: "l1-choir",
    name: "\u9060\u65B9\u5408\u5531",
    feel: "\u9060\u8655\u4E00\u7FA4\u4EBA\u5531\u300C\u554A\u300D\u7684\u96FB\u5B50\u5408\u5531\uFF1A\u6BCD\u97F3\u7684\u8272\u5F69\u56FA\u5B9A\u4E0D\u52D5\uFF0C\u6162\u6162\u6D6E\u73FE\u3002",
    portable: P([[1, 0.409], [2, 0.245], [3, 0.18], [4, 0.098], [5, 0.065]], 0.35, 0.8, 0.85, 0.9, 0.426),
    recipe: {
      engine: E,
      gm: 52,
      layers: [
        { kind: "wave", wave: "sawtooth", detune: -8, gain: 0.24 },
        { kind: "wave", wave: "sawtooth", detune: 7, gain: 0.24 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.2 }], gain: 0.3, detune: -2 },
        { kind: "noise", filter: "bandpass", freqRatio: 4, q: 1.5, gain: 0.04 }
      ],
      env: { a: 0.35, d: 0.8, s: 0.85, r: 0.9 },
      filter: { type: "lowpass", base: 5, q: 0.4, keytrack: 0.3 },
      // vowel "ah": three fixed formants
      body: [{ hz: 750, q: 4, db: 9 }, { hz: 1200, q: 5, db: 7 }, { hz: 2600, q: 6, db: 5 }],
      vibrato: { rate: 5, depth: 10, delay: 0.4 },
      space: 0.5,
      gain: 0.962
    }
  },
  {
    id: "l1-sweep-pad",
    name: "\u6D41\u5149\u92EA\u5E95",
    feel: "\u5BEC\u95CA\u7684\u96FB\u5B50\u92EA\u5E95\uFF0C\u4EAE\u5EA6\u50CF\u6F6E\u6C34\u4E00\u6A23\u6162\u6162\u4F86\u56DE\u3002",
    portable: P([[1, 0.5], [2, 0.25], [3, 0.15], [4, 0.08]], 0.6, 1.5, 0.8, 1.8, 0.422),
    recipe: {
      engine: E,
      gm: 95,
      layers: [
        { kind: "wave", wave: "sawtooth", detune: -12, gain: 0.3 },
        { kind: "wave", wave: "sawtooth", detune: 11, gain: 0.3 },
        { kind: "wave", wave: "square", ratio: 0.5, detune: 3, gain: 0.14 }
      ],
      env: { a: 0.6, d: 1.5, s: 0.8, r: 1.8 },
      filter: { type: "lowpass", base: 1.6, q: 3, keytrack: 0.5 },
      filterLfo: { rate: 0.13, depth: 1400 },
      space: 0.55,
      gain: 1.16
    }
  },
  // ── pluck ──
  {
    id: "l1-drop-pluck",
    name: "\u6C34\u6EF4\u64A5",
    feel: "\u77ED\u77ED\u7684\u96FB\u5B50\u64A5\u594F\uFF0C\u50CF\u6C34\u6EF4\u843D\u4E0B\uFF1A\u4E00\u4E0B\u5F88\u4EAE\uFF0C\u99AC\u4E0A\u8B8A\u6697\u3002",
    portable: P([[1, 0.582], [2, 0.242], [3, 0.116], [4, 0.058]], 1e-3, 0.4, 0, 0.18, 0.615),
    recipe: {
      engine: E,
      gm: 98,
      layers: [
        { kind: "wave", wave: "sawtooth", gain: 0.4 },
        { kind: "wave", wave: "triangle", ratio: 2, detune: 4, gain: 0.25 }
      ],
      env: { a: 1e-3, d: 0.45, s: 0, r: 0.2 },
      filter: { type: "lowpass", base: 1.2, q: 5, env: 9, envDecay: 0.12, keytrack: 0.8 },
      pitchEnv: { semis: 0.6, decay: 0.02 },
      keyDecay: 0.3,
      velToBright: 0.6,
      space: 0.32,
      gain: 1.52
    }
  },
  {
    id: "l1-muted-pluck",
    name: "\u60B6\u97F3\u64A5",
    feel: "\u7528\u624B\u638C\u58D3\u4F4F\u5F26\u7684\u60B6\u97F3\u64A5\u594F\uFF1A\u5F88\u77ED\u3001\u5F88\u4E7E\u3001\u6709\u9846\u7C92\uFF0C\u9069\u5408\u7BC0\u594F\u3002",
    portable: P([[1, 0.666], [2, 0.238], [3, 0.095]], 1e-3, 0.2, 0, 0.06, 0.786),
    recipe: {
      engine: E,
      gm: 28,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8, decay: 0.3 }, { ratio: 2, amplitude: 0.35, decay: 0.12 }, { ratio: 3, amplitude: 0.18, decay: 0.07 }, { ratio: 4, amplitude: 0.08, decay: 0.04 }], gain: 0.75 },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 1.2, gain: 0.2, decay: 0.02 }
      ],
      env: { a: 1e-3, d: 0.28, s: 0, r: 0.06 },
      filter: { type: "lowpass", base: 4, q: 1, env: 1.5, envDecay: 0.05, keytrack: 0.8 },
      body: [{ hz: 150, q: 1.4, db: 3 }],
      velToBright: 0.5,
      space: 0.12,
      gain: 1.571
    }
  },
  // ── pitched percussion ──
  {
    id: "l1-kalimba",
    name: "\u62C7\u6307\u7434\u611F",
    feel: "\u62C7\u6307\u64A5\u91D1\u5C6C\u7247\u7684\u5C0F\u7434\uFF1A\u8D77\u97F3\u6709\u4E00\u8072\u9AD8\u9AD8\u7684\u300C\u53EE\u300D\uFF0C\u4E3B\u97F3\u6EAB\u548C\u3001\u6703\u6F38\u6F38\u6D88\u5931\u3002",
    portable: P([[1, 0.85], [6.27, 0.14]], 1e-3, 1.8, 0, 0.4, 0.268),
    recipe: {
      engine: E,
      gm: 108,
      layers: [
        // a tine clamped at one end: overtones at about 6.3× and 17.5×
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85, decay: 2.2 }, { ratio: 6.27, amplitude: 0.25, decay: 0.12 }, { ratio: 17.55, amplitude: 0.06, decay: 0.03 }], gain: 0.8 },
        { kind: "noise", filter: "lowpass", freqRatio: 2, q: 0.8, gain: 0.08, decay: 0.01 }
      ],
      env: { a: 1e-3, d: 2.4, s: 0, r: 0.5 },
      body: [{ hz: 220, q: 1.4, db: 3 }],
      keyDecay: 0.5,
      velToBright: 0.3,
      space: 0.26,
      gain: 0.571
    }
  },
  {
    id: "l1-steel-pan",
    name: "\u92FC\u9F13\u611F",
    feel: "\u6CB9\u6876\u505A\u7684\u92FC\u9F13\u611F\uFF1A\u6572\u4E0B\u53BB\u5F8C\u9AD8\u516B\u5EA6\u7684\u8072\u97F3\u6703\u300C\u7DBB\u958B\u300D\uFF0C\u660E\u4EAE\u53C8\u5713\u3002",
    portable: P([[1, 0.546], [2, 0.273], [3, 0.117], [4, 0.062]], 1e-3, 1.4, 0, 0.35, 0.39),
    recipe: {
      engine: E,
      gm: 114,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8, decay: 1.6 }, { ratio: 3, amplitude: 0.18, decay: 0.3 }, { ratio: 4, amplitude: 0.1, decay: 0.2 }], gain: 0.7 },
        // the tuned octave blooms just after the strike, then fades
        { kind: "partials", partials: [{ ratio: 2, amplitude: 1 }], gain: 0.3, shape: { a: 0.018, d: 0.7, s: 0.2 } },
        { kind: "noise", filter: "bandpass", freqRatio: 3, q: 1.5, gain: 0.08, decay: 0.01 }
      ],
      env: { a: 1e-3, d: 1.8, s: 0, r: 0.4 },
      filter: { type: "lowpass", base: 9, q: 0.6, keytrack: 1 },
      keyDecay: 0.4,
      velToBright: 0.6,
      space: 0.3,
      gain: 0.819
    }
  },
  // ── ambient texture ──
  {
    id: "l1-bowl",
    name: "\u980C\u7F3D",
    feel: "\u88AB\u6469\u64E6\u7684\u91D1\u5C6C\u7F3D\uFF1A\u8072\u97F3\u7DE9\u7DE9\u5347\u8D77\uFF0C\u5E7E\u500B\u4E0D\u548C\u8AE7\u7684\u6CDB\u97F3\u4E00\u8D77\u6162\u6162\u300C\u54C7\u54C7\u300D\u5730\u640F\u52D5\u3002",
    portable: P([[1, 0.6], [2.71, 0.25], [5.15, 0.1], [8.17, 0.04]], 0.6, 5, 0.3, 2.5, 0.346),
    recipe: {
      engine: E,
      gm: 14,
      layers: [
        // bowl modes (inharmonic); every mode is a near-degenerate pair → slow beating
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.71, amplitude: 0.28, decay: 6 }, { ratio: 5.15, amplitude: 0.12, decay: 3 }, { ratio: 8.17, amplitude: 0.05, decay: 1.5 }], gain: 0.45, detune: -4 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2.71, amplitude: 0.28, decay: 6 }, { ratio: 5.15, amplitude: 0.12, decay: 3 }], gain: 0.45, detune: 4 },
        { kind: "noise", filter: "bandpass", freqRatio: 2.71, q: 12, gain: 0.12 }
      ],
      env: { a: 0.6, d: 6, s: 0.3, r: 2.8 },
      space: 0.5,
      gain: 1.022
    }
  },
  {
    id: "l1-tape",
    name: "\u820A\u78C1\u5E36",
    feel: "\u653E\u4E86\u5F88\u591A\u6B21\u7684\u9304\u97F3\u5E36\uFF1A\u97F3\u9AD8\u6162\u6162\u98C4\uFF0C\u9AD8\u97F3\u88AB\u78E8\u6389\uFF0C\u5E95\u4E0B\u6709\u7D30\u7D30\u7684\u5636\u8072\u3002",
    portable: P([[1, 0.666], [2, 0.238], [3, 0.095]], 0.02, 1.6, 0.5, 0.7, 0.279),
    recipe: {
      engine: E,
      gm: 4,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.26, decay: 1.4 }, { ratio: 3, amplitude: 0.12, decay: 0.7 }, { ratio: 5, amplitude: 0.04, decay: 0.3 }], gain: 0.7 },
        { kind: "fm", ratio: 1, index: 0.8, indexSustain: 0.2, indexDecay: 0.6, gain: 0.2 },
        // hiss (tracks the note only loosely: high and wide)
        { kind: "noise", filter: "highpass", freqRatio: 12, q: 0.5, gain: 0.04 }
      ],
      env: { a: 0.02, d: 1.8, s: 0.5, r: 0.8 },
      filter: { type: "lowpass", base: 3, q: 0.4, keytrack: 0.6 },
      // wow (slow pitch drift) and a slow wobble of the worn-out top end
      vibrato: { rate: 0.7, depth: 14, delay: 0 },
      filterLfo: { rate: 0.5, depth: 250 },
      drive: 0.3,
      space: 0.3,
      gain: 0.259
    }
  },
  // ── experimental ──
  {
    id: "l1-bottle",
    name: "\u7A7A\u74F6",
    feel: "\u5C0D\u8457\u74F6\u53E3\u5439\u6C23\uFF1A\u5E7E\u4E4E\u662F\u7D14\u97F3\uFF0C\u5927\u91CF\u7684\u98A8\u8072\u88AB\u74F6\u5B50\u6FFE\u6210\u97F3\u9AD8\uFF0C\u6C23\u606F\u4E00\u8D77\u4E00\u4F0F\u3002",
    portable: P([[1, 0.9], [2, 0.05]], 0.12, 0.3, 0.8, 0.2, 0.281),
    recipe: {
      engine: E,
      gm: 76,
      layers: [
        // Helmholtz resonator: close to a sine
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.9 }, { ratio: 2, amplitude: 0.05 }], gain: 0.5 },
        // turbulence filtered by the bottle's own resonance
        { kind: "noise", filter: "bandpass", freqRatio: 1, q: 25, gain: 2.2 },
        { kind: "noise", filter: "highpass", freqRatio: 3, q: 0.5, gain: 0.05, decay: 0.15, floor: 0.4 }
      ],
      env: { a: 0.12, d: 0.3, s: 0.8, r: 0.2 },
      pitchEnv: { semis: -0.3, decay: 0.12 },
      tremolo: { rate: 3.8, depth: 0.18, delay: 0.4 },
      space: 0.3,
      gain: 0.882
    }
  },
  {
    id: "l1-ring",
    name: "\u932F\u983B\u74B0",
    feel: "\u91D1\u5C6C\u74B0\u4E92\u76F8\u5E72\u64FE\u7684\u96FB\u5B50\u8072\uFF1A\u6CDB\u97F3\u4E0D\u5728\u5E38\u898B\u7684\u4F4D\u7F6E\uFF0C\u8072\u97F3\u4E00\u986B\u4E00\u986B\u5730\u65B7\u7E8C\u3002",
    portable: P([[1, 0.5], [1.37, 0.25], [3.37, 0.166], [4.74, 0.083]], 0.01, 0.8, 0.6, 0.5, 0.376),
    recipe: {
      engine: E,
      gm: 98,
      layers: [
        // steady sidebands at non-integer distances (ring-modulator-like)
        { kind: "fm", ratio: 2.37, index: 1.1, indexSustain: 1, indexDecay: 1, gain: 0.5 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }], gain: 0.3 }
      ],
      env: { a: 0.01, d: 0.8, s: 0.6, r: 0.5 },
      filter: { type: "bandpass", base: 2.5, q: 1.2, keytrack: 0.8 },
      filterLfo: { rate: 0.6, depth: 900 },
      // fast amplitude chop
      tremolo: { rate: 11, depth: 0.65 },
      space: 0.36,
      gain: 1.781
    }
  }
];
var meta = (id, added, m) => ({ id, version: 1, kind: "timbre", added, source: "claude-original", ...m });
var base = (id, m) => meta(id, "base", m);
var lib = (id, m) => meta(id, LIB_VOLUME, m);
var ALL_META = [
  // base (pre-lib-01, unchanged sound; metadata only)
  base("amber", { family: "epiano", styles: ["citypop", "neosoul", "jpop"], moods: ["warm", "tender"], uses: ["main", "background"], character: "familiar", register: [48, 84], role: "any", harmony: "any", note: "FM 1:1 with decaying index + small 7.02 bell partial; velocity opens the filter." }),
  base("wood", { family: "mallet", styles: ["game", "minimalism", "folk"], moods: ["playful", "warm"], uses: ["main", "color"], character: "familiar", register: [55, 91], role: "lead", harmony: "any", note: "Short bar: 1 / 4 / 9.9 partials with fast upper decay, bandpass mallet noise." }),
  base("glass", { family: "percussion", styles: ["ambient", "cinematic", "game"], moods: ["dreamy", "bright"], uses: ["color", "answer"], character: "refined", register: [60, 96], role: "deco", harmony: "any", note: "Free bar / bell modes 1, 2.76, 5.4, 8.93." }),
  base("mist", { family: "pad", styles: ["ambient", "cinematic"], moods: ["dreamy", "calm"], uses: ["background"], character: "refined", register: [48, 84], role: "bg", harmony: "any", note: "Detuned saws, slow attack, late vibrato." }),
  base("whisper", { family: "texture", styles: ["ambient", "experimental", "artpop"], moods: ["tender", "mysterious"], uses: ["color", "experiment"], character: "strange", register: [55, 88], role: "lead", harmony: "free", note: "Narrow pitched-noise band over a near-sine: suited to glides." }),
  base("breath", { family: "woodwind", styles: ["folk", "cinematic", "jpop"], moods: ["calm", "tender"], uses: ["main", "answer"], character: "familiar", register: [60, 96], role: "lead", harmony: "any", note: "Flute-like: near-sine + breath noise, chiff, late vibrato." }),
  base("reed", { family: "woodwind", styles: ["experimental", "artpop", "folk"], moods: ["strange", "nostalgic"], uses: ["main", "contrast"], character: "strange", register: [55, 84], role: "lead", harmony: "any", note: "Invented reed: odd partials, bandpass formant, slow wide vibrato." }),
  base("metal", { family: "experimental", styles: ["experimental", "electronic", "cinematic"], moods: ["dark", "strange"], uses: ["color", "experiment"], character: "bold", register: [43, 84], role: "deco", harmony: "free", note: "Inharmonic partials + FM at \u221A2, driven." }),
  base("gummy", { family: "lead", styles: ["electronic", "game", "funk"], moods: ["playful", "energetic"], uses: ["main", "groove"], character: "bold", register: [48, 84], role: "lead", harmony: "any", note: "Square + saw, resonant filter snap, upward pitch blip." }),
  base("paper", { family: "experimental", styles: ["experimental", "minimalism"], moods: ["strange", "playful"], uses: ["experiment", "groove"], character: "strange", register: [55, 96], role: "deco", harmony: "free", note: "Very narrow noise band at the pitch, short." }),
  base("deep", { family: "bass", styles: ["pop", "rnb", "electronic"], moods: ["dark", "warm"], uses: ["groove", "background"], character: "familiar", register: [28, 60], role: "bass", harmony: "any", note: "Additive low partials + a little saw, lowpass with envelope." }),
  base("felt", { family: "piano", styles: ["ambient", "classical", "jpop", "cinematic"], moods: ["tender", "calm", "nostalgic"], uses: ["background", "main"], character: "refined", register: [36, 96], role: "chords", harmony: "any", note: "Felt piano: soft partials with decays, small detuned unison, hammer noise." }),
  base("velvet", { family: "pad", styles: ["rnb", "neosoul", "ambient"], moods: ["warm", "calm"], uses: ["background"], character: "familiar", register: [43, 84], role: "chords", harmony: "any", note: "Two detuned triangles + a whisper of saw." }),
  base("roundbass", { family: "bass", styles: ["pop", "jpop", "citypop"], moods: ["warm"], uses: ["groove", "background"], character: "familiar", register: [28, 60], role: "bass", harmony: "any", note: "Round additive bass, small thump." }),
  base("lantern", { family: "organ", styles: ["folk", "artpop", "gospel"], moods: ["nostalgic", "warm"], uses: ["background", "main"], character: "refined", register: [48, 84], role: "chords", harmony: "any", note: "Organ-like additive series + a 5.4 glass partial." }),
  // lib-01
  lib("l1-bright-piano", { family: "piano", styles: ["pop", "jpop", "classical", "rock"], moods: ["bright", "hopeful"], uses: ["main", "background"], character: "familiar", register: [36, 96], role: "any", harmony: "any", note: "Stretched partials (stiff string), per-partial decay, 3-cent unison, hammer noise, keyDecay 0.5, soundboard bump 240 Hz." }),
  lib("l1-honky", { family: "piano", styles: ["folk", "rock", "game"], moods: ["nostalgic", "playful"], uses: ["main", "color"], character: "bold", register: [40, 88], role: "any", harmony: "any", note: "Two string sets \xB19\u201310 cents (fast beating), boxy body peaks 180 / 900 Hz." }),
  lib("l1-tine-ep", { family: "epiano", styles: ["neosoul", "rnb", "citypop", "jazz"], moods: ["warm", "dreamy"], uses: ["background", "main"], character: "refined", register: [40, 88], role: "chords", harmony: "any", note: "FM 1:1 body + 14:1 modulator living ~60 ms (tine ping); tremolo 4.6 Hz." }),
  lib("l1-reed-ep", { family: "epiano", styles: ["funk", "rnb", "pop", "rock"], moods: ["warm", "energetic"], uses: ["groove", "main"], character: "bold", register: [40, 84], role: "chords", harmony: "any", note: "Odd-leaning partials, FM bark scaled by velocity, nasal peak 1.2 kHz, light drive." }),
  lib("l1-drawbar", { family: "organ", styles: ["gospel", "jazz", "funk", "rock"], moods: ["warm", "energetic"], uses: ["background", "groove"], character: "familiar", register: [36, 88], role: "chords", harmony: "any", note: "Drawbar footages 16-8-5\u2153-4-2\u2154-2, decaying 3rd-harmonic percussion, key click, rotor as tremolo + vibrato 6.4 Hz." }),
  lib("l1-harmonium", { family: "organ", styles: ["folk", "chamber", "artpop"], moods: ["nostalgic", "melancholy"], uses: ["background", "main"], character: "refined", register: [43, 84], role: "chords", harmony: "any", note: "Free-reed 1/n series, two ranks \xB14\u20135 cents, reed formants 800 / 2500 Hz, bellows swell 0.9 Hz." }),
  lib("l1-upright-bass", { family: "bass", styles: ["jazz", "bossa", "folk", "chamber"], moods: ["warm", "calm"], uses: ["groove", "background"], character: "refined", register: [28, 55], role: "bass", harmony: "any", note: "Pizzicato: thump noise, fast upper decay, sharp onset (+0.25 st), body 110 / 420 Hz." }),
  lib("l1-finger-bass", { family: "bass", styles: ["funk", "citypop", "rnb", "pop"], moods: ["energetic", "warm"], uses: ["groove"], character: "familiar", register: [28, 60], role: "bass", harmony: "any", note: "Additive + velocity-scaled FM growl, mid punch 700 Hz, resonant lowpass with short envelope." }),
  lib("l1-filter-bass", { family: "bass", styles: ["electronic", "funk", "game"], moods: ["energetic", "tense"], uses: ["groove", "contrast"], character: "bold", register: [28, 55], role: "bass", harmony: "any", note: "Saw + square, q 9 lowpass swept by envelope \xD7 velocity, drive 0.4. Loudness depends a lot on velocity." }),
  lib("l1-nylon", { family: "guitar", styles: ["bossa", "folk", "latin", "jpop"], moods: ["warm", "tender"], uses: ["background", "main"], character: "familiar", register: [40, 84], role: "any", harmony: "any", note: "Pluck at ~1/5 length (5th harmonic missing), body air / top modes 100 / 210 Hz, keyDecay 0.5." }),
  lib("l1-harp", { family: "guitar", styles: ["classical", "cinematic", "ambient", "impressionism"], moods: ["dreamy", "elegant"], uses: ["background", "color"], character: "refined", register: [36, 96], role: "any", harmony: "any", note: "Few partials, long ring, undamped release 1.1 s." }),
  lib("l1-zither", { family: "guitar", styles: ["folk", "cinematic", "game"], moods: ["elegant", "mysterious"], uses: ["main", "color"], character: "strange", register: [48, 91], role: "lead", harmony: "any", note: "Near-bridge pluck (flat bright series), pick click, +0.28 st pitch settle, nasal body 1.4 kHz." }),
  lib("l1-marimba", { family: "mallet", styles: ["minimalism", "latin", "game", "cinematic"], moods: ["warm", "calm"], uses: ["main", "loop", "background"], character: "refined", register: [40, 88], role: "any", harmony: "any", note: "Bar 1 : 3.93 : 10.3, resonator fundamental via layer shape (20 ms bloom), strong keyDecay 0.8." }),
  lib("l1-vibes", { family: "mallet", styles: ["jazz", "citypop", "ambient"], moods: ["dreamy", "nostalgic"], uses: ["color", "background"], character: "refined", register: [53, 89], role: "any", harmony: "any", note: "Bars 1 : 4 : 10, long decay, motor tremolo 5.4 Hz depth 0.45." }),
  lib("l1-ensemble", { family: "strings", styles: ["cinematic", "classical", "pop", "jpop"], moods: ["warm", "hopeful"], uses: ["background", "climax"], character: "familiar", register: [36, 91], role: "chords", harmony: "any", note: "Three detuned saws, rosin noise, violin-family body peaks 500 / 2600 Hz, late vibrato." }),
  lib("l1-solo-string", { family: "strings", styles: ["classical", "cinematic", "chamber"], moods: ["melancholy", "tender"], uses: ["main", "climax"], character: "refined", register: [55, 93], role: "lead", harmony: "any", note: "Harmonics bloom (layer shape a 0.12), scoop \u22120.25 st, bow noise, body 280 / 520 / 2800 Hz, vibrato 5.8 Hz 16 c." }),
  lib("l1-pizz", { family: "strings", styles: ["classical", "cinematic", "game"], moods: ["playful", "elegant"], uses: ["groove", "answer", "background"], character: "familiar", register: [40, 84], role: "any", harmony: "any", note: "Short body-dominated decay, two detuned sections, keyDecay 0.7." }),
  lib("l1-clarinet", { family: "woodwind", styles: ["jazz", "chamber", "classical", "folk"], moods: ["warm", "melancholy"], uses: ["main", "answer"], character: "refined", register: [50, 86], role: "lead", harmony: "any", note: "Odd harmonics (closed cylinder), weak evens, tongue noise, almost no vibrato." }),
  lib("l1-double-reed", { family: "woodwind", styles: ["classical", "chamber", "cinematic"], moods: ["lonely", "elegant"], uses: ["main", "question"], character: "refined", register: [58, 91], role: "lead", harmony: "any", note: "Full series (conical), fixed formants 1.1 / 2.9 kHz, vibrato 5.4 Hz." }),
  lib("l1-horn", { family: "brass", styles: ["cinematic", "classical", "chamber"], moods: ["warm", "hopeful"], uses: ["main", "background", "climax"], character: "refined", register: [41, 77], role: "any", harmony: "any", note: "Upper harmonics grow in (layer shape a 0.16), lip scoop \u22120.4 st, formant 450 Hz." }),
  lib("l1-brass", { family: "brass", styles: ["funk", "pop", "cinematic", "latin"], moods: ["energetic", "bright"], uses: ["climax", "groove", "contrast"], character: "bold", register: [48, 84], role: "any", harmony: "any", note: 'Detuned saws + attack "blat" band (shape a 0.03 d 0.4 s 0.4), formant 1.2 kHz, velocity \u2192 brightness 0.9.' }),
  lib("l1-soft-lead", { family: "lead", styles: ["electronic", "jpop", "game", "artpop"], moods: ["tender", "dreamy"], uses: ["main"], character: "familiar", register: [55, 91], role: "lead", harmony: "any", note: "Triangle + sine pair, slow filter LFO 0.35 Hz, vocal-rate vibrato." }),
  lib("l1-chip", { family: "lead", styles: ["game", "electronic"], moods: ["playful", "energetic"], uses: ["main", "groove"], character: "bold", register: [55, 96], role: "lead", harmony: "any", note: "Squares (1\xD7 + quiet 2\xD7), +12 st 12 ms blip, delayed wide vibrato, dry." }),
  lib("l1-choir", { family: "pad", styles: ["cinematic", "ambient", "gospel"], moods: ["calm", "hopeful", "dreamy"], uses: ["background", "climax"], character: "refined", register: [48, 84], role: "chords", harmony: "any", note: 'Detuned saws through fixed "ah" formants 750 / 1200 / 2600 Hz.' }),
  lib("l1-sweep-pad", { family: "pad", styles: ["electronic", "ambient", "cinematic"], moods: ["dreamy", "mysterious"], uses: ["background", "transition"], character: "bold", register: [40, 84], role: "bg", harmony: "any", note: "Detuned saws + sub square, q 3 lowpass swept by 0.13 Hz LFO (\xB114 semitones)." }),
  lib("l1-drop-pluck", { family: "pluck", styles: ["electronic", "jpop", "game"], moods: ["bright", "playful"], uses: ["groove", "loop", "color"], character: "familiar", register: [52, 91], role: "any", harmony: "any", note: "Saw + octave triangle, q 5 lowpass with big fast envelope, tiny downward pitch drop." }),
  lib("l1-muted-pluck", { family: "pluck", styles: ["funk", "rock", "citypop"], moods: ["energetic", "playful"], uses: ["groove", "loop"], character: "familiar", register: [40, 79], role: "any", harmony: "any", note: "Very short partial decays, thump, body 150 Hz." }),
  lib("l1-kalimba", { family: "percussion", styles: ["folk", "ambient", "game", "minimalism"], moods: ["tender", "playful"], uses: ["color", "loop", "main"], character: "familiar", register: [55, 91], role: "any", harmony: "any", note: "Clamped tine: 1, 6.27, 17.55; box resonance 220 Hz." }),
  lib("l1-steel-pan", { family: "percussion", styles: ["latin", "pop", "game"], moods: ["bright", "playful"], uses: ["main", "color"], character: "bold", register: [55, 88], role: "lead", harmony: "any", note: "Harmonically tuned 1/2/3/4 with a blooming octave (layer shape a 18 ms)." }),
  lib("l1-bowl", { family: "texture", styles: ["ambient", "experimental", "minimalism"], moods: ["calm", "mysterious"], uses: ["background", "color", "opening"], character: "strange", register: [43, 76], role: "bg", harmony: "free", note: "Bowl modes 1 / 2.71 / 5.15 / 8.17 in \xB14-cent pairs (slow beating), resonant noise at mode 2." }),
  lib("l1-tape", { family: "texture", styles: ["ambient", "artpop", "experimental"], moods: ["nostalgic", "lonely"], uses: ["background", "color"], character: "strange", register: [43, 84], role: "any", harmony: "any", note: "Wow 0.7 Hz 14 c, rolled-off top with 0.5 Hz filter wobble, hiss, saturation." }),
  lib("l1-bottle", { family: "experimental", styles: ["experimental", "folk", "ambient"], moods: ["strange", "calm"], uses: ["color", "experiment"], character: "strange", register: [55, 84], role: "lead", harmony: "any", note: "Near-sine + q 25 resonant noise at the pitch, breath tremolo 3.8 Hz. Loudness swings with pitch (narrow noise band)." }),
  lib("l1-ring", { family: "experimental", styles: ["experimental", "electronic"], moods: ["strange", "tense"], uses: ["experiment", "contrast"], character: "strange", register: [48, 84], role: "deco", harmony: "free", note: "Constant FM at 2.37 (inharmonic sidebands), bandpass with LFO, 11 Hz amplitude chop." })
];
var TIMBRE_META = Object.fromEntries(ALL_META.map((m) => [m.id, m]));

// ../claude/01-melody-paint/src/audio/patches.ts
var P2 = (partials, attackSec, decaySec, sustain, releaseSec, gain) => ({
  partials: partials.map(([ratio, amplitude]) => ({ ratio, amplitude })),
  attackSec,
  decaySec,
  sustain,
  releaseSec,
  gain
});
var BASE_TIMBRES = [
  {
    id: "amber",
    name: "\u7425\u73C0\u7434",
    feel: "\u6EAB\u548C\u3001\u6709\u5F48\u6027\u7684\u96FB\u92FC\u7434\u611F\uFF0C\u8D8A\u7528\u529B\u8D8A\u4EAE\u3002",
    portable: P2([[1, 0.6], [2, 0.22], [3, 0.08], [4, 0.04]], 5e-3, 1.2, 0.32, 0.4, 0.36),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 4,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.7 }, { ratio: 2, amplitude: 0.16 }, { ratio: 4, amplitude: 0.04 }], gain: 0.55 },
        { kind: "fm", ratio: 1, index: 2.4, indexSustain: 0.3, indexDecay: 0.8, gain: 0.38 },
        { kind: "partials", partials: [{ ratio: 7.02, amplitude: 1, decay: 0.09 }], gain: 0.05 }
      ],
      env: { a: 4e-3, d: 1.6, s: 0.34, r: 0.45 },
      filter: { type: "lowpass", base: 7, q: 0.6, env: 2.2, envDecay: 0.45, keytrack: 1 },
      velToBright: 0.6,
      space: 0.18,
      gain: 0.57
    }
  },
  {
    id: "wood",
    name: "\u6EAB\u6728",
    feel: "\u4E7E\u6DE8\u6EAB\u6696\u7684\u6572\u64CA\uFF0C\u77ED\u800C\u5713\u3002",
    portable: P2([[1, 0.75], [4, 0.15], [9.9, 0.05]], 2e-3, 0.5, 0.02, 0.22, 0.46),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 12,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 4, amplitude: 0.22, decay: 0.09 }, { ratio: 9.9, amplitude: 0.08, decay: 0.03 }], gain: 0.8 },
        { kind: "noise", filter: "bandpass", freqRatio: 3, q: 2.2, gain: 0.22, decay: 0.018 }
      ],
      env: { a: 2e-3, d: 0.6, s: 0, r: 0.25 },
      filter: { type: "lowpass", base: 6, q: 0.7, env: 3, envDecay: 0.12, keytrack: 1 },
      velToBright: 0.5,
      space: 0.14,
      gain: 0.68
    }
  },
  {
    id: "glass",
    name: "\u73BB\u7483\u5FAE\u5149",
    feel: "\u6E05\u900F\u7684\u9418\u8072\uFF0C\u5E36\u7D30\u5C0F\u7684\u91D1\u5C6C\u6CDB\u97F3\u3002",
    portable: P2([[1, 0.55], [2.76, 0.22], [5.4, 0.1], [8.93, 0.05]], 2e-3, 1.8, 0, 0.7, 0.36),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 14,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.55 }, { ratio: 2.76, amplitude: 0.25, decay: 0.9 }, { ratio: 5.4, amplitude: 0.12, decay: 0.4 }, { ratio: 8.93, amplitude: 0.06, decay: 0.18 }], gain: 0.8 },
        { kind: "fm", ratio: 3.5, index: 0.7, indexSustain: 0, indexDecay: 0.3, gain: 0.16 }
      ],
      env: { a: 2e-3, d: 2.4, s: 0, r: 0.9 },
      space: 0.32,
      gain: 0.52
    }
  },
  {
    id: "mist",
    name: "\u6708\u9727",
    feel: "\u7DE9\u6162\u6D6E\u73FE\u3001\u6709\u7A7A\u6C23\u611F\u7684\u9577\u97F3\u3002",
    portable: P2([[1, 0.45], [2, 0.2], [3, 0.12], [4, 0.07], [5, 0.04]], 0.8, 1.2, 0.8, 1.5, 0.62),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 89,
      layers: [
        { kind: "wave", wave: "sawtooth", detune: -9, gain: 0.3 },
        { kind: "wave", wave: "sawtooth", detune: 8, gain: 0.3 },
        { kind: "wave", wave: "triangle", ratio: 2, detune: 3, gain: 0.18 }
      ],
      env: { a: 0.9, d: 1.5, s: 0.8, r: 1.6 },
      filter: { type: "lowpass", base: 2.4, q: 0.9, env: 0.7, envDecay: 1.4, keytrack: 0.6 },
      vibrato: { rate: 4.6, depth: 6, delay: 0.6 },
      space: 0.5,
      gain: 1.2
    }
  },
  {
    id: "whisper",
    name: "\u4F4E\u8A9E",
    feel: "\u8CBC\u8FD1\u8033\u908A\u7684\u6C23\u8072\uFF0C\u7D30\u7D30\u986B\u52D5\uFF0C\u9069\u5408\u6ED1\u97F3\u3002",
    portable: P2([[1, 0.8], [2, 0.12], [3, 0.04]], 0.07, 0.3, 0.82, 0.32, 0.29),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 75,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.1 }, { ratio: 3, amplitude: 0.03 }], gain: 0.62 },
        { kind: "noise", filter: "bandpass", freqRatio: 1, q: 9, gain: 0.9 },
        { kind: "noise", filter: "highpass", freqRatio: 5, q: 0.5, gain: 0.05 }
      ],
      env: { a: 0.08, d: 0.3, s: 0.85, r: 0.35 },
      vibrato: { rate: 5.2, depth: 14, delay: 0.25 },
      space: 0.28,
      gain: 0.63
    }
  },
  {
    id: "breath",
    name: "\u7AF9\u606F",
    feel: "\u6709\u6C23\u606F\u7684\u6728\u7BA1\u611F\uFF0C\u4E7E\u6DE8\u800C\u6301\u7E8C\u3002",
    portable: P2([[1, 0.84], [2, 0.1], [3, 0.05]], 0.05, 0.2, 0.8, 0.22, 0.29),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 73,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.88 }, { ratio: 2, amplitude: 0.14 }, { ratio: 3, amplitude: 0.06 }], gain: 0.8 },
        { kind: "noise", filter: "bandpass", freqRatio: 1, q: 3, gain: 0.16 },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 1.5, gain: 0.08, decay: 0.06, floor: 0.2 }
      ],
      env: { a: 0.06, d: 0.2, s: 0.8, r: 0.25 },
      filter: { type: "lowpass", base: 6, q: 0.5, keytrack: 1 },
      pitchEnv: { semis: -0.35, decay: 0.05 },
      vibrato: { rate: 5, depth: 9, delay: 0.35 },
      space: 0.25,
      gain: 0.49
    }
  },
  {
    id: "reed",
    name: "\u5922\u4E2D\u7C27",
    feel: "\u4E0D\u5B58\u5728\u7684\u7C27\u7247\u6A02\u5668\uFF1A\u6416\u6643\u7684\u97F3\u9AD8\u3001\u9F3B\u97F3\u822C\u7684\u5171\u9CF4\u3002",
    portable: P2([[1, 0.5], [3, 0.28], [5, 0.14], [7, 0.07]], 0.15, 0.5, 0.72, 0.55, 0.38),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 68,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 3, amplitude: 0.35 }, { ratio: 5, amplitude: 0.2 }, { ratio: 7, amplitude: 0.12 }, { ratio: 9, amplitude: 0.06 }], gain: 0.7, detune: -4 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.5 }, { ratio: 2, amplitude: 0.3 }], gain: 0.25, detune: 6 },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 3, gain: 0.12 }
      ],
      env: { a: 0.18, d: 0.5, s: 0.75, r: 0.6 },
      filter: { type: "bandpass", base: 3, q: 1.4, env: 1.6, envDecay: 0.5, keytrack: 0.4 },
      pitchEnv: { semis: -0.7, decay: 0.12 },
      vibrato: { rate: 3.1, depth: 24, delay: 0.4 },
      space: 0.4,
      gain: 1.35
    }
  },
  {
    id: "metal",
    name: "\u9ED1\u8272\u91D1\u5C6C",
    feel: "\u51B7\u786C\u3001\u4E0D\u5C0B\u5E38\u7684\u5171\u9CF4\uFF0C\u5C3E\u97F3\u5F88\u9577\u3002",
    portable: P2([[1, 0.45], [2.32, 0.25], [4.25, 0.15], [6.63, 0.08]], 3e-3, 2.5, 0.08, 1.2, 0.34),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 11,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.45 }, { ratio: 2.32, amplitude: 0.3, decay: 1.6 }, { ratio: 4.25, amplitude: 0.2, decay: 0.9 }, { ratio: 6.63, amplitude: 0.12, decay: 0.5 }, { ratio: 9.38, amplitude: 0.06, decay: 0.25 }], gain: 0.7 },
        { kind: "fm", ratio: 1.414, index: 3, indexSustain: 0.2, indexDecay: 1.2, gain: 0.3 }
      ],
      env: { a: 3e-3, d: 3, s: 0.1, r: 1.4 },
      filter: { type: "lowpass", base: 10, q: 1.1, keytrack: 1 },
      drive: 0.35,
      space: 0.35,
      gain: 0.31
    }
  },
  {
    id: "gummy",
    name: "\u6A61\u76AE\u7CD6",
    feel: "\u5F48\u8DF3\u3001\u6703\u8B8A\u5F62\u7684\u96FB\u5B50\u97F3\u3002",
    portable: P2([[1, 0.5], [2, 0.08], [3, 0.2], [5, 0.1], [7, 0.05]], 5e-3, 0.3, 0.45, 0.2, 0.57),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 81,
      layers: [
        { kind: "wave", wave: "square", gain: 0.42 },
        { kind: "wave", wave: "sawtooth", detune: 7, gain: 0.25 }
      ],
      env: { a: 5e-3, d: 0.35, s: 0.45, r: 0.2 },
      filter: { type: "lowpass", base: 1.4, q: 6, env: 7, envDecay: 0.18, keytrack: 0.7 },
      pitchEnv: { semis: 4, decay: 0.05 },
      drive: 0.45,
      space: 0.1,
      gain: 0.35
    }
  },
  {
    id: "paper",
    name: "\u7D19\u4E0A\u9846\u7C92",
    feel: "\u77ED\u4FC3\u3001\u7C97\u7CD9\u7684\u6469\u64E6\u8072\uFF0C\u50CF\u925B\u7B46\u522E\u904E\u7D19\u3002",
    portable: P2([[1, 0.5], [3.1, 0.23], [5.7, 0.15], [11.3, 0.09]], 2e-3, 0.22, 0, 0.08, 1),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 115,
      layers: [
        { kind: "noise", filter: "bandpass", freqRatio: 1, q: 16, gain: 6 },
        { kind: "noise", filter: "highpass", freqRatio: 6, q: 0.7, gain: 0.12, decay: 0.03 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.3 }], gain: 0.3 }
      ],
      env: { a: 2e-3, d: 0.2, s: 0, r: 0.08 },
      space: 0.2,
      gain: 3.1
    }
  },
  {
    id: "deep",
    name: "\u6DF1\u6D77",
    feel: "\u4F4E\u6C89\u6709\u91CD\u91CF\uFF0C\u4F46\u6BCF\u500B\u97F3\u90FD\u6E05\u695A\u3002",
    portable: P2([[1, 0.64], [2, 0.22], [3, 0.09], [4, 0.04]], 0.02, 0.7, 0.65, 0.45, 0.33),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 38,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.8 }, { ratio: 2, amplitude: 0.3 }, { ratio: 3, amplitude: 0.12 }, { ratio: 5, amplitude: 0.05 }], gain: 0.75 },
        { kind: "wave", wave: "sawtooth", gain: 0.12 }
      ],
      env: { a: 0.02, d: 0.8, s: 0.7, r: 0.5 },
      filter: { type: "lowpass", base: 3, q: 1.2, env: 2, envDecay: 0.6, keytrack: 0.4 },
      drive: 0.2,
      space: 0.2,
      gain: 0.29
    }
  }
];
var TIMBRES = [...BASE_TIMBRES, ...LIB01_TIMBRES];
var HARMONY_TIMBRES = [
  {
    id: "felt",
    name: "\u6C08\u6BEF\u7434",
    feel: "\u84CB\u8457\u6BDB\u6C08\u7684\u92FC\u7434\uFF1A\u67D4\u8EDF\u3001\u5713\u6F64\uFF0C\u548C\u5F26\u758A\u8D77\u4F86\u4E0D\u523A\u8033\u3002",
    portable: P2([[1, 0.62], [2, 0.24], [3, 0.08], [4, 0.04]], 6e-3, 2, 0.2, 0.6, 0.34),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 0,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.72 }, { ratio: 2, amplitude: 0.22, decay: 1.4 }, { ratio: 3, amplitude: 0.07, decay: 0.7 }, { ratio: 4.01, amplitude: 0.03, decay: 0.35 }], gain: 0.78 },
        { kind: "partials", partials: [{ ratio: 1, amplitude: 1 }], gain: 0.16, detune: 4 },
        { kind: "noise", filter: "bandpass", freqRatio: 2, q: 1.5, gain: 0.05, decay: 0.03 }
      ],
      env: { a: 6e-3, d: 2.6, s: 0.16, r: 0.65 },
      filter: { type: "lowpass", base: 4, q: 0.5, env: 2, envDecay: 0.5, keytrack: 1 },
      velToBright: 0.5,
      space: 0.26,
      gain: 0.5
    }
  },
  {
    id: "velvet",
    name: "\u7D72\u7D68",
    feel: "\u6EAB\u6696\u7684\u6301\u7E8C\u97F3\uFF0C\u50CF\u4E00\u5C64\u67D4\u8EDF\u7684\u5E03\u92EA\u5728\u4E0B\u9762\u3002",
    portable: P2([[1, 0.6], [2, 0.22], [3, 0.1], [4, 0.05]], 0.35, 1, 0.75, 1.1, 0.4),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 89,
      layers: [
        { kind: "wave", wave: "triangle", detune: -6, gain: 0.42 },
        { kind: "wave", wave: "triangle", detune: 6, gain: 0.42 },
        { kind: "wave", wave: "sawtooth", ratio: 1, detune: 2, gain: 0.08 }
      ],
      env: { a: 0.35, d: 1.2, s: 0.78, r: 1.2 },
      filter: { type: "lowpass", base: 3, q: 0.7, env: 0.6, envDecay: 1.2, keytrack: 0.7 },
      vibrato: { rate: 4.2, depth: 3, delay: 0.8 },
      space: 0.42,
      gain: 0.73
    }
  },
  {
    id: "roundbass",
    name: "\u5713\u6728\u4F4E\u97F3",
    feel: "\u5713\u6F64\u6709\u91CD\u91CF\u7684\u4F4E\u97F3\uFF0C\u4E0D\u6436\u4E0A\u9762\u7684\u8072\u97F3\u3002",
    portable: P2([[1, 0.78], [2, 0.16], [3, 0.05]], 0.012, 0.9, 0.55, 0.3, 0.42),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 33,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.85 }, { ratio: 2, amplitude: 0.2, decay: 0.5 }, { ratio: 3, amplitude: 0.06, decay: 0.2 }], gain: 0.85 },
        { kind: "wave", wave: "triangle", gain: 0.18 },
        { kind: "noise", filter: "lowpass", freqRatio: 4, q: 0.7, gain: 0.04, decay: 0.02 }
      ],
      env: { a: 0.01, d: 1, s: 0.58, r: 0.32 },
      filter: { type: "lowpass", base: 2.6, q: 0.8, env: 1.6, envDecay: 0.25, keytrack: 0.3 },
      drive: 0.08,
      space: 0.1,
      gain: 0.48
    }
  },
  {
    id: "lantern",
    name: "\u7D19\u71C8\u7C60",
    feel: "\u672C\u8ECC\u81EA\u5275\uFF1A\u50CF\u98A8\u7434\uFF0C\u53C8\u5E36\u4E00\u9EDE\u73BB\u7483\u7684\u4EAE\u5149\uFF0C\u5728\u7A7A\u6C23\u88E1\u8F15\u8F15\u6643\u3002",
    portable: P2([[1, 0.5], [2, 0.26], [3, 0.12], [4, 0.08], [6, 0.04]], 0.04, 0.8, 0.7, 0.5, 0.3),
    recipe: {
      engine: RECIPE_ENGINE,
      gm: 16,
      layers: [
        { kind: "partials", partials: [{ ratio: 1, amplitude: 0.6 }, { ratio: 2, amplitude: 0.3 }, { ratio: 3, amplitude: 0.14 }, { ratio: 4, amplitude: 0.08 }, { ratio: 6, amplitude: 0.04 }], gain: 0.62 },
        { kind: "partials", partials: [{ ratio: 5.4, amplitude: 1, decay: 0.5 }], gain: 0.05 },
        { kind: "noise", filter: "bandpass", freqRatio: 1, q: 6, gain: 0.12 }
      ],
      env: { a: 0.04, d: 0.9, s: 0.72, r: 0.55 },
      filter: { type: "lowpass", base: 5, q: 0.6, keytrack: 0.8 },
      vibrato: { rate: 5.6, depth: 4, delay: 0.3 },
      space: 0.34,
      gain: 0.74
    }
  }
];
var timbreById = (id) => TIMBRES.find((t) => t.id === id) ?? HARMONY_TIMBRES.find((t) => t.id === id);
function patchFromTimbre(t, id = `cw-${t.id}`) {
  return {
    id,
    name: t.name,
    portable: structuredClone(t.portable),
    extensions: { [EXT]: { timbre: t.id, recipe: structuredClone(t.recipe) } }
  };
}
function recipeOf(p) {
  const ext = p.extensions?.[EXT];
  if (ext?.recipe && ext.recipe.engine === RECIPE_ENGINE && Array.isArray(ext.recipe.layers)) return ext.recipe;
  return null;
}

// ../claude/01-melody-paint/src/audio/schedule.ts
var MIN_ATTACK = 2e-3;
var MIN_RELEASE = 4e-3;
function adsrAt(t, a, d, s) {
  if (t < 0) return 0;
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  return s;
}
var portableEnv = (p) => ({ a: p.attackSec, d: p.decaySec, s: p.sustain, r: p.releaseSec });

// ../claude/01-melody-paint/src/audio/voice.ts
function createGraph(ctx, masterGain) {
  const master = ctx.createGain();
  master.gain.value = masterGain;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 3e-3;
  limiter.release.value = 0.2;
  const input = ctx.createGain();
  input.connect(master);
  master.connect(limiter);
  limiter.connect(ctx.destination);
  const reverbIn = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.buffer = makeImpulse(ctx, 2.4, 20251128);
  const wet = ctx.createGain();
  wet.gain.value = 0.85;
  reverbIn.connect(conv).connect(wet).connect(master);
  return { ctx, input, master, out: limiter, wet, reverbIn, noise: makeNoise(ctx, 2, 7), waves: /* @__PURE__ */ new Map() };
}
function makeImpulse(ctx, sec, seed) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * sec);
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const rng = makeRng(seed + c * 101);
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 3.1) * (t < 0.012 ? t / 0.012 : 1);
      const w = rng.next() * 2 - 1;
      const k = 0.35 + 0.5 * Math.exp(-t * 2);
      lp += (w - lp) * k;
      d[i] = lp * env * 0.6;
    }
  }
  return buf;
}
function makeNoise(ctx, sec, seed) {
  const len = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const rng = makeRng(seed);
  for (let i = 0; i < len; i++) d[i] = rng.next() * 2 - 1;
  return buf;
}
var driveCurves = /* @__PURE__ */ new Map();
function driveCurve(amount) {
  const k = Math.round((1 + amount * 8) * 100) / 100;
  let c = driveCurves.get(k);
  if (!c) {
    c = new Float32Array(new ArrayBuffer(1024 * 4));
    const norm = Math.tanh(k);
    for (let i = 0; i < 1024; i++) {
      const x = i / 1023 * 2 - 1;
      c[i] = Math.tanh(k * x) / norm;
    }
    driveCurves.set(k, c);
  }
  return c;
}
var toneActive = (t) => !!t && (Math.abs(t.bright) > 1e-3 || Math.abs(t.attack) > 1e-3 || Math.abs(t.release) > 1e-3);
function toneEnv(e, t) {
  if (!toneActive(t)) return e;
  const at = Math.max(-1, Math.min(1, t.attack));
  const rl = Math.max(-1, Math.min(1, t.release));
  return { ...e, a: e.a * 2 ** (at * 2.6) + Math.max(0, at) * 0.04, r: e.r * 2 ** (rl * 1.6) };
}
function scheduleEnv(param, on, hold, e, peak) {
  const a = Math.max(MIN_ATTACK, e.a);
  const r = Math.max(MIN_RELEASE, e.r);
  param.setValueAtTime(0, on);
  if (hold === null) {
    param.linearRampToValueAtTime(peak, on + a);
    param.linearRampToValueAtTime(peak * e.s, on + a + Math.max(1e-3, e.d));
    return Infinity;
  }
  const off = on + hold;
  if (hold <= a) {
    param.linearRampToValueAtTime(peak * adsrAt(hold, a, e.d, e.s), off);
  } else {
    param.linearRampToValueAtTime(peak, on + a);
    if (hold <= a + e.d) {
      param.linearRampToValueAtTime(peak * adsrAt(hold, a, e.d, e.s), off);
    } else {
      param.linearRampToValueAtTime(peak * e.s, on + a + Math.max(1e-3, e.d));
      param.setValueAtTime(peak * e.s, off);
    }
  }
  param.linearRampToValueAtTime(0, off + r);
  return off + r;
}
var highAtten = (pitch) => pitch > 84 ? 2 ** (-(pitch - 84) / 24) : 1;
function buildVoice(g, patch, spec, dest, portableOnly, sendDest = g.reverbIn) {
  const ctx = g.ctx;
  const recipe = portableOnly ? null : recipeOf(patch);
  const on = Math.max(spec.on, ctx.currentTime);
  const sources = [];
  const nodes = [];
  const track = (n) => {
    nodes.push(n);
    return n;
  };
  const nyq = ctx.sampleRate / 2;
  const baseHz = pitchToHz(spec.pitch);
  let maxCents = 0;
  for (const [, c] of spec.curve) maxCents = Math.max(maxCents, c);
  const det = track(ctx.createConstantSource());
  det.offset.setValueAtTime(spec.curve.length ? spec.curve[0][1] : 0, on);
  for (const [t, c] of spec.curve) det.offset.linearRampToValueAtTime(c, on + t);
  sources.push(det);
  const pitchTargets = [];
  const kt = [];
  const connectPitch = (param, amount = 1) => {
    if (amount === 1) {
      det.connect(param);
      pitchTargets.push(param);
      return;
    }
    const gn = track(ctx.createGain());
    gn.gain.value = amount;
    det.connect(gn).connect(param);
    kt.push(gn);
  };
  const sum = track(ctx.createGain());
  const env = track(ctx.createGain());
  let tilt = null;
  if (toneActive(spec.tone) && Math.abs(spec.tone.bright) > 1e-3) {
    tilt = track(ctx.createBiquadFilter());
    tilt.type = "highshelf";
    tilt.frequency.value = 2200;
    tilt.gain.value = Math.max(-1, Math.min(1, spec.tone.bright)) * 9;
    tilt.connect(env);
  }
  const intoEnv = tilt ?? env;
  const out = track(ctx.createGain());
  const killer = track(ctx.createGain());
  killer.gain.value = 1;
  let envShape;
  let outGain;
  let effMax = spec.pitch + maxCents / 100;
  if (!recipe) {
    const pp = patch.portable;
    for (const h of pp.partials) {
      if (baseHz * h.ratio * 2 ** (maxCents / 1200) >= nyq || h.amplitude <= 0) continue;
      const o = track(ctx.createOscillator());
      o.type = "sine";
      o.frequency.value = baseHz * h.ratio;
      connectPitch(o.detune);
      const gn = track(ctx.createGain());
      gn.gain.value = h.amplitude;
      o.connect(gn).connect(sum);
      sources.push(o);
    }
    envShape = portableEnv(pp);
    outGain = spec.velocity * spec.gain * pp.gain;
    sum.connect(intoEnv);
  } else {
    const r = recipe;
    let pe = null;
    if (r.pitchEnv) {
      pe = track(ctx.createConstantSource());
      pe.offset.setValueAtTime(r.pitchEnv.semis * 100, on);
      pe.offset.setTargetAtTime(0, on, Math.max(5e-3, r.pitchEnv.decay / 3));
      sources.push(pe);
      if (r.pitchEnv.semis > 0) effMax += r.pitchEnv.semis;
    }
    let vib = null;
    let vibGain = null;
    if (r.vibrato) {
      vib = track(ctx.createOscillator());
      vib.frequency.value = r.vibrato.rate;
      vibGain = track(ctx.createGain());
      vibGain.gain.setValueAtTime(0, on);
      vibGain.gain.setValueAtTime(0, on + r.vibrato.delay);
      vibGain.gain.linearRampToValueAtTime(r.vibrato.depth, on + r.vibrato.delay + 0.5);
      vib.connect(vibGain);
      sources.push(vib);
    }
    const pitchAll = (param, amount = 1) => {
      connectPitch(param, amount);
      if (pe) {
        if (amount === 1) pe.connect(param);
        else {
          const gn = track(ctx.createGain());
          gn.gain.value = amount;
          pe.connect(gn).connect(param);
        }
      }
      if (vibGain && amount === 1) vibGain.connect(param);
    };
    const v = spec.velocity;
    const bright = 1 - (r.velToBright ?? 0) + (r.velToBright ?? 0) * v;
    const dScale = r.keyDecay ? Math.min(3, Math.max(0.25, 2 ** (-r.keyDecay * (spec.pitch - 60) / 12))) : 1;
    for (const L of r.layers) buildLayer(g, L, baseHz, maxCents, on, spec.hold, v, sum, pitchAll, sources, track, dScale);
    let chain = sum;
    if (r.filter) {
      const f = track(ctx.createBiquadFilter());
      f.type = r.filter.type;
      f.Q.value = r.filter.q;
      const k = r.filter.keytrack ?? 1;
      const ref = 440 * (baseHz / 440) ** k;
      const cut = Math.min(18e3, Math.max(40, r.filter.base * ref * (0.55 + 0.45 * bright)));
      const peak = Math.min(18e3, cut * (1 + (r.filter.env ?? 0) * bright));
      f.frequency.setValueAtTime(peak, on);
      if (r.filter.env) f.frequency.setTargetAtTime(cut, on + 4e-3, Math.max(0.01, (r.filter.envDecay ?? 0.3) / 3));
      pitchAll(f.detune, k);
      if (r.filterLfo) {
        const lfo = track(ctx.createOscillator());
        lfo.frequency.value = r.filterLfo.rate;
        const lg = track(ctx.createGain());
        const dl = r.filterLfo.delay ?? 0;
        lg.gain.setValueAtTime(dl > 0 ? 0 : r.filterLfo.depth, on);
        if (dl > 0) {
          lg.gain.setValueAtTime(0, on + dl);
          lg.gain.linearRampToValueAtTime(r.filterLfo.depth, on + dl + 0.6);
        }
        lfo.connect(lg).connect(f.detune);
        sources.push(lfo);
      }
      chain.connect(f);
      chain = f;
    }
    if (r.body) {
      for (const b of r.body) {
        if (b.hz >= nyq * 0.9) continue;
        const bf = track(ctx.createBiquadFilter());
        bf.type = "peaking";
        bf.frequency.value = b.hz;
        bf.Q.value = b.q;
        bf.gain.value = b.db;
        chain.connect(bf);
        chain = bf;
      }
    }
    if (r.tremolo) {
      const tg = track(ctx.createGain());
      const depth = Math.min(1, Math.max(0, r.tremolo.depth));
      tg.gain.value = 1 - depth / 2;
      const lfo = track(ctx.createOscillator());
      lfo.frequency.value = r.tremolo.rate;
      const lg = track(ctx.createGain());
      const dl = r.tremolo.delay ?? 0;
      lg.gain.setValueAtTime(dl > 0 ? 0 : depth / 2, on);
      if (dl > 0) {
        lg.gain.setValueAtTime(0, on + dl);
        lg.gain.linearRampToValueAtTime(depth / 2, on + dl + 0.3);
      }
      lfo.connect(lg).connect(tg.gain);
      sources.push(lfo);
      chain.connect(tg);
      chain = tg;
    }
    if (r.drive) {
      const ws = track(ctx.createWaveShaper());
      ws.curve = driveCurve(r.drive);
      ws.oversample = "2x";
      chain.connect(ws);
      chain = ws;
    }
    chain.connect(intoEnv);
    const soft = spec.soft ?? 0;
    envShape = { a: r.env.a * (1 + soft * 5) + soft * 0.03, d: r.env.d * dScale, s: r.env.s, r: r.env.r * (1 + soft * 1.5) };
    outGain = r.gain * v * spec.gain * highAtten(effMax);
    if (r.space) {
      const send = track(ctx.createGain());
      send.gain.value = r.space;
      killer.connect(send).connect(sendDest);
    }
  }
  envShape = toneEnv(envShape, spec.tone);
  if (spec.sustainFloor !== void 0) {
    envShape = { ...envShape, s: Math.max(envShape.s, spec.sustainFloor), d: Math.max(envShape.d, 0.4) };
  }
  const endEnv = scheduleEnv(env.gain, on, spec.hold, envShape, 1);
  out.gain.value = outGain;
  env.connect(out).connect(killer).connect(dest);
  let end = Number.isFinite(endEnv) ? endEnv + 0.03 : Infinity;
  for (const s of sources) {
    const off = s.__offset;
    if (off !== void 0) s.start(on, off);
    else s.start(on);
    if (Number.isFinite(end)) s.stop(end);
  }
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
      }
    }
  };
  if (sources[0]) sources[0].onended = cleanup;
  const voice = {
    start: on,
    get end() {
      return end;
    },
    release(at) {
      const t = Math.max(at, ctx.currentTime);
      const rr = Math.max(MIN_RELEASE, envShape.r);
      const held = adsrAt(t - on, Math.max(MIN_ATTACK, envShape.a), envShape.d, envShape.s);
      env.gain.cancelScheduledValues(t);
      env.gain.setValueAtTime(held, t);
      env.gain.linearRampToValueAtTime(0, t + rr);
      end = t + rr + 0.03;
      for (const s of sources) {
        try {
          s.stop(end);
        } catch {
        }
      }
    },
    kill(at) {
      const t = Math.max(at, ctx.currentTime);
      killer.gain.cancelScheduledValues(t);
      killer.gain.setValueAtTime(killer.gain.value, t);
      killer.gain.linearRampToValueAtTime(0, t + 0.015);
      end = Math.min(end, t + 0.03);
      for (const s of sources) {
        try {
          s.stop(t + 0.03);
        } catch {
        }
      }
    },
    setPitch(pitch, at, glide) {
      const t = Math.max(at, ctx.currentTime);
      det.offset.cancelScheduledValues(t);
      det.offset.setTargetAtTime((pitch - spec.pitch) * 100, t, Math.max(2e-3, glide));
    },
    retrigger(at) {
      const t = Math.max(at, ctx.currentTime);
      env.gain.cancelScheduledValues(t);
      env.gain.setTargetAtTime(0.3, t, 6e-3);
      env.gain.setTargetAtTime(1, t + 0.02, 8e-3);
      env.gain.setTargetAtTime(Math.max(envShape.s, spec.sustainFloor ?? 0), t + 0.06, Math.max(0.02, envShape.d / 3));
    }
  };
  void pitchTargets;
  void kt;
  return voice;
}
function buildLayer(g, L, baseHz, maxCents, on, hold, vel, sum, pitchAll, sources, track, dScale = 1) {
  const ctx = g.ctx;
  const nyq = ctx.sampleRate / 2;
  const up = 2 ** (maxCents / 1200);
  const lg = track(ctx.createGain());
  lg.gain.value = L.gain;
  if (L.shape) {
    const a = Math.max(0, L.shape.a ?? 0);
    const s = L.shape.s ?? 1;
    const d = (L.shape.d ?? 0) * dScale;
    lg.gain.setValueAtTime(a > 0 ? 0 : L.gain, on);
    if (a > 0) lg.gain.linearRampToValueAtTime(L.gain, on + a);
    if (d > 0 && s !== 1) lg.gain.setTargetAtTime(L.gain * s, on + a, d / 3);
  }
  lg.connect(sum);
  switch (L.kind) {
    case "partials": {
      const simple = L.partials.every((p) => !p.decay && Number.isInteger(p.ratio) && p.ratio <= 32) && baseHz * Math.max(...L.partials.map((p) => p.ratio)) * up < nyq;
      if (simple) {
        const key = L.partials.map((p) => `${p.ratio}:${p.amplitude}`).join("|");
        let wave = g.waves.get(key);
        if (!wave) {
          const n = Math.max(...L.partials.map((p) => p.ratio)) + 1;
          const real = new Float32Array(n);
          const imag = new Float32Array(n);
          for (const p of L.partials) imag[p.ratio] += p.amplitude;
          wave = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
          g.waves.set(key, wave);
        }
        const o = track(ctx.createOscillator());
        o.setPeriodicWave(wave);
        o.frequency.value = baseHz;
        o.detune.value = L.detune ?? 0;
        pitchAll(o.detune);
        o.connect(lg);
        sources.push(o);
      } else {
        for (const p of L.partials) {
          if (baseHz * p.ratio * up >= nyq) continue;
          const o = track(ctx.createOscillator());
          o.frequency.value = baseHz * p.ratio;
          o.detune.value = L.detune ?? 0;
          pitchAll(o.detune);
          const pg = track(ctx.createGain());
          pg.gain.setValueAtTime(p.amplitude, on);
          if (p.decay) pg.gain.setTargetAtTime(0, on, p.decay * dScale / 3);
          o.connect(pg).connect(lg);
          sources.push(o);
        }
      }
      break;
    }
    case "wave": {
      const o = track(ctx.createOscillator());
      o.type = L.wave;
      o.frequency.value = baseHz * (L.ratio ?? 1);
      o.detune.value = L.detune ?? 0;
      pitchAll(o.detune);
      o.connect(lg);
      sources.push(o);
      break;
    }
    case "fm": {
      const car = track(ctx.createOscillator());
      const fc = baseHz * (L.carrier ?? 1);
      car.frequency.value = fc;
      const mod = track(ctx.createOscillator());
      const fm = baseHz * L.ratio;
      if (fm * up >= nyq) break;
      mod.frequency.value = fm;
      const mg = track(ctx.createGain());
      const idx = L.index * (0.4 + 0.6 * vel);
      mg.gain.setValueAtTime(idx * fm, on);
      mg.gain.setTargetAtTime(idx * fm * (L.indexSustain ?? 0.3), on, Math.max(0.01, (L.indexDecay ?? 0.5) / 3));
      mod.connect(mg).connect(car.frequency);
      pitchAll(car.detune);
      pitchAll(mod.detune);
      car.connect(lg);
      sources.push(car, mod);
      break;
    }
    case "noise": {
      const src = track(ctx.createBufferSource());
      src.buffer = g.noise;
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = g.noise.duration;
      const f = track(ctx.createBiquadFilter());
      f.type = L.filter;
      f.frequency.value = Math.min(18e3, baseHz * L.freqRatio);
      f.Q.value = L.q;
      pitchAll(f.detune);
      const ng = track(ctx.createGain());
      if (L.decay) {
        ng.gain.setValueAtTime(1, on);
        ng.gain.setTargetAtTime(L.floor ?? 0, on, L.decay / 3);
      }
      src.connect(f).connect(ng).connect(lg);
      src.__offset = baseHz * 0.0137 % 1.5;
      sources.push(src);
      break;
    }
  }
  void hold;
}
export {
  buildVoice,
  createGraph,
  patchFromTimbre,
  timbreById
};
