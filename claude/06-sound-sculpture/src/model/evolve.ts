/**
 * Evolution: twelve directions, each with its own ways of getting there. A direction is a list of designed moves plus a test
 * that says whether the result really went that way; the seed decides which moves are offered and how far each goes.
 */
import type { Instrument } from '@kit/instrument';
import type { Facts, Print } from './acoustics';
import { addPartials, air, attack, bend, cl, cutoff, detune, drive, each, effect, f0Of, gather, hits, life, mainOf, noise, refOf, reshape, resonate, say, setSource, sustain, sweep, tilt, tremolo, vibrato, voices, wander, wetOf, type Move } from './moves';
import type { Candidate, GeneId } from './types';

export interface Direction { id: string; name: string; about: string }
interface Plan extends Direction { moves: Move[]; goal: (a: Facts, b: Facts, pa: Print, pb: Print) => boolean; min?: number }
const lg = (a: number, b: number) => Math.log2(Math.max(1e-6, b) / Math.max(1e-6, a)), sum = (p: Print) => p.move.reduce((s, x) => s + x, 0);
const has = (i: Instrument, f: (l: Instrument['layers'][number]['recipe']['layers'][number]) => boolean) => voices(i).some((l) => l.recipe.layers.some(f));

const PLANS: Plan[] = [
  { id: 'softer', name: '更柔和', about: '撞擊少一點、開頭圓一點、上面的泛音退後。', goal: (a, b) => lg(a.attack, b.attack) * 0.4 - lg(a.centroid, b.centroid) - (b.noise - a.noise) * 2 > 0.12, moves: [
    { id: 'round', genes: ['envelope'], do: (i, k) => attack(i, Math.max(0.02 + 0.11 * k, mainOf(i).recipe.env.a * (1.3 + 1.2 * k))), why: (a, b) => `開頭放慢，${say.attack(a, b)}` },
    { id: 'felt', genes: ['grain', 'filter'], do: (i, k) => { hits(i, 0.25); cutoff(i, -1.5 * k); }, why: '像在琴槌上包一層布：撞擊變小，濾波切低' },
    { id: 'fold', genes: ['harmonics'], do: (i, k) => { reshape(i, (p) => ({ ...p, amplitude: p.ratio > 1.4 ? p.amplitude * p.ratio ** (-1.1 * k) : p.amplitude })); tilt(i, -0.3 * k); }, why: '越高的泛音退得越多，基音留在原地' },
    { id: 'after', genes: ['envelope', 'filter'], do: (i, k) => { if (!voices(i).some((l) => (l.recipe.filter?.env ?? 0) > 0.05)) return false; attack(i, 0.008 + 0.05 * k); sweep(i, 0, 0.3); cutoff(i, -0.9 * k); }, why: '濾波器不再於開頭突然打開，亮度從頭到尾一樣' },
    { id: 'cloth', genes: ['filter'], do: (i, k) => { const f = f0Of(i); resonate(i, f * 6, 0.5, -11 * k); resonate(i, f * 1.4, 0.7, 3 * k); }, why: '把刺耳的那一段壓下去，補一點中低頻' },
    { id: 'veil', genes: ['filter'], do: (i, k) => each(i, (r) => { if (r.filter?.type === 'bandpass') r.filter.base *= 2 ** (-0.6 * k); else r.filter = { type: 'lowpass', base: Math.min(r.filter?.type === 'lowpass' ? r.filter.base * 0.7 : 9, 2.6 - 1.4 * k), q: 0.3, keytrack: 0.8 }; }), why: '整個蓋在一層布底下，基音附近以上慢慢收起來' },
    { id: 'distance', genes: ['space'], do: (i, k) => { effect(i, 'reverb', { size: 2.2, tone: 2200 }, cl(wetOf(i, 'reverb') + 0.25 + 0.3 * k, 0, 0.8)); }, why: '退到一個暗暗的房間裡，直接打到耳朵的部分變少' },
  ] },
  { id: 'clearer', name: '更清澈', about: '拿掉混在一起的東西，讓一根一根的泛音看得見。', goal: (a, b) => (a.grit - b.grit) + (a.noise - b.noise) * 4 + (a.odd - b.odd) * 4 + (a.tones - b.tones) * 0.06 + (a.low - b.low) + Math.abs(lg(a.centroid, b.centroid)) * 0.3 > 0.05, moves: [
    { id: 'wipe', genes: ['grain'], do: (i, k) => { if (!has(i, (l) => l.kind === 'noise') && !mainOf(i).recipe.drive) return false; air(i, 0.3 * (1 - k * 0.7)); drive(i, 0); i.fx = i.fx.filter((f) => f.kind !== 'drive' && f.kind !== 'crush' && f.kind !== 'tape'); }, why: '把雜訊和飽和擦掉，只留有音高的部分' },
    { id: 'thin', genes: ['harmonics'], do: (i, k) => { reshape(i, (p) => { const n = Math.round(p.ratio), whole = Math.abs(p.ratio - n) < 0.03; return whole && [1, 2, 3, 5, 8].includes(n) ? { ...p, amplitude: p.amplitude * (n === 1 ? 1 : 0.8) } : { ...p, amplitude: p.amplitude * (1 - cl(k * 1.3, 0, 0.95)) }; }); }, why: '只留第 1、2、3、5、8 根泛音，其他的幾乎拿掉' },
    { id: 'low', genes: ['filter'], do: (i, k) => { resonate(i, f0Of(i) * 0.9, 0.6, -7 * k); resonate(i, f0Of(i) * 7, 0.7, 5 * k); }, why: '把最低那段的混濁抽掉，上面打開一點' },
    { id: 'glass', genes: ['harmonics'], do: (i, k) => { const r = mainOf(i).recipe, d = Math.max(0.6, r.env.d); setSource(i, [{ kind: 'partials', partials: [{ ratio: 1, amplitude: 0.9 }, { ratio: 2, amplitude: 0.12 + 0.1 * k }, { ratio: 4, amplitude: 0.1 + 0.2 * k, decay: d * 0.8 }, { ratio: 7, amplitude: 0.06 + 0.12 * k, decay: d * 0.4 }], gain: 0.7 }]); }, why: '聲源換成四根分得很開的泛音，上面兩根先消失' },
    { id: 'close', genes: ['space', 'motion'], do: (i) => { if (!i.fx.some((f) => f.wet > 0.05 && ['reverb', 'delay', 'chorus', 'flanger', 'phaser'].includes(f.kind))) return false; i.fx = i.fx.filter((f) => !['delay', 'chorus', 'flanger', 'phaser'].includes(f.kind)).map((f) => (f.kind === 'reverb' ? { ...f, wet: f.wet * 0.25 } : f)); }, why: '拿掉合唱和回聲，房間只留四分之一，聲音回到面前' },
    { id: 'tip', genes: ['envelope'], do: (i, k) => { attack(i, 0.004, 'atMost'); life(i, { r: 0.45, d: 1 - 0.4 * k }); }, why: (a, b) => `頭尾收乾淨，${say.tail(a, b)}，音和音之間不再糊在一起` },
    { id: 'one', genes: ['layers'], do: (i) => { if (voices(i).length < 2) return false; const m = mainOf(i); for (const l of i.layers) if (l !== m) l.gain *= 0.2; }, why: '只讓主要的一層站在前面，其他層退到五分之一' },
  ] },
  { id: 'grainier', name: '更有顆粒', about: '加進摩擦、砂礫、纖維：不同種類的粗糙。', goal: (a, b) => b.noise + b.odd - a.noise - a.odd + (b.grit - a.grit) * 0.2 > 0.012 || b.tones > a.tones * 1.3, moves: [
    { id: 'breath', genes: ['grain'], do: (i, k) => noise(i, 'bandpass', 2.5, 1.1, 0.35 + 1.3 * k), why: '疊一層跟著音高走的氣流，一直都在' },
    { id: 'scrape', genes: ['grain'], do: (i, k, r) => { noise(i, 'bandpass', r.pick([5, 7, 9]), 2.5, 0.6 + 1.6 * k, { decay: 0.35, floor: 0.12 }); noise(i, 'highpass', 8, 0.5, 0.25 * k + 0.05, { decay: 0.05 }); }, why: '開頭刮一下，刮完留下細細的沙沙聲' },
    { id: 'fibre', genes: ['harmonics'], do: (i, k) => addPartials(i, [1.06, 1.94, 2.11, 3.17, 4.27, 5.41].map((ratio, n) => ({ ratio, amplitude: 0.5 / (1 + n * 0.25) })), 0.3 + 0.5 * k), why: '在每根泛音旁邊放一根差一點點的，互相摩擦' },
    { id: 'rust', genes: ['grain'], do: (i, k) => drive(i, (mainOf(i).recipe.drive ?? 0) + 0.35 + 0.8 * k), why: '推到飽和，波形的邊緣開始起毛' },
    { id: 'bits', genes: ['grain'], do: (i, k) => effect(i, 'crush', { bits: 7 - 2.5 * k }, 0.35 + 0.45 * k), why: '用比較少的階數描聲音，留下像舊機器的顆粒' },
    { id: 'tremble', genes: ['motion', 'harmonics'], do: (i, k) => { tremolo(i, 15 + 4 * k, 0.5 + 0.35 * k); addPartials(i, [{ ratio: 2.09, amplitude: 0.5 }, { ratio: 3.13, amplitude: 0.35 }], 0.35); }, why: '音量每秒抖十幾次，快到變成一種粗糙的表面' },
    { id: 'ring', genes: ['harmonics'], do: (i, k) => { const r = mainOf(i).recipe; if (r.layers.length > 7) return false; r.layers.push({ kind: 'fm', carrier: 1, ratio: 1.414, index: 1.2 + 2 * k, indexSustain: 0.6, indexDecay: 0.8, gain: 0.35 * refOf(r) }); }, why: '加一組不合整數倍的調變，表面出現金屬屑' },
  ] },
  { id: 'creature', name: '更像生物', about: '會呼吸、會猶豫、有喉嚨。', goal: (_a, _b, pa, pb) => sum(pb) > sum(pa) + 1.5 || pb.spec[1].some((x, k) => x - pa.spec[1][k] > 6), moves: [
    { id: 'lungs', genes: ['motion', 'envelope'], do: (i, k, r) => { sustain(i, 0.7); attack(i, 0.12); tremolo(i, r.range(0.25, 0.5), 0.4 + 0.4 * k); }, why: '有了肺：音量幾秒一次慢慢吸進來、吐出去' },
    { id: 'throat', genes: ['filter'], do: (i, k) => { resonate(i, 620, 3.5, 6 + 8 * k); resonate(i, 1150, 4, 5 + 7 * k); resonate(i, 2700, 3, 5 * k); }, why: '有了喉嚨：三個固定的共鳴，像嘴巴的形狀' },
    { id: 'call', genes: ['pitch'], do: (i, k, r) => bend(i, r.pick([-1, 1]) * (2 + 5 * k), 0.12 + 0.2 * k), why: (_a, b) => `每個音都是叫出來的：從${(mainOf(b).recipe.pitchEnv?.semis ?? 0) > 0 ? '高' : '低'}處滑到正確的音高` },
    { id: 'nerve', genes: ['motion'], do: (i, k, r) => { vibrato(i, r.range(6.5, 8.5), 18 + 45 * k, 0.05); i.play.human = Math.max(i.play.human, 0.5); }, why: '有點緊張：音高快速顫動，每個音也都不太一樣' },
    { id: 'chew', genes: ['motion', 'filter'], do: (i, k, r) => { sweep(i, 0.5, 0.4, 2.6, 7); wander(i, r.range(1.6, 3.2), 900 + 1500 * k); }, why: '嘴巴一直在動：帶共鳴的濾波每秒開合兩三次' },
    { id: 'pant', genes: ['grain'], do: (i, k) => { noise(i, 'bandpass', 1.5, 0.8, 0.5 + 1.2 * k, { shape: { a: 0.18, d: 0.6, s: 0.35 } }); }, why: '音的裡面藏著氣息，慢慢吸滿再洩掉' },
  ] },
  { id: 'springy', name: '更有彈性', about: '碰到就彈開：開頭有動作，後面收得快。', goal: (a, b, _p, pb) => lg(b.fall20, a.fall20) > 0.15 || pb.move[5] > 1 || lg(b.attack, a.attack) > 0.4, moves: [
    { id: 'boing', genes: ['pitch'], do: (i, k) => bend(i, 3 + 7 * k, 0.05 + 0.05 * k), why: (_a, b) => `音高從上面 ${mainOf(b).recipe.pitchEnv?.semis.toFixed(1)} 半音彈下來` },
    { id: 'snap', genes: ['envelope'], do: (i, k) => { attack(i, 0.004, 'atMost'); life(i, { d: 0.55 - 0.3 * k, r: 0.5, s: (s) => s * (0.4 - 0.3 * k), own: 0.7 }); }, why: (a, b) => `彈完就收，${say.hold(a, b)}` },
    { id: 'wow', genes: ['filter', 'envelope'], do: (i, k) => { attack(i, 0.005, 'atMost'); life(i, { d: 0.7, s: (s) => s * 0.5 }); sweep(i, 3 + 5 * k, 0.12 + 0.1 * k, 1.8, 5 + 3 * k); }, why: '濾波器一開就關，像「哇」一聲彈一下' },
    { id: 'rubber', genes: ['pitch', 'motion'], do: (i, k, r) => { bend(i, -1.5 - 2.5 * k, 0.06); vibrato(i, r.range(8, 11), 25 + 45 * k, 0.02); }, why: '像橡皮筋：先往下凹，回來的時候還在抖' },
    { id: 'ball', genes: ['space', 'envelope'], do: (i, k) => { life(i, { d: 0.45, r: 0.4, s: (s) => s * 0.25 }); effect(i, 'delay', { beats: 0.25, back: 0.3 + 0.25 * k, tone: 5000, cross: 0.6 }, 0.3 + 0.2 * k); }, why: '主音變短，後面跟著越彈越小的回聲' },
    { id: 'skin', genes: ['grain', 'harmonics'], do: (i, k) => { noise(i, 'bandpass', 3, 1.4, 0.8 + k, { decay: 0.03 }); reshape(i, (p) => (p.ratio > 1.5 ? { ...p, decay: Math.min(p.decay ?? 9, 0.22 - 0.1 * k) } : p)); }, why: '加一下敲擊，高的泛音一彈就不見，剩圓圓的基音' },
  ] },
  { id: 'floating', name: '更有漂浮感', about: '找不到開頭和結尾，腳沒有踩到地。', goal: (a, b, pa, pb) => lg(a.attack, b.attack) * 0.4 + lg(a.fall20, b.fall20) * 0.4 + (sum(pb) - sum(pa)) * 0.08 + (a.low - b.low) > 0.2, moves: [
    { id: 'rise', genes: ['envelope'], do: (i, k) => { sustain(i, 0.65); attack(i, 0.25 + 0.7 * k); life(i, { r: 2 + 2 * k }); }, why: (a, b) => `沒有開頭：${say.attack(a, b)}，${say.tail(a, b)}` },
    { id: 'cloud', genes: ['space'], do: (i, k) => effect(i, 'reverb', { size: 3.4 + 1.4 * k, tone: 5200, pre: 0.02 }, cl(0.4 + 0.35 * k, 0, 0.8)), why: '放進一個很大的空間，尾巴拖好幾秒' },
    { id: 'drift', genes: ['harmonics', 'motion'], do: (i, k, r) => { if (!detune(i, 7 + 7 * k, 0.75)) return false; effect(i, 'chorus', { rate: r.range(0.15, 0.35), depth: 0.7 }, 0.35 + 0.25 * k); }, why: '同一個音疊三份，彼此差幾音分，慢慢錯開' },
    { id: 'lift', genes: ['filter', 'layers', 'harmonics'], do: (i, k) => { resonate(i, f0Of(i) * 0.85, 0.5, -6 - 5 * k); addPartials(i, [{ ratio: 2, amplitude: 0.7 }, { ratio: 4, amplitude: 0.35 }], 0.5 + 0.4 * k, { shape: { a: 0.5 } }); }, why: '抽掉低頻，高八度的影子慢慢浮上來' },
    { id: 'tide', genes: ['motion', 'filter'], do: (i, k, r) => { cutoff(i, -0.4); each(i, (x) => { if (x.filter) x.filter.base = Math.min(x.filter.base, 3.5); }); wander(i, r.range(0.12, 0.3), 1200 + 1400 * k); }, why: '亮度像潮水，好幾秒才來回一次' },
    { id: 'echoes', genes: ['space'], do: (i, k) => effect(i, 'delay', { beats: 0.75, back: 0.45 + 0.2 * k, tone: 2400, cross: 1 }, 0.35 + 0.2 * k), why: '回聲左右飄，一次比一次暗' },
  ] },
  { id: 'singing', name: '更會唱歌', about: '有母音、有連音、長音會自己打開。', goal: (_a, b, pa, pb) => pb.move[0] > pa.move[0] + 0.8 || b.fall20 > _a.fall20 * 1.2 || pb.spec[1].some((x, k) => x - pa.spec[1][k] > 5), moves: [
    { id: 'legato', genes: ['touch', 'envelope'], do: (i, k) => { i.play.voices = 'mono'; i.play.glide = Math.max(i.play.glide, 0.05 + 0.09 * k); sustain(i, 0.8); attack(i, 0.035 + 0.05 * k); }, why: (_a, b) => `一次只唱一個音，相連的音用 ${Math.round(b.play.glide * 1000)} 毫秒滑過去` },
    { id: 'vib', genes: ['motion'], do: (i, k, r) => vibrato(i, r.range(4.9, 5.7), 16 + 26 * k, 0.35), why: '長音站穩之後才開始抖，像唱歌的人' },
    { id: 'ah', genes: ['filter'], do: (i, k) => { resonate(i, 780, 3, 6 + 6 * k); resonate(i, 1220, 4, 5 + 5 * k); resonate(i, 2800, 4, 3 + 4 * k); }, why: '嘴巴張成「啊」：780、1220、2800 Hz 三個共鳴' },
    { id: 'oo', genes: ['filter', 'harmonics'], do: (i, k) => { tilt(i, -0.5 * k); resonate(i, 340, 2.5, 6 + 5 * k); resonate(i, 820, 4, 4 + 4 * k); }, why: '嘴巴收成「嗚」：低的共鳴，上面收起來' },
    { id: 'swell', genes: ['envelope', 'filter'], do: (i, k) => { sustain(i, 0.9); attack(i, 0.09 + 0.12 * k); each(i, (r) => { r.filter ??= { type: 'lowpass', base: 5, q: 0.6, keytrack: 0.8 }; if (r.filter.type === 'lowpass') { r.filter.env = -0.55; r.filter.envDecay = 0.7 + k; } }); }, why: '長音會自己長大：先暗暗的，大約一秒後才整個打開' },
    { id: 'scoop', genes: ['pitch', 'grain'], do: (i, k) => { bend(i, -0.6 - 0.9 * k, 0.09); noise(i, 'bandpass', 2, 1.2, 0.25 + 0.3 * k, { decay: 0.2, floor: 0.25 }); }, why: '從下面一點點把音抬上來，開口時帶著氣' },
  ] },
  { id: 'bass', name: '更適合低音', about: '低的地方結實，每個音都聽得出是哪一個。', goal: (a, b) => (b.low - a.low) * 2 - lg(a.centroid, b.centroid) > 0.1 || lg(b.attack, a.attack) > 0.5 || b.fall20 < a.fall20 * 0.7, moves: [
    { id: 'floor', genes: ['harmonics'], do: (i, k) => { addPartials(i, f0Of(i) > 110 ? [{ ratio: 0.5, amplitude: 1 }, { ratio: 1, amplitude: 0.4 }] : [{ ratio: 1, amplitude: 1 }, { ratio: 2, amplitude: 0.25 }], 0.6 + 0.6 * k); tilt(i, -0.3 * k); }, why: '底下多一根低音，上面的泛音退一步' },
    { id: 'tight', genes: ['envelope'], do: (i, k) => { attack(i, 0.006, 'atMost'); life(i, { r: 0.35, d: 0.6 }); each(i, (r) => { r.env.r = Math.min(r.env.r, 0.16 - 0.06 * k); }); }, why: (a, b) => `放開就停，不會黏到下一個音，${say.tail(a, b)}` },
    { id: 'focus', genes: ['filter'], do: (i, k) => { cutoff(i, -1 - 1.2 * k, { floor: 1.5 }); resonate(i, 95, 0.8, 3 + 3 * k); resonate(i, 750, 1, 2.5); }, why: '濾波切低，低頻墊厚，750 Hz 留一點讓小喇叭也聽得到音' },
    { id: 'pluck', genes: ['grain', 'filter'], do: (i, k) => { noise(i, 'bandpass', 8, 1, 0.5 + 0.8 * k, { decay: 0.018 }); sweep(i, 2 + 2 * k, 0.16, 2.4); }, why: '手指碰弦的一下，濾波跟著開一下就關，節奏更清楚' },
    { id: 'warmth', genes: ['grain', 'filter'], do: (i, k) => { drive(i, 0.25 + 0.4 * k); cutoff(i, -1.1 - 0.6 * k, { floor: 1.6 }); }, why: '稍微推到飽和，低音長出自己的泛音，再把上面切掉' },
    { id: 'alone', genes: ['touch', 'space', 'motion'], do: (i, k) => { i.play.voices = 'mono'; i.play.glide = 0.03 + 0.04 * k; i.fx = i.fx.filter((f) => !['reverb', 'delay', 'chorus', 'flanger', 'phaser'].includes(f.kind)); each(i, (r) => { delete r.tremolo; }); }, why: '一次一個音、站在正中間、沒有房間，低音才不會糊' },
  ] },
  { id: 'background', name: '更適合當背景', about: '讓出位置：不搶開頭，也不搶人聲那一段。', goal: (a, b, pa, pb) => lg(a.attack, b.attack) * 0.3 - lg(a.centroid, b.centroid) + Math.max(0, pb.move[3] - pa.move[3]) * 0.1 + Math.max(0, ...pa.spec[1].map((x, k) => x - pb.spec[1][k])) * 0.03 > 0.15, moves: [
    { id: 'step', genes: ['filter'], do: (i, k) => { resonate(i, 2600, 0.6, -5 - 7 * k); cutoff(i, -0.8 * k); }, why: '把 2600 Hz 附近讓出來，那是主旋律和人聲最需要的地方' },
    { id: 'slow', genes: ['envelope'], do: (i, k) => { sustain(i, 0.6); attack(i, 0.15 + 0.35 * k); life(i, { r: 1.8 }); }, why: (a, b) => `開頭不搶拍子，${say.attack(a, b)}` },
    { id: 'behind', genes: ['space'], do: (i, k) => effect(i, 'reverb', { size: 2.8, tone: 2000, pre: 0 }, cl(0.4 + 0.3 * k, 0, 0.8)), why: '站到房間的最後面，而且是暗的房間' },
    { id: 'even', genes: ['touch', 'grain'], do: (i, k) => { i.play.touch *= 0.3; hits(i, 0.15); air(i, 0.6); noise(i, 'lowpass', 2, 0.5, 0.2 + 0.4 * k); }, why: '輕彈重彈差不多大聲，撞擊拿掉，底下換成一層軟軟的空氣' },
    { id: 'plain', genes: ['harmonics'], do: (i, k) => { setSource(i, [{ kind: 'wave', wave: 'triangle', gain: 0.7, detune: -5 - 3 * k }, { kind: 'wave', wave: 'triangle', gain: 0.7, detune: 5 + 3 * k }, { kind: 'partials', partials: [{ ratio: 2, amplitude: 0.5 }], gain: 0.25 }]); }, why: '聲源換成兩個稍微錯開的三角波，只有很少的泛音' },
    { id: 'slowair', genes: ['motion', 'filter'], do: (i, k, r) => { cutoff(i, -1 * k - 0.4, { floor: 1.8 }); wander(i, r.range(0.08, 0.2), 700 + 600 * k); }, why: '暗一點，而且亮度動得非常慢，聽久了也不會煩' },
  ] },
  { id: 'presence', name: '更有存在感', about: '不靠變大聲，靠開頭、中高頻和厚度站到前面。', goal: (a, b, pa, pb) => lg(a.centroid, b.centroid) > 0.1 || lg(b.attack, a.attack) > 0.4 || b.tones > a.tones * 1.25 || pa.move[3] - pb.move[3] > 1.5, moves: [
    { id: 'edge', genes: ['filter'], do: (i, k) => { resonate(i, 2900, 0.8, 4 + 6 * k); cutoff(i, 0.6 * k); }, why: '2900 Hz 附近推高，那是耳朵最敏感的地方' },
    { id: 'point', genes: ['envelope', 'grain'], do: (i, k) => { attack(i, 0.004, 'atMost'); if (!hits(i, 1.8 + k)) noise(i, 'bandpass', 6, 0.9, 0.8 + 0.9 * k, { decay: 0.02 }); }, why: (a, b) => `開頭有一個明確的點，${say.attack(a, b)}` },
    { id: 'wall', genes: ['harmonics'], do: (i, k) => { if (!detune(i, 8 + 6 * k, 0.8)) return false; tilt(i, 0.3 * k); }, why: '同一個聲源疊成三份，左右各差十音分上下' },
    { id: 'sat', genes: ['grain'], do: (i, k) => drive(i, (mainOf(i).recipe.drive ?? 0) + 0.3 + 0.6 * k), why: '用飽和補出更多泛音，小聲時也聽得見' },
    { id: 'front', genes: ['space'], do: (i) => { if (wetOf(i, 'reverb') < 0.12 && wetOf(i, 'delay') < 0.1) return false; i.fx = i.fx.flatMap((f) => (f.kind === 'delay' ? [] : [f.kind === 'reverb' ? { ...f, wet: f.wet * 0.2, p: { ...f.p, size: Math.min(f.p.size, 1) } } : f])); }, why: '房間縮小到五分之一，站到你面前' },
    { id: 'octave', genes: ['harmonics'], do: (i, k) => { reshape(i, (p) => (Math.abs(p.ratio - Math.round(p.ratio)) < 0.03 && p.ratio > 1.5 && p.ratio < 9 ? { ...p, amplitude: p.amplitude * (1.3 + 1.3 * k) } : p), true); addPartials(i, [{ ratio: 2, amplitude: 0.6 }, { ratio: 3, amplitude: 0.45 }, { ratio: 4, amplitude: 0.4 }, { ratio: 5, amplitude: 0.3 }], 0.4 + 0.5 * k); }, why: '第 2 到第 8 根泛音變大，音高更容易被抓到' },
  ] },
  { id: 'stranger', name: '更陌生', about: '還認得出來，但是哪裡不對。', min: 3, goal: (_a, _b, pa, pb) => { let d = 0; pa.spec.forEach((s, k) => s.forEach((x, j) => { d = Math.max(d, Math.abs(x - pb.spec[k][j])); })); return d > 8 || sum(pb) - sum(pa) > 4 || pb.env.some((x, k) => Math.abs(x - pa.env[k]) > 9); }, moves: [
    { id: 'stretch', genes: ['harmonics'], do: (i, k) => reshape(i, (p) => ({ ...p, ratio: p.ratio <= 1.02 ? p.ratio : p.ratio ** (1.02 + 0.1 * k), amplitude: p.amplitude * 1.2 })), why: '泛音的間隔被拉開，音高還在，但不再是任何一種弦或管' },
    { id: 'squeeze', genes: ['harmonics'], do: (i, k) => reshape(i, (p) => ({ ...p, ratio: p.ratio <= 1.02 ? p.ratio : p.ratio ** (0.97 - 0.09 * k), amplitude: p.amplitude * 1.2 })), why: '泛音往下擠在一起，像被壓扁的鐘' },
    { id: 'backwards', genes: ['envelope'], do: (i, k) => { sustain(i, 1); each(i, (r) => { r.env.a = 0.5 + 0.7 * k; r.env.s = 1; r.env.r = 0.03; }); }, why: '倒著活：慢慢長大，放開的瞬間消失' },
    { id: 'mask', genes: ['filter'], do: (i, k) => { const f = f0Of(i); resonate(i, f * 1.02, 2, -14 * k - 4); resonate(i, f * 3.6, 6, 12); resonate(i, f * 7.3, 8, 8 + 6 * k); }, why: '把基音藏起來，換兩個不相干的共鳴站到前面' },
    { id: 'wobble', genes: ['motion', 'grain'], do: (i, k, r) => { effect(i, 'tape', { wow: 0.55 + 0.4 * k, flutter: 0.5, dull: 5200 }, 1); vibrato(i, r.range(0.4, 0.9), 25 + 30 * k, 0); }, why: '音高慢慢漂走再回來，像轉速不穩的錄音帶' },
    { id: 'phase', genes: ['motion'], do: (i, k, r) => { effect(i, 'phaser', { rate: r.range(0.1, 0.3), depth: 0.9, back: 0.55 }, 0.6 + 0.2 * k); effect(i, 'tremolo', { rate: 0.7, spread: 1 }, 0.3 + 0.4 * k); }, why: '有洞在聲音裡面移動，左右輪流變淡' },
    { id: 'steel', genes: ['harmonics', 'space'], do: (i, k) => { const r = mainOf(i).recipe; if (r.layers.length > 7) return false; r.layers.push({ kind: 'fm', carrier: 2.005, ratio: 3.37, index: 1 + 2 * k, indexSustain: 0.35, indexDecay: 0.7, gain: 0.45 * refOf(r) }); effect(i, 'delay', { beats: 0.125, back: 0.6, tone: 5000, cross: 0.2 }, 0.3); }, why: '多一個不合音階的金屬影子，在很窄的管子裡回響' },
  ] },
  { id: 'wild', name: '更實驗', about: '一次改掉一件根本的事。音高和音量仍在安全範圍。', min: 4, goal: (_a, _b, pa, pb) => { let d = 0; pa.spec.forEach((s, k) => s.forEach((x, j) => { d += Math.abs(x - pb.spec[k][j]); })); return d / 90 > 3 || sum(pb) - sum(pa) > 6 || pb.env.some((x, k) => Math.abs(x - pa.env[k]) > 12); }, moves: [
    { id: 'noiseflute', genes: ['grain', 'harmonics'], do: (i, k) => { const m = mainOf(i).recipe, g = refOf(m); m.layers = [...m.layers.map((l) => (l.kind === 'noise' ? l : { ...l, gain: l.gain * 0.18 })), { kind: 'noise', filter: 'bandpass', freqRatio: 1, q: 14 + 12 * k, gain: 5 * g }, { kind: 'noise', filter: 'bandpass', freqRatio: 2, q: 18, gain: 2.5 * g }].slice(-8) as typeof m.layers; }, why: '聲源換成雜訊：只留基音和高八度附近的一條縫，用風來唱音高' },
    { id: 'chop', genes: ['motion'], do: (i, k, r) => { tremolo(i, r.range(6, 9), 0.88); effect(i, 'flanger', { rate: 0.12, depth: 0.8, back: 0.6 }, 0.4 + 0.3 * k); }, why: '一個音被切成每秒好幾段，段和段之間顏色還在變' },
    { id: 'dive', genes: ['pitch', 'envelope'], do: (i, k, r) => { sustain(i, 0.7); bend(i, r.pick([-12, 12]), 0.35 + 0.5 * k); }, why: (_a, b) => `每個音都從${(mainOf(b).recipe.pitchEnv?.semis ?? 0) > 0 ? '高' : '低'}一個八度的地方飛過來` },
    { id: 'cloud', genes: ['harmonics', 'envelope'], do: (i, k, r) => { const ps = Array.from({ length: 11 }, (_, n) => ({ ratio: Math.round((1 + n * r.range(0.45, 0.72)) * 1000) / 1000, amplitude: 0.7 / (1 + n * 0.32) })); setSource(i, [{ kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }, ...ps.slice(1)], gain: 0.7 }]); sustain(i, 0.6); attack(i, 0.2 + 0.4 * k); }, why: '十根沒有規則的泛音圍著一個基音，慢慢聚過來' },
    { id: 'broken', genes: ['grain'], do: (i, k) => { effect(i, 'crush', { bits: 5 - 1.5 * k }, 0.75); drive(i, 0.5 + 0.5 * k); }, why: '壓到很少的位元再推爆，聲音碎成方塊' },
    { id: 'freeze', genes: ['space', 'envelope'], do: (i, k) => { life(i, { d: 0.3, r: 0.3, s: (s) => s * 0.1 }); effect(i, 'reverb', { size: 5, tone: 7000, pre: 0.06 }, 0.75 + 0.2 * k); }, why: '本人只出現一下，剩下全是房間記得的樣子' },
    { id: 'comb', genes: ['filter'], do: (i, k) => { const f = f0Of(i); each(i, (r) => { r.body = [2.7, 4.3, 6.1, 9.7].map((x, n) => ({ hz: Math.round(cl(f * x, 60, 13000)), q: 9, db: 10 + 5 * k - n })); r.filter = { type: 'highpass', base: 1.6, q: 1, keytrack: 0.6 }; }); }, why: '低的全部切掉，換成四個固定的尖峰，彈不同音會碰到不同的峰' },
  ] },
];
export const DIRECTIONS: Direction[] = PLANS.map(({ id, name, about }) => ({ id, name, about }));
export interface EvolveOptions { seed: number; locks?: readonly GeneId[]; /** 0…1: how far one generation goes. */ strength?: number; n?: number }
/** Three or four children, each made a different way. Fewer when locks leave too little to change: `[]` means nothing is left in that direction. */
export function evolve(i: Instrument, dir: string, o: EvolveOptions): Candidate[] {
  const p = PLANS.find((x) => x.id === dir); if (!p) return [];
  return gather(i, p.moves, { seed: o.seed, locks: o.locks, strength: o.strength, n: cl(o.n ?? 4, 1, 6), how: p.name, detail: { dir, strength: o.strength ?? 0.5, locks: [...(o.locks ?? [])] }, goal: p.goal, min: p.min });
}

/** Small changes, each inside a single gene: the neighbours of a sound. */
const NEAR: Move[] = [
  { id: 'env', genes: ['envelope'], do: (i, k, r) => { const s = r.pick([-1, 1]); each(i, (x) => { x.env.a = cl(x.env.a * 2 ** (r.range(0.4, 1.4) * k * -s), 0.001, 6); }); life(i, { d: 2 ** (s * 1.1 * k), r: 2 ** (s * 1.3 * k), own: 2 ** (s * 0.7 * k) }); }, why: (a, b) => `只動生命週期：${say.attack(a, b)}，${say.tail(a, b)}` },
  { id: 'har', genes: ['harmonics'], do: (i, k, r) => { const e = r.pick([-1, 1]) * 0.8 * k; reshape(i, (p) => ({ ...p, amplitude: p.ratio > 1.4 ? p.amplitude * p.ratio ** e * 2 ** (r.range(-1.6, 1.6) * k) : p.amplitude })); }, why: '只動泛音：每一根的大小重新分配，基音不變' },
  { id: 'fil', genes: ['filter'], do: (i, k, r) => { cutoff(i, r.pick([-1, 1]) * (0.5 + 0.9 * k)); resonate(i, f0Of(i) * r.pick([1.5, 3, 5, 8]), 1.6, r.pick([-1, 1]) * (2 + 4 * k)); }, why: '只動濾波與共鳴：切點換位置，多一個小小的峰或谷' },
  { id: 'mot', genes: ['motion'], do: (i, k, r) => { if (r.next() < 0.5) vibrato(i, r.range(3.5, 6.2), 8 + 26 * k, r.range(0.1, 0.5)); else tremolo(i, r.range(1.5, 6), 0.2 + 0.4 * k); }, why: (_a, b) => (mainOf(b).recipe.tremolo && !mainOf(_a).recipe.tremolo ? '只動律動：加一點音量起伏' : '只動律動：換一種抖法') },
  { id: 'gra', genes: ['grain'], do: (i, k, r) => { if (!has(i, (l) => l.kind === 'noise') || r.next() < 0.4) noise(i, 'bandpass', r.pick([2, 4, 7]), 1.2, 0.3 + 0.8 * k, r.next() < 0.5 ? { decay: 0.04 } : {}); else { const s = 2 ** (r.pick([-1, 1]) * (1 + 1.6 * k)); air(i, s); hits(i, s); } }, why: (a, b) => { const n = (i: Instrument) => voices(i).reduce((s, l) => s + l.recipe.layers.reduce((q, x) => q + (x.kind === 'noise' ? x.gain : 0), 0), 0); return `只動顆粒：${n(b) > n(a) ? '雜訊和碰撞多一點' : '雜訊和碰撞少一點'}`; } },
  { id: 'spa', genes: ['space'], do: (i, k, r) => effect(i, 'reverb', { size: r.range(0.6, 3.2), tone: r.range(2500, 8000) }, cl(wetOf(i, 'reverb') + r.range(0.1, 0.35) * (0.6 + k), 0.05, 0.6)), why: '只動空間：換一個房間' },
  { id: 'pit', genes: ['pitch'], do: (i, k, r) => bend(i, r.pick([-1, 1]) * (0.4 + 1.6 * k), r.range(0.04, 0.12)), why: (_a, b) => `只動音高：起音時從${(mainOf(b).recipe.pitchEnv?.semis ?? 0) > 0 ? '上' : '下'}面一點點滑進來` },
];
/** Small variations, one gene at a time (`gene` limits it to that one). Each candidate comes from a different gene, or a different roll of the same one. */
export function mutate(i: Instrument, o: EvolveOptions & { gene?: GeneId }): Candidate[] {
  const pool = o.gene ? Array.from({ length: 6 }, () => NEAR.filter((m) => m.genes.includes(o.gene!))).flat() : NEAR;
  return gather(i, pool, { seed: o.seed, locks: o.locks, strength: o.strength ?? 0.4, n: cl(o.n ?? 4, 1, 6), how: '小小的變化', detail: o.gene ? { gene: o.gene } : {}, min: 0.7, apart: 0.7, strict: true });
}
