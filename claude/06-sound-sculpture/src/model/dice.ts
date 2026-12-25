/** Sound dice: ten purposes, each with a reason. The seed picks among designed moves; nothing here is a free throw of parameters. */
import { makeRng } from '@core/domain/rng';
import type { Instrument } from '@kit/instrument';
import { FAMILIES } from '../library/families';
import { skinOf } from '../library/skins';
import { distance, factsOf, printOf } from './acoustics';
import { mutate } from './evolve';
import { GENE_IDS, sameGene, takeGene } from './genes';
import { SHAPES } from './harmonics';
import { attack, bend, cl, cutoff, detune, drive, each, effect, f0Of, gather, hits, life, mainOf, noise, resonate, reshape, say, setSource, shuffle, sustain, sweep, tilt, tremolo, vibrato, voices, wander, wetOf, type Gate, type Move } from './moves';
import type { Candidate, GeneId, SoundProject } from './types';

export type Seat = SoundProject['context']['seat'];
export interface DiceDef { id: string; name: string; about: string; /** Asks for one more choice: a material family or a seat in the arrangement. */ needs?: 'family' | 'seat' }
export const DICE: DiceDef[] = [
  { id: 'sibling', name: '同一家的兄弟', about: '留在同一個家族，一次只動一個基因。' },
  { id: 'shell', name: '同樣的一生，換一副嗓子', about: '起音到尾音完全不變，只換泛音。' },
  { id: 'stir', name: '波形不動，讓它活起來', about: '聲源不變，找一種讓它動的方式。' },
  { id: 'tail', name: '換一條尾巴', about: '開頭和材質不變，只改放開之後和周圍的空間。' },
  { id: 'material', name: '借一種材質', about: '從你選的材質家族借表面、共鳴或泛音。', needs: 'family' },
  { id: 'seat', name: '為一個位置而做', about: '主旋律、和聲、低音或應答，各有各需要的樣子。', needs: 'seat' },
  { id: 'contrast', name: '相反的那個', about: '先量出它現在的個性，再往反方向走。' },
  { id: 'stranger', name: '去陌生的家族', about: '和離它最遠的聲音交換一兩樣特質。' },
  { id: 'lab', name: '有限度的實驗', about: '一次改掉一件根本的事，音量和音高仍然安全。' },
  { id: 'player', name: '換一位演奏者', about: '同一段旋律、幾乎同一個聲音，手勢和語氣不同。' },
];
export interface RollOptions { seed: number; locks?: readonly GeneId[]; /** The sound library, or any sounds to draw from. */ pool: Instrument[]; family?: string; seat?: Seat; n?: number; strength?: number }
const put = (i: Instrument, x: Instrument) => { Object.assign(i, structuredClone(x)); };
/** Take genes of a pool sound as a move. */
const borrow = (q: Instrument, genes: GeneId[], why: string): Move => ({ id: `${genes[0]}<${q.id}`, genes, do: (i) => { if (genes.every((g) => sameGene(i, q, g))) return false; let x = i; for (const g of genes) x = takeGene(q, x, g); put(i, x); }, why });
const nameOf = (id: string) => FAMILIES.find((f) => f.id === id)?.name ?? id;

/** A slow movement does nothing to a sound that is gone in a moment: there it has to fit one turn inside the sound. */
const pace = (i: Instrument, hz: number) => { const f = factsOf(i).fall20; return f > 0.9 || voices(i).some((l) => l.recipe.env.s > 0.2) ? hz : cl(Math.max(hz, 0.8 / Math.max(0.08, f)), 0.1, 9); };
const rateOf = (i: Instrument) => mainOf(i).recipe;
const STIR: Move[] = [
  { id: 'vib', genes: ['motion'], do: (i, k, r) => vibrato(i, r.range(4.8, 5.8), 14 + 26 * k, 0.4), why: '加上晚一點才出現的抖音：音高在動' },
  { id: 'breathe', genes: ['motion'], do: (i, k, r) => tremolo(i, pace(i, r.range(0.25, 0.6)), 0.4 + 0.4 * k), why: (_a, b) => ((rateOf(b).tremolo?.rate ?? 0) < 1 ? '音量慢慢呼吸，幾秒一次' : '聲音很短，所以讓音量在裡面起伏一次') },
  { id: 'shiver', genes: ['motion'], do: (i, k, r) => tremolo(i, r.range(4.5, 7), 0.3 + 0.45 * k), why: '音量快速起伏，像轉動的扇葉' },
  { id: 'swim', genes: ['motion'], do: (i, k, r) => { effect(i, 'chorus', { rate: r.range(0.2, 0.6), depth: 0.7 }, 0.4 + 0.3 * k); }, why: '疊上微微錯開的分身，聲音在水裡游' },
  { id: 'sweep', genes: ['motion'], do: (i, k, r) => { if (!mainOf(i).recipe.filter) return false; wander(i, pace(i, r.range(0.2, 0.7)), 1300 + 1500 * k); }, why: '濾波器自己開合，亮度一直在變' },
  { id: 'phase', genes: ['motion'], do: (i, k, r) => { effect(i, 'phaser', { rate: Math.min(5, pace(i, r.range(0.12, 0.5))), depth: 0.8, back: 0.4 }, 0.5 + 0.25 * k); }, why: '幾個凹洞在頻譜裡上下移動' },
  { id: 'pan', genes: ['motion'], do: (i, k, r) => { effect(i, 'tremolo', { rate: pace(i, r.range(0.4, 1.4)), spread: 1 }, 0.4 + 0.4 * k); }, why: '左右輪流變大聲，在頭的兩邊走動' },
];
const TAIL: Move[] = [
  { id: 'short', genes: ['space'], do: (i, k) => { if (wetOf(i, 'reverb') < 0.08 && wetOf(i, 'delay') < 0.08) return false; i.fx = i.fx.filter((f) => f.kind !== 'reverb' && f.kind !== 'delay'); if (k < 0.4) effect(i, 'reverb', { size: 0.5, tone: 6000 }, 0.12); }, why: '把房間拿掉，放開就沒有了' },
  { id: 'hall', genes: ['space'], do: (i, k) => effect(i, 'reverb', { size: 3 + 2 * k, tone: 4800, pre: 0.03 }, 0.4 + 0.3 * k), why: '放開之後，整個大廳替它說完' },
  { id: 'dark', genes: ['space'], do: (i, k) => effect(i, 'reverb', { size: 2.4, tone: 1300, pre: 0 }, 0.45 + 0.3 * k), why: '尾巴沉到暗的地方，只剩低的部分' },
  { id: 'steps', genes: ['space'], do: (i, k, r) => effect(i, 'delay', { beats: r.pick([0.5, 0.75]), back: 0.4 + 0.2 * k, tone: 2800, cross: 0.8 }, 0.35 + 0.15 * k), why: '尾巴變成一步一步走遠的回聲' },
  { id: 'pipe', genes: ['space'], do: (i, k) => effect(i, 'delay', { beats: 0.125, back: 0.55 + 0.15 * k, tone: 4200, cross: 0.3 }, 0.4), why: '尾巴在很窄的地方來回撞' },
  { id: 'linger', genes: ['envelope'], do: (i, k) => each(i, (r) => { r.env.r = cl(Math.max(r.env.r, 0.4) * (2 + 3 * k), 0.8, 6); }), why: (a, b) => `放開後捨不得走，${say.tail(a, b)}` },
  { id: 'cut', genes: ['envelope', 'space'], do: (i) => { each(i, (r) => { r.env.r = 0.02; }); i.fx = i.fx.filter((f) => f.kind !== 'reverb' && f.kind !== 'delay'); }, why: '放開的瞬間就剪斷，乾乾淨淨' },
];
const SEATS: Record<Seat, Move[]> = {
  melody: [
    { id: 'sing', genes: ['envelope', 'motion'], do: (i, k) => { sustain(i, 0.75); attack(i, 0.02 + 0.03 * k); vibrato(i, 5.2, 14 + 18 * k, 0.4); }, why: '旋律要撐得住長音：持續拉高，長音晚一點才抖' },
    { id: 'front', genes: ['filter'], do: (i, k) => { resonate(i, 2700, 0.8, 4 + 5 * k); resonate(i, 320, 0.8, -3 - 3 * k); }, why: '旋律要站在前面：2700 Hz 推出來，中低讓給和弦' },
    { id: 'lead', genes: ['touch', 'harmonics'], do: (i, k) => { i.play.voices = 'mono'; i.play.glide = 0.05 + 0.05 * k; tilt(i, 0.5 * k); detune(i, 6, 0.6); }, why: '一次一個音、會滑，聲源疊成三份，線條比較粗' },
    { id: 'say', genes: ['grain', 'envelope'], do: (i, k) => { attack(i, 0.006, 'atMost'); noise(i, 'bandpass', 5, 1, 0.6 + 0.6 * k, { decay: 0.03 }); life(i, { r: 0.7 }); }, why: '每個音都像說出一個字：開頭清楚，後面不拖' },
    { id: 'halo', genes: ['space'], do: (i, k) => { effect(i, 'delay', { beats: 0.75, back: 0.35, tone: 2600, cross: 0.8 }, 0.25 + 0.15 * k); effect(i, 'reverb', { size: 1.6, tone: 4500, pre: 0.03 }, 0.2); }, why: '本人很近，後面有回聲替長音填滿空隙' },
  ],
  harmony: [
    { id: 'bed', genes: ['envelope'], do: (i, k) => { sustain(i, 0.7); attack(i, 0.12 + 0.25 * k); life(i, { r: 1.6 }); }, why: '和弦在後面撐著：慢慢進來，換和弦時互相接住' },
    { id: 'hole', genes: ['filter'], do: (i, k) => { resonate(i, 2400, 0.7, -5 - 6 * k); resonate(i, 110, 0.7, -5); cutoff(i, -0.5 * k); }, why: '挖出兩個位置：2400 Hz 給旋律，110 Hz 給低音' },
    { id: 'wide', genes: ['motion', 'touch'], do: (i, k) => { effect(i, 'chorus', { rate: 0.4, depth: 0.7 }, 0.45 + 0.25 * k); i.play.voices = 'poly'; i.play.polyphony = Math.max(8, i.play.polyphony); }, why: '往左右攤開，中間留給主旋律，一次可以按很多音' },
    { id: 'pulse', genes: ['envelope', 'filter'], do: (i, k) => { attack(i, 0.005, 'atMost'); life(i, { d: 0.5, s: (s) => s * 0.35, r: 0.6 }); sweep(i, 1.5 + 2 * k, 0.2, 3); }, why: '短短的和弦，可以打節奏，不會糊成一片' },
    { id: 'thin', genes: ['harmonics'], do: (i, k) => { reshape(i, (p) => ({ ...p, amplitude: p.ratio > 1.4 ? p.amplitude * p.ratio ** (-0.9 * k) : p.amplitude })); }, why: '泛音變少，三四個音疊在一起還是乾淨' },
  ],
  bass: [
    { id: 'root', genes: ['harmonics'], do: (i, k) => { setSource(i, [{ kind: 'partials', partials: [{ ratio: 1, amplitude: 1 }, { ratio: 2, amplitude: 0.3 + 0.2 * k }, { ratio: 3, amplitude: 0.14 }, { ratio: 4, amplitude: 0.07 }], gain: 0.8 }]); }, why: '只留四根泛音，基音最大，低音的音高最清楚' },
    { id: 'grip', genes: ['envelope', 'touch'], do: (i, k) => { attack(i, 0.006, 'atMost'); each(i, (r) => { r.env.r = 0.07; r.env.s = Math.max(0.45, r.env.s * 0.8); r.env.d = Math.min(r.env.d, 0.9 - 0.4 * k); }); i.play.voices = 'mono'; }, why: '一次一個音，放開就停，節奏抓得緊' },
    { id: 'dark', genes: ['filter'], do: (i, k) => { cutoff(i, -1.2 - k, { floor: 1.6 }); resonate(i, 90, 0.8, 4 + 2 * k); }, why: '上面切掉，下面墊厚，不搶別人的位置' },
    { id: 'finger', genes: ['grain', 'filter'], do: (i, k) => { noise(i, 'bandpass', 9, 1, 0.5 + 0.5 * k, { decay: 0.015 }); sweep(i, 2.5, 0.14, 2.6); drive(i, 0.15 + 0.2 * k); }, why: '開頭有手指碰到的一下，在小喇叭上也聽得到拍子' },
    { id: 'slide', genes: ['touch', 'pitch'], do: (i, k) => { i.play.voices = 'mono'; i.play.glide = 0.07 + 0.08 * k; bend(i, -0.5 - k, 0.05); }, why: '相連的音滑過去，每個音從下面一點點上來' },
  ],
  answer: [
    { id: 'small', genes: ['envelope'], do: (i, k) => { attack(i, 0.005, 'atMost'); life(i, { d: 0.45, r: 0.5, s: (s) => s * (0.3 - 0.2 * k), own: 0.6 }); }, why: '回一句就好：短，不佔住下一句的位置' },
    { id: 'there', genes: ['space'], do: (i, k) => { effect(i, 'reverb', { size: 2.6, tone: 3200, pre: 0.01 }, 0.4 + 0.25 * k); effect(i, 'pan', { at: 0.45 }, 1); }, why: '從右後方回答，和主旋律隔著一段距離' },
    { id: 'high', genes: ['harmonics', 'filter'], do: (i, k) => { reshape(i, (p) => (p.ratio < 1.5 ? { ...p, amplitude: p.amplitude * 0.5 } : p), true); resonate(i, f0Of(i) * 5, 1, 5 + 3 * k); resonate(i, f0Of(i), 0.7, -5); }, why: '重心往上移，和主旋律的音色分得開' },
    { id: 'curious', genes: ['pitch', 'motion'], do: (i, k) => { bend(i, -1.5 - 2 * k, 0.09); vibrato(i, 6.2, 16 + 20 * k, 0.15); }, why: '語氣像在問問題：從下面往上，尾巴抖一下' },
    { id: 'echo', genes: ['space', 'grain'], do: (i, k) => { effect(i, 'delay', { beats: 0.5, back: 0.5, tone: 2000, cross: 1 }, 0.4 + 0.1 * k); hits(i, 0.5); effect(i, 'tape', { wow: 0.3, flutter: 0.2, dull: 4200 }, 1); }, why: '像從舊錄音帶傳回來的回答' },
  ],
};
const PLAYERS: Move[] = [
  { id: 'legato', genes: ['touch', 'envelope'], do: (i, k) => { i.play.voices = 'mono'; i.play.glide = 0.06 + 0.07 * k; sustain(i, 0.7); attack(i, 0.04); life(i, { r: 1.2 }); }, why: '把整句連成一口氣，音和音之間滑過去' },
  { id: 'dots', genes: ['envelope', 'space'], do: (i, k) => { attack(i, 0.004, 'atMost'); life(i, { d: 0.35, r: 0.3, s: (s) => s * (0.25 - 0.15 * k), own: 0.6 }); i.fx = i.fx.map((f) => (f.kind === 'reverb' ? { ...f, wet: f.wet * 0.4 } : f)); }, why: '一顆一顆點出來，中間都留空' },
  { id: 'drama', genes: ['touch', 'filter'], do: (i, k) => { i.play.touch = 1; each(i, (r) => { r.velToBright = 0.95; }); sweep(i, 2 + 2 * k, 0.5, 3); }, why: '輕重差很多：越用力越亮，輕的地方幾乎是暗的' },
  { id: 'late', genes: ['motion'], do: (i, k, r) => { i.play.human = 0.75; i.play.seed = r.int(1, 9999); vibrato(i, 4.6, 10 + 14 * k, 0.5); }, why: '手有點鬆，每個音都差一點點，長音末端才抖' },
  { id: 'swell', genes: ['envelope', 'filter'], do: (i, k) => { sustain(i, 0.85); attack(i, 0.12 + 0.14 * k); each(i, (r) => { r.filter ??= { type: 'lowpass', base: 5, q: 0.6, keytrack: 0.8 }; if (r.filter.type === 'lowpass') { r.filter.env = -0.5; r.filter.envDecay = 0.8; } }); }, why: '每個音都從小長到大，不敲門就走進來' },
  { id: 'shy', genes: ['touch', 'filter', 'grain'], do: (i, k) => { i.play.touch = 0.25; cutoff(i, -0.9 * k - 0.3); hits(i, 0.3); }, why: '一直輕輕的，用力也不會大聲，把亮的部分藏起來' },
  { id: 'tease', genes: ['pitch', 'motion'], do: (i, k) => { bend(i, -1 - 1.6 * k, 0.12); vibrato(i, 5.8, 20 + 20 * k, 0.12); }, why: '每個音都從下面勾上來，一站穩馬上就抖' },
];

function plan(i: Instrument, id: string, o: RollOptions): { moves: Move[]; extra: GeneId[]; gate?: Partial<Gate> } | null {
  const r = makeRng(o.seed ^ 0x51ed270b), others = o.pool.filter((q) => q.id !== i.id), some = (xs: Instrument[], n: number) => shuffle(xs, r).slice(0, n);
  switch (id) {
    case 'shell': { const kin = some(others.filter((q) => voices(q).some((l) => l.recipe.layers.some((s) => s.kind !== 'noise'))), 7).map((q) => borrow(q, ['harmonics'], `泛音借自「${q.name}」，其他都是原本的`)); const own: Move[] = shuffle(SHAPES.filter((s) => s.id !== 'empty' && s.id !== 'bell'), r).slice(0, 4).map((s) => ({ id: `shape:${s.id}`, genes: ['harmonics'] as GeneId[], do: (x: Instrument) => setSource(x, [{ kind: 'partials', partials: s.bars.amp.flatMap((amplitude, k) => (amplitude > 0.002 ? [{ ratio: k + 1, amplitude }] : [])), gain: 0.6 }]), why: `泛音換成「${s.name}」的排列，其他都是原本的` })); return { moves: [...kin, ...own], extra: GENE_IDS.filter((g) => g !== 'harmonics') }; }
    case 'stir': return { moves: STIR, extra: ['harmonics', 'envelope', 'pitch', 'layers'] };
    case 'tail': return { moves: TAIL, extra: ['harmonics', 'filter', 'pitch', 'grain', 'layers', 'motion', 'touch'], gate: { min: 1.1, apart: 1 } };
    case 'material': { const fam = o.family ?? r.pick(FAMILIES.filter((f) => f.kind === 'material')).id, skin = FAMILIES.find((f) => f.id === fam)?.skin, kin = others.filter((q) => q.family === fam), src = kin.length > 1 ? kin : [...kin, ...others.filter((q) => !kin.includes(q) && skinOf(q) === skin)].slice(0, 4), n = nameOf(fam); return { moves: src.flatMap((q) => [borrow(q, ['grain', 'filter'], `借「${n}」的表面和共鳴，來自「${q.name}」`), borrow(q, ['harmonics', 'filter'], `借「${n}」的聲源和共鳴，來自「${q.name}」，長短還是原本的`), borrow(q, ['envelope', 'grain'], `借「${n}」的脾氣：起音、長短和碰撞，來自「${q.name}」`), borrow(q, ['harmonics', 'envelope', 'grain'], `整個身體換成「${q.name}」，手勢和房間還是原本的`), borrow(q, ['motion', 'space', 'filter'], `借「${n}」動的方式、共鳴和它待的地方，來自「${q.name}」`)]), extra: [] }; }
    case 'seat': return { moves: SEATS[o.seat ?? 'melody'], extra: [] };
    case 'contrast': {
      const f = factsOf(i), bright = f.centroid / f0Of(i) > 2, long = f.fall20 > 0.7, soft = f.attack > 0.04, dry = wetOf(i, 'reverb') < 0.2, clean = f.noise + f.odd < 0.08, still = !voices(i).some((l) => l.recipe.vibrato || l.recipe.tremolo || (l.recipe.filterLfo && l.recipe.filter));
      return { extra: [], moves: [
        { id: 'light', genes: ['filter', 'harmonics'], do: (x, k) => { if (bright) { cutoff(x, -2 - k); tilt(x, -0.7); } else { cutoff(x, 1.5 + k); tilt(x, 0.9); resonate(x, 3200, 0.7, 5); } }, why: bright ? '它原本偏亮，這個很暗' : '它原本偏暗，這個很亮' },
        { id: 'time', genes: ['envelope'], do: (x, k) => { if (long) life(x, { d: 0.25, r: 0.15, s: (s) => s * 0.1, own: 0.35 }); else { sustain(x, 0.6); life(x, { d: 3 + 2 * k, r: 4, own: 2.5 }); } }, why: long ? '它原本很長，這個一下就沒了' : '它原本很短，這個一直留著' },
        { id: 'edge', genes: ['envelope', 'grain'], do: (x, k) => { if (soft) { attack(x, 0.002, 'atMost'); noise(x, 'bandpass', 6, 1, 1 + k, { decay: 0.02 }); } else { attack(x, 0.18 + 0.3 * k); sustain(x, 0.5); hits(x, 0.05); } }, why: soft ? '它原本慢慢進來，這個一碰就到' : '它原本一碰就響，這個慢慢浮上來' },
        { id: 'room', genes: ['space'], do: (x, k) => { if (dry) effect(x, 'reverb', { size: 4, tone: 5000, pre: 0.02 }, 0.55 + 0.25 * k); else x.fx = x.fx.filter((q) => q.kind !== 'reverb' && q.kind !== 'delay'); }, why: dry ? '它原本貼在耳邊，這個在很大的地方' : '它原本在房間裡，這個貼在耳邊' },
        { id: 'skin', genes: ['grain', 'motion'], do: (x, k) => { if (clean) { noise(x, 'bandpass', 3, 1, 1 + 1.2 * k); drive(x, 0.5); } else { each(x, (q) => { q.layers = q.layers.filter((l) => l.kind !== 'noise' || q.layers.length === 1); delete q.drive; }); x.fx = x.fx.filter((q) => !['drive', 'crush', 'tape'].includes(q.kind)); } }, why: clean ? '它原本很乾淨，這個滿是摩擦' : '它原本有很多顆粒，這個光溜溜的' },
        { id: 'pulse', genes: ['motion'], do: (x, k) => { if (still) { tremolo(x, 5.5, 0.6 + 0.3 * k); vibrato(x, 5.5, 30, 0); } else each(x, (q) => { delete q.vibrato; delete q.tremolo; delete q.filterLfo; }); if (!still) x.fx = x.fx.filter((q) => !['chorus', 'flanger', 'phaser', 'tremolo'].includes(q.kind)); }, why: still ? '它原本站著不動，這個一直在抖' : '它原本一直在動，這個完全靜止' },
      ] };
    }
    case 'stranger': { const p = printOf(i), far = others.map((q) => ({ q, d: distance(p, printOf(q)) + r.range(0, 5) })).sort((a, b) => b.d - a.d).slice(0, 7).map((x) => x.q); return { extra: [], gate: { min: 3, apart: 2.4 }, moves: far.map((q, k) => borrow(q, ([['harmonics'], ['envelope', 'motion'], ['filter', 'grain'], ['harmonics', 'filter'], ['grain', 'envelope'], ['harmonics', 'motion'], ['envelope', 'space']] as GeneId[][])[k % 7], `從離它很遠的「${q.name}」借來${['泛音', '長短和動作', '共鳴和表面', '泛音和共鳴', '表面和長短', '泛音和動作', '長短和房間'][k % 7]}`)) }; }
    case 'player': return { moves: PLAYERS, extra: ['harmonics', 'layers'], gate: { min: 0.8, apart: 0.8 } };
  } return null;
}
/**
 * Three or four sounds for a purpose. With no sound to start from, each one starts from a different sound of the pool.
 * Fewer (or none) when the locks leave nothing to change for this purpose.
 */
export function roll(i: Instrument | null, purpose: string, o: RollOptions): Candidate[] {
  const def = DICE.find((d) => d.id === purpose), n = cl(o.n ?? 4, 1, 6); if (!def) return [];
  if (!i) {
    const r = makeRng(o.seed), fits = (q: Instrument) => (purpose === 'seat' ? q.roles.includes(({ melody: 'lead', harmony: 'harmony', bass: 'bass', answer: 'answer' } as const)[o.seat ?? 'melody']) || (o.seat === 'harmony' && q.roles.includes('pad')) : purpose === 'material' && o.family ? q.family === o.family : true), first = o.pool.filter(fits), list = shuffle(first.length ? first : o.pool, r), out: Candidate[] = [], seen = [] as ReturnType<typeof printOf>[];
    for (let k = 0; k < list.length * 2 && out.length < n; k++) { const base = list[k % list.length], c = roll(base, purpose, { ...o, seed: (o.seed + k * 7919) >>> 0, n: 1, pool: o.pool })[0]; if (!c) continue; const p = printOf(c.inst); if (seen.some((x) => distance(x, p) < 1.8)) continue; seen.push(p); out.push({ ...c, why: `從「${base.name}」出發：${c.why}` }); } return out;
  }
  const locks = o.locks ?? [], gate: Gate = { seed: o.seed, locks, n, strength: o.strength, how: def.name, detail: { dice: purpose, ...(o.family ? { family: o.family } : {}), ...(o.seat ? { seat: o.seat } : {}) } };
  if (purpose === 'sibling') return mutate(i, { seed: o.seed, locks, n, strength: o.strength ?? 0.5 });
  if (purpose === 'lab') return gather(i, LAB, { ...gate, min: 2.5 });
  const p = plan(i, purpose, o); return p ? gather(i, p.moves, { ...gate, ...p.gate, locks: [...new Set([...locks, ...p.extra])] }) : [];
}
const LAB: Move[] = [
  { id: 'reverse', genes: ['envelope'], do: (i, k) => { sustain(i, 1); each(i, (r) => { r.env = { ...r.env, a: 0.35 + 0.7 * k, s: 1, r: 0.03 }; }); }, why: '把時間倒過來：慢慢長大，放開就斷' },
  { id: 'primes', genes: ['harmonics'], do: (i, k) => setSource(i, [{ kind: 'partials', partials: [1, 2, 3, 5, 7, 11, 13].map((n) => ({ ratio: n, amplitude: 1 / n ** (0.9 - 0.4 * k) })), gain: 0.6 }]), why: '只用質數的泛音：1、2、3、5、7、11、13' },
  { id: 'gold', genes: ['harmonics'], do: (i, k) => setSource(i, [{ kind: 'partials', partials: Array.from({ length: 7 }, (_, n) => ({ ratio: Math.round(1.618 ** n * 1000) / 1000, amplitude: 0.9 ** n * (n ? 0.4 + 0.3 * k : 1) })), gain: 0.6 }]), why: '每根泛音是前一根的 1.618 倍，音高還在，和聲關係不見了' },
  { id: 'narrow', genes: ['filter'], do: (i, k) => { each(i, (r) => { r.filter = { type: 'bandpass', base: 3 + 2 * k, q: 3 + 4 * k, keytrack: 0.3 }; r.body = []; }); }, why: '只從一條窄窄的縫裡聽它' },
  { id: 'machine', genes: ['motion'], do: (i, k, r) => { tremolo(i, r.pick([8, 10, 12]), 0.75 + 0.15 * k); }, why: '每秒切成好幾格，變成機器的節拍' },
  { id: 'fall', genes: ['pitch'], do: (i, k, r) => bend(i, r.pick([-7, 7, 12]), 0.15 + 0.25 * k), why: (_a, b) => `每個音從 ${Math.abs(mainOf(b).recipe.pitchEnv?.semis ?? 0)} 個半音外滑進來` },
  { id: 'dust', genes: ['grain'], do: (i, k) => { effect(i, 'crush', { bits: 5.5 - 1.5 * k }, 0.7); noise(i, 'highpass', 7, 0.5, 0.15 + 0.2 * k); }, why: '壓低解析度，上面撒一層灰' },
  { id: 'tunnel', genes: ['space'], do: (i, k) => { effect(i, 'delay', { beats: 0.125, back: 0.58, tone: 3000, cross: 0.1 }, 0.4 + 0.15 * k); effect(i, 'reverb', { size: 4, tone: 1800 }, 0.45); }, why: '放進一條很長的管子' },
];
