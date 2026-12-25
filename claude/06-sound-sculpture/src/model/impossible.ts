/**
 * Instruments that do not exist: a body × a way of being played × a way of being alive × a room.
 * Each body is a set of modes (frequency ratios and how fast each dies) in the spirit of how such things really ring: a free bar,
 * a rimmed bowl, a round membrane, a stiff string, a stopped pipe. The way of playing decides which modes are excited and whether
 * energy keeps coming in. A simplification by hand, not a physical simulation, and the interface should say so.
 */
import { makeRng, type Rng } from '@core/domain/rng';
import type { Layer, Recipe, RichPartial } from '@core/audio/recipe';
import { instrument, layer, makeFx, safeInstrument, type Fx, type Instrument } from '@kit/instrument';
import { withSkin } from '../library/skins';
import { distance, printOf, type Print } from './acoustics';
import { REF_LEVEL, toLevel } from './macros';
import { cl } from './moves';
import type { Candidate, Skin } from './types';

export interface Choice { body: string; touch: string; life: string; room: string }
export interface Option { id: string; name: string; about: string }
interface Body extends Option { skin: Skin; family: string; /** [ratio, strength, seconds] when struck in the middle. */ modes: Array<[number, number, number]>; /** Fixed resonances of the shell. */ shell: Array<[hz: number, q: number, db: number]>; /** What it sounds like to touch: [noise position, width, strength]. */ surface: [number, number, number]; sweet: [number, number] }
const harm = (n: number, amp: (k: number) => number, sec: (k: number) => number, B = 0): Body['modes'] => Array.from({ length: n }, (_, i) => i + 1).map((k) => [k * Math.sqrt((1 + B * k * k) / (1 + B)), amp(k), sec(k)]);
const BODY: Body[] = [
  { id: 'glass', name: '玻璃', about: '碗形的玻璃：少少幾根離得很遠的泛音，尾音很長。', skin: 'glass', family: 'glass', modes: [[1, 1, 3.2], [2.32, 0.42, 2.2], [4.25, 0.26, 1.3], [6.63, 0.14, 0.7], [9.38, 0.08, 0.35]], shell: [], surface: [7, 1.4, 0.35], sweet: [60, 88] },
  { id: 'wood', name: '木頭', about: '挖過中間的木條：第二根泛音在兩個八度上，很快就停。', skin: 'wood', family: 'wood', modes: [[1, 1, 0.55], [3.98, 0.32, 0.18], [9.9, 0.12, 0.07]], shell: [[260, 1.2, 4], [700, 1.4, 2]], surface: [3, 1.5, 0.6], sweet: [48, 79] },
  { id: 'metal', name: '金屬', about: '兩端自由的鐵條：泛音彼此不整齊，高的也響很久。', skin: 'metal', family: 'metal', modes: [[1, 0.9, 4], [2.756, 0.6, 3], [5.404, 0.42, 2], [8.933, 0.28, 1.2], [13.34, 0.16, 0.7]], shell: [[3400, 1, 3]], surface: [9, 1.2, 0.4], sweet: [52, 84] },
  { id: 'ceramic', name: '陶', about: '燒過的杯子：硬，但裡面有細孔，響一下就沒了。', skin: 'ceramic', family: 'ceramic', modes: [[1, 1, 0.42], [1.83, 0.4, 0.3], [2.74, 0.36, 0.2], [4.6, 0.2, 0.1], [6.9, 0.1, 0.06]], shell: [[950, 2, 5]], surface: [6, 1.8, 0.5], sweet: [57, 84] },
  { id: 'skin', name: '繃緊的皮', about: '圓形的鼓皮：泛音擠在一起，低的最大聲。', skin: 'creature', family: 'percussion', modes: [[1, 1, 0.6], [1.594, 0.55, 0.34], [2.136, 0.38, 0.25], [2.653, 0.24, 0.18], [3.6, 0.14, 0.1]], shell: [[140, 0.9, 5]], surface: [2, 0.8, 0.8], sweet: [40, 67] },
  { id: 'paper', name: '紙', about: '幾乎沒有自己的音高，摩擦的聲音比較多。', skin: 'paper', family: 'paper', modes: [[1, 0.8, 0.16], [2.1, 0.4, 0.1], [3.3, 0.3, 0.07], [5.2, 0.2, 0.05]], shell: [[1800, 0.8, 5]], surface: [5, 0.7, 2.2], sweet: [55, 81] },
  { id: 'water', name: '水', about: '水裡的氣泡：幾乎是純音，邊響邊往上滑。', skin: 'liquid', family: 'liquid', modes: [[1, 1, 0.5], [2.02, 0.12, 0.2], [3.4, 0.06, 0.1]], shell: [[500, 0.8, 3]], surface: [2.5, 2.5, 0.5], sweet: [55, 84] },
  { id: 'string', name: '弦', about: '有點硬的弦：整齊的泛音，越高收得越快。', skin: 'wire', family: 'guitar', modes: harm(12, (k) => 1 / k ** 0.9, (k) => 2.8 / (1 + 0.05 * (k * k - 1)), 0.0004), shell: [[220, 1, 3], [430, 1.4, 2]], surface: [6, 1, 0.3], sweet: [45, 79] },
  { id: 'pipe', name: '空管子', about: '一端封住的管子：只有單數的泛音，中間是空的。', skin: 'machine', family: 'woodwind', modes: harm(6, (k) => 1 / k ** 1.1, (k) => 0.4 / k).map(([k, a, d]) => [(k - 1) * 2 + 1, a, d] as [number, number, number]), shell: [[1100, 1, 3]], surface: [2, 1, 0.9], sweet: [50, 81] },
  { id: 'rubber', name: '橡皮', about: '軟的東西：高的泛音被吃掉，音高會跑。', skin: 'rubber', family: 'rubber', modes: [[1, 1, 0.4], [2, 0.4, 0.16], [3, 0.2, 0.09], [4.1, 0.08, 0.05]], shell: [[320, 1, 4]], surface: [2, 1, 0.4], sweet: [43, 74] },
];
interface Made { layers: Layer[]; env: Recipe['env']; bend?: Recipe['pitchEnv']; filter?: Recipe['filter']; drive?: number; mono?: boolean; glide?: number }
/** size: −1 small … 1 big. hard: 0 soft … 1 hard. */
interface Roll { size: number; hard: number; much: number; r: Rng }
interface Touch extends Option { make: (b: Body, o: Roll) => Made }
const long = (o: Roll) => 2 ** (o.size * 0.9);
const partials = (ps: RichPartial[], gain = 0.6, x: { shape?: Layer['shape']; detune?: number } = {}): Layer => ({ kind: 'partials', partials: ps.map((p) => ({ ratio: Math.round(p.ratio * 1e4) / 1e4, amplitude: Math.round(p.amplitude * 1e4) / 1e4, ...(p.decay ? { decay: Math.round(p.decay * 1e3) / 1e3 } : {}) })), gain, ...x });
const rub = (b: Body, gain: number, x: { decay?: number; floor?: number; shape?: Layer['shape'] } = {}, at = 1): Layer => ({ kind: 'noise', filter: 'bandpass', freqRatio: b.surface[0] * at, q: b.surface[1], gain: Math.round(gain * b.surface[2] * 1e3) / 1e3, ...x });
const TOUCH: Touch[] = [
  { id: 'struck', name: '被敲', about: '一下就把所有的泛音都叫醒，之後只會越來越小。', make: (b, o) => ({ layers: [partials(b.modes.map(([ratio, a, d], k) => ({ ratio, amplitude: a * (k ? 0.45 + 0.9 * o.hard : 1), decay: d * long(o) }))), rub(b, 0.5 + 1.1 * o.hard, { decay: 0.016 + 0.03 * (1 - o.hard) })], env: { a: 0.002 + 0.006 * (1 - o.hard), d: b.modes[0][2] * 1.5 * long(o), s: 0, r: Math.min(1.2, b.modes[0][2] * 0.35) } }) },
  { id: 'plucked', name: '被撥', about: '從旁邊拉開再放掉：撥的位置決定少了哪幾根泛音。', make: (b, o) => { const at = 0.12 + 0.25 * (1 - o.hard); return { layers: [partials(b.modes.map(([ratio, a, d]) => ({ ratio, amplitude: a * (0.12 + Math.abs(Math.sin(Math.PI * ratio * at))) * (ratio > 1.2 ? 1.1 : 1), decay: Math.max(0.12, d * 0.8 * long(o)) }))), partials([{ ratio: 1.0025, amplitude: 0.5, decay: Math.max(0.15, b.modes[0][2] * long(o)) }], 0.4), rub(b, 0.35 + 0.4 * o.hard, { decay: 0.01 }, 1.5)], env: { a: 0.002, d: Math.max(0.3, b.modes[0][2] * 1.3 * long(o)), s: 0, r: 0.22 }, bend: { semis: 0.25 + 0.3 * o.hard, decay: 0.05 } }; } },
  { id: 'bowed', name: '被拉弓', about: '弓毛一直黏住再鬆開，逼它發出整齊的泛音，而且可以一直拉。', make: (b, o) => {
    // stick-slip locks the body to whole harmonics; its own modes only colour them
    const colour = (n: number) => 0.35 + b.modes.reduce((s, [r, a]) => s + a / (1 + ((r - n) * 1.6) ** 2), 0); const ps = Array.from({ length: 12 }, (_, k) => ({ ratio: k + 1, amplitude: (0.7 / (k + 1) ** (1.15 - 0.45 * o.hard)) * colour(k + 1) }));
    return { layers: [partials(ps, 0.5), partials(b.modes.slice(1, 4).filter(([r]) => Math.abs(r - Math.round(r)) > 0.04).map(([ratio, a]) => ({ ratio, amplitude: a * 0.3 })).concat([{ ratio: 1.004, amplitude: 0.35 }]), 0.35, { shape: { a: 0.3 } }), rub(b, 0.35 + 0.5 * o.hard, { decay: 0.3, floor: 0.35 })], env: { a: 0.09 + 0.12 * (1 - o.hard), d: 0.4, s: 0.85, r: 0.25 + 0.2 * long(o) }, bend: { semis: -0.4, decay: 0.09 }, filter: { type: 'lowpass', base: 7 + 6 * o.hard, q: 0.6, env: -0.3, envDecay: 0.35, keytrack: 0.7 }, mono: true, glide: 0.05 }; } },
  { id: 'blown', name: '被吹', about: '氣流一直推著它，低的幾根最容易響，旁邊都是氣。', make: (b, o) => ({ layers: [partials(b.modes.slice(0, 4).map(([ratio, a], k) => ({ ratio: Math.abs(ratio - Math.round(ratio)) < 0.35 ? Math.round(ratio) : ratio, amplitude: a * [1, 0.45, 0.25, 0.12][k] * (k ? 0.5 + o.hard : 1) })), 0.62), { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 5, gain: 0.5 + 0.5 * (1 - o.hard) }, rub(b, 0.3 + 0.3 * o.hard, { decay: 0.09, floor: 0.3 }, 1.4)], env: { a: 0.05 + 0.06 * (1 - o.hard), d: 0.25, s: 0.82, r: 0.18 + 0.12 * long(o) }, bend: { semis: -0.5 - 0.4 * o.hard, decay: 0.06 }, mono: true, glide: 0.04 }) },
  { id: 'rubbed', name: '被摩擦', about: '濕手指沿著邊緣繞：要等一下才響，響了就很難停。', make: (b, o) => ({ layers: [partials([{ ratio: 1, amplitude: 1 }, { ratio: 1.0045, amplitude: 0.55 }, ...b.modes.slice(1, 4).map(([ratio, a]) => ({ ratio, amplitude: a * (0.25 + 0.5 * o.hard) }))], 0.55), rub(b, 0.4 + 0.5 * o.hard, { shape: { a: 0.1, d: 1.2, s: 0.45 } }), partials([{ ratio: b.modes[Math.min(2, b.modes.length - 1)][0], amplitude: 0.5 }], 0.28, { shape: { a: 1.1 } })], env: { a: 0.35 + 0.4 * (1 - o.hard), d: 0.8, s: 0.9, r: 0.7 * long(o) + 0.3 } }) },
  { id: 'wired', name: '被通電', about: '身體變成電路：調變深度取代了力氣，還有一點飽和。', make: (b, o) => { const m = b.modes[1][0], ratio = Math.abs(m - Math.round(m)) < 0.02 ? m + 0.013 : m; return { layers: [{ kind: 'fm', carrier: 1, ratio: Math.round(ratio * 1000) / 1000, index: 1 + 3 * o.hard, indexSustain: 0.4, indexDecay: 0.5 * long(o), gain: 0.5 }, { kind: 'wave', wave: 'square', detune: 6, gain: 0.16 }, partials(b.modes.slice(0, 3).map(([ratio, a]) => ({ ratio, amplitude: a * 0.5 })), 0.4)], env: { a: 0.006, d: 0.7 * long(o), s: 0.5, r: 0.18 }, filter: { type: 'lowpass', base: 5 + 5 * o.hard, q: 3, env: 1.4, envDecay: 0.3, keytrack: 0.8 }, drive: 0.12 + 0.35 * o.hard }; } },
  { id: 'dreamt', name: '自己醒來', about: '沒有人碰它。聲音從尾巴長回開頭，在最大聲的地方消失。', make: (b, o) => ({ layers: [partials(b.modes.map(([ratio, a]) => ({ ratio, amplitude: a * (ratio > 1.2 ? 0.5 + 0.5 * o.hard : 1) })), 0.6), rub(b, 0.3, { shape: { a: 0.9 } })], env: { a: 0.6 + 0.5 * long(o) * (1.2 - o.hard), d: 0.2, s: 0.95, r: 0.05 + 0.08 * (1 - o.hard) }, filter: { type: 'lowpass', base: 8, q: 0.8, env: -0.7, envDecay: 1.6, keytrack: 0.8 } }) },
];
interface Life extends Option { on: (r: Recipe, i: Instrument, o: Roll) => void }
const openFilter = (r: Recipe, base = 5) => { r.filter ??= { type: 'lowpass', base, q: 0.8, keytrack: 0.8 }; if (r.filter.type === 'lowpass') r.filter.base = Math.min(r.filter.base, base); };
/** Breathing needs something that lasts. */
const goOn = (r: Recipe, s: number) => { if (r.env.s < 0.05) { r.env.s = s; r.env.r = Math.max(r.env.r, 0.4); for (const l of r.layers) if (l.kind === 'partials') for (const p of l.partials) if (p.decay) p.decay = Math.max(p.decay, p.ratio < 3 ? 6 : 1.6); } };
const LIFE: Life[] = [
  { id: 'still', name: '一動也不動', about: '只有物體本身，沒有別的事發生。', on: (r, i) => { delete r.vibrato; i.play.human = 0.08; } },
  { id: 'breathe', name: '會呼吸', about: '音量和亮度一起慢慢起伏，幾秒一次。', on: (r, _i, o) => { goOn(r, 0.55); openFilter(r, 4); const rate = 0.22 + 0.2 * o.r.next(); r.tremolo = { rate, depth: 0.45 + 0.35 * o.much }; r.filterLfo = { rate, depth: 700 + 900 * o.much }; } },
  { id: 'shiver', name: '會發抖', about: '音高快速顫動，像冷，也像緊張。', on: (r, i, o) => { r.vibrato = { rate: 7 + 2.5 * o.r.next(), depth: 22 + 45 * o.much, delay: 0.02 }; i.play.human = 0.5; } },
  { id: 'swim', name: '會游泳', about: '音高和亮度各走各的，慢慢飄。', on: (r, i, o) => { goOn(r, 0.4); openFilter(r, 4.5); r.vibrato = { rate: 0.5 + 0.4 * o.r.next(), depth: 14 + 16 * o.much, delay: 0 }; r.filterLfo = { rate: 0.31, depth: 1000 + 1200 * o.much }; i.fx.push(makeFx('chorus', { rate: 0.35, depth: 0.7 }, 0.35 + 0.2 * o.much)); } },
  { id: 'heart', name: '有心跳', about: '按著的時候，每秒跳一兩下。', on: (r, _i, o) => { goOn(r, 0.7); r.tremolo = { rate: 1.3 + 0.6 * o.r.next(), depth: 0.65 + 0.25 * o.much }; r.drive = (r.drive ?? 0) + 0.12; } },
  { id: 'tired', name: '會累', about: '每個音都撐不住：越來越暗，音高也往下沉。', on: (r, i, o) => { openFilter(r, 2.2); if (r.filter) { r.filter.env = 3 + 3 * o.much; r.filter.envDecay = 0.9; } r.pitchEnv = { semis: 0.7 + 1.1 * o.much, decay: 1.1 }; i.play.human = 0.4; } },
  { id: 'talk', name: '想說話', about: '裡面有一個小小的嘴巴，一直在換形狀。', on: (r, _i, o) => { goOn(r, 0.55); r.body = [...(r.body ?? []).slice(0, 2), { hz: 640, q: 3.5, db: 7 + 4 * o.much }, { hz: 1500, q: 4, db: 6 + 4 * o.much }]; openFilter(r, 3.2); if (r.filter) r.filter.q = 6; r.filterLfo = { rate: 1.7 + 1.5 * o.r.next(), depth: 900 + 900 * o.much }; } },
];
interface Room extends Option { fx: (o: Roll) => Fx[]; body?: Array<[number, number, number]> }
const ROOM: Room[] = [
  { id: 'ear', name: '貼在耳邊', about: '沒有房間，只有它。', fx: () => [] },
  { id: 'cabin', name: '小木屋', about: '小、溫暖，牆壁很近。', fx: (o) => [makeFx('reverb', { size: 0.6 + 0.2 * o.much, tone: 3800, pre: 0.004 }, 0.3 + 0.12 * o.much)], body: [[210, 1, 2.5]] },
  { id: 'cave', name: '石洞', about: '很大、很硬，回聲一層一層。', fx: (o) => [makeFx('delay', { beats: 0.5, back: 0.35 + 0.15 * o.much, tone: 2600, cross: 0.7 }, 0.25), makeFx('reverb', { size: 3.6 + o.much, tone: 4800, pre: 0.045 }, 0.42 + 0.2 * o.much)] },
  { id: 'water', name: '水底', about: '高的聲音傳不過來，所有東西都在晃。', fx: (o) => [makeFx('eq', { low: 4, mid: -2, freq: 2400, high: -11 }, 1), makeFx('tape', { wow: 0.35 + 0.3 * o.much, flutter: 0, dull: 1700 }, 0.9), makeFx('reverb', { size: 2.8, tone: 1300, pre: 0 }, 0.45)] },
  { id: 'pipe', name: '鐵水管', about: '很窄，聲音在裡面來回撞，帶著金屬味。', fx: (o) => [makeFx('flanger', { rate: 0.05, depth: 0.15, back: 0.32 + 0.16 * o.much }, 0.5), makeFx('delay', { beats: 0.125, back: 0.4 + 0.12 * o.much, tone: 4500, cross: 0.2 }, 0.3)] },
  { id: 'radio', name: '舊收音機裡', about: '沒有低音也沒有高音，還有一點磨損。', fx: (o) => [makeFx('eq', { low: -11, mid: 6, freq: 1500, high: -9 }, 1), makeFx('drive', { amount: 0.3 + 0.2 * o.much, tone: 4200 }, 0.45), makeFx('tape', { wow: 0.25, flutter: 0.45, dull: 4200 }, 1)] },
  { id: 'space', name: '沒有邊的地方', about: '回聲不會碰到牆，只是越來越遠。', fx: (o) => [makeFx('phaser', { rate: 0.08, depth: 0.7, back: 0.3 }, 0.35), makeFx('delay', { beats: 1, back: 0.5, tone: 5200, cross: 1 }, 0.28), makeFx('reverb', { size: 5, tone: 7500, pre: 0.03 }, 0.5 + 0.2 * o.much)] },
];
const plain = <T extends Option>(xs: T[]): Option[] => xs.map(({ id, name, about }) => ({ id, name, about }));
export const PARTS = { body: plain(BODY), touch: plain(TOUCH), life: plain(LIFE), room: plain(ROOM) };
export const COUNT = BODY.length * TOUCH.length * LIFE.length * ROOM.length;
const VARIANTS: Array<{ id: string; name: string; why: string; size: number; hard: number; much: number }> = [
  { id: 'mid', name: '', why: '照你選的樣子，不大不小', size: 0, hard: 0.5, much: 0.5 },
  { id: 'big', name: '大的', why: '做大一號：響得比較久，比較低，碰它的力氣輕', size: 0.9, hard: 0.25, much: 0.6 },
  { id: 'small', name: '小的', why: '做小一號：收得快，比較高，碰得很用力', size: -0.9, hard: 0.85, much: 0.35 },
  { id: 'wild', name: '野的', why: '同樣的身體，但那股生命力大很多', size: 0.1, hard: 0.65, much: 1.1 },
  { id: 'gentle', name: '乖的', why: '同樣的身體，碰得很輕，動得也少', size: 0.4, hard: 0.05, much: 0.15 },
];
const pickOf = <T extends Option>(xs: T[], id: string): T => xs.find((x) => x.id === id) ?? xs[0];
export const nameFor = (c: Choice, extra = '') => `${extra}${{ still: '安靜的', breathe: '會呼吸的', shiver: '發抖的', swim: '會游泳的', heart: '有心跳的', tired: '累了的', talk: '想說話的' }[c.life] ?? ''}${pickOf(BODY, c.body).name}`.slice(0, 40);
function build(c: Choice, v: (typeof VARIANTS)[number], r: Rng): Instrument {
  const b = pickOf(BODY, c.body), t = pickOf(TOUCH, c.touch), l = pickOf(LIFE, c.life), m = pickOf(ROOM, c.room), j = () => r.range(-0.12, 0.12), o: Roll = { size: cl(v.size + j(), -1, 1), hard: cl(v.hard + j(), 0, 1), much: cl(v.much + j(), 0, 1.2), r }, made = t.make(b, o);
  const rec: Recipe = { engine: 'claude-voice/1', layers: made.layers, env: made.env, gain: 0.4, velToBright: 0.3 + 0.4 * o.hard, ...(made.env.s < 0.05 ? { keyDecay: 0.4 } : {}), ...(made.filter ? { filter: { ...made.filter } } : { filter: { type: 'lowpass', base: 12, q: 0.5, env: 1.2 * o.hard, envDecay: 0.2, keytrack: 0.8 } }), ...(made.bend ? { pitchEnv: made.bend } : {}), ...(made.drive ? { drive: made.drive } : {}), body: [...b.shell, ...(m.body ?? [])].map(([hz, q, db]) => ({ hz: Math.round(hz * 2 ** (-o.size * 0.4)), q, db })) };
  // water and rubber do not hold their pitch, however they are played
  if (b.id === 'water') rec.pitchEnv = { semis: -2 - 2.5 * o.hard, decay: 0.12 }; if (b.id === 'rubber') rec.pitchEnv = { semis: 1.5 + 2.5 * o.hard, decay: 0.07 };
  const shift = Math.round(-o.size * 7), sweet: [number, number] = [cl(b.sweet[0] + shift, 28, 84), cl(b.sweet[1] + shift, 45, 100)];
  const i = instrument({ name: nameFor(c, v.name), family: b.family, layers: [layer(rec, { id: 'l1', name: '身體' })], roles: made.env.s > 0.4 ? ['lead', 'pad'] : ['lead', 'deco'], feel: `${b.name}做的，${t.name}，${l.name}，在${m.name}。`, use: '不存在的樂器：身體和動作的規則是手工簡化的，不是物理模擬。', tags: ['發明', b.name, t.name], play: { voices: made.mono ? 'mono' : 'poly', glide: made.glide ?? 0, polyphony: 8, range: [cl(sweet[0] - 12, 21, 100), cl(sweet[1] + 12, 40, 108)], sweet, touch: 0.8, human: 0.2, seed: 1 + r.int(0, 9999) } });
  l.on(i.layers[0].recipe, i, o); i.fx = [...i.fx, ...m.fx(o)].sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind)); return withSkin(toLevel(safeInstrument(i), REF_LEVEL), b.skin);
}
const ORDER: Array<Fx['kind']> = ['eq', 'drive', 'crush', 'tape', 'chorus', 'flanger', 'phaser', 'tremolo', 'delay', 'reverb', 'pan'];
/** Three or four instruments from one set of choices: different sizes, different hands. An unknown id falls back to the first option. */
export function inventor(choice: Choice, seed: number, n = 4): Candidate[] {
  const r = makeRng(seed), out: Candidate[] = [], seen: Print[] = [], vs = [VARIANTS[0], ...VARIANTS.slice(1).sort((a, b) => a.id.localeCompare(b.id))]; for (let k = vs.length - 1; k > 1; k--) { const j = r.int(1, k); [vs[k], vs[j]] = [vs[j], vs[k]]; }
  for (const gap of [1.8, 0.9]) for (const v of vs) { if (out.length >= n) break; const i = build(choice, v, r), p = printOf(i); if (seen.some((x) => distance(x, p) < gap)) continue; seen.push(p); out.push({ inst: { ...i, lineage: { how: '發明', parents: [], detail: { choice: { ...choice }, seed, variant: v.id }, at: Date.now() }, createdAt: Date.now() }, why: `${v.why}。`, changes: [] }); }
  return out;
}
/** Four random choices that follow from the seed: for someone who has no idea where to begin. */
export function anyChoice(seed: number): Choice { const r = makeRng(seed); return { body: r.pick(BODY).id, touch: r.pick(TOUCH).id, life: r.pick(LIFE).id, room: r.pick(ROOM).id }; }
