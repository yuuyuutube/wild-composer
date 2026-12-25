/**
 * ROOT & BEYOND: fifteen ways to use a bass, from the plainest to the strangest. Each one is a clear idea written as a figure
 * (the library's own notation, so it follows any song) or as a line chosen for one purpose.
 */
import { BAR, BEAT, mod, type Feel } from '@kit/theory';
import type { Note } from '@kit/types';
import { drafts } from './cell';
import { bars, beats, clamp, clock, commit, compose, distinct, E8, feet, grid, harmAt, harmFor, harms, hash, keyOf, pedals, place, pulse, room, S16, take, taste, tune, unclock, type Draft, type Harm, type Slot } from './core';
import { onsets, toSlots } from './lock';
import type { Adapt, Ask, Cell, CellNote, MethodDef, MethodId, Take } from './types';

export const METHODS: MethodDef[] = [
  { id: 'root', name: '根音支撐', use: '讓和弦站穩，把空間留給旋律跟鼓。', needs: '知道和弦就行。', limits: '只有根音，走向全靠和弦本身；和弦少的歌會顯得平。' },
  { id: 'octave', name: '根音和八度', use: '同一個音跳上跳下，不改和聲就有彈性。', needs: '適合舞曲、放克，速度中等以上。', limits: '高的那個音會往上占位置，旋律很低時容易打架。' },
  { id: 'fifth', name: '根音和五度', use: '最安全的第二個音，替根音撐出寬度。', needs: '幾乎所有和弦都行；減五和弦會自動用減五度。', limits: '聽不出大調還是小調，色彩要靠其他聲部。' },
  { id: 'third', name: '三音和其他和弦音', use: '低音自己就說出和弦的明暗。', needs: '要知道和弦是大是小。', limits: '很低的三音跟左手和弦疊在一起會混濁，所以三音放高一點。' },
  { id: 'inversion', name: '換一個底', use: '和弦不變，改用三音或五音當最低音，讓低音線變順。', needs: '和弦換得夠多，才有路可以順。', limits: '和弦的重心會變輕；歌的開頭跟結尾通常還是回到根音。' },
  { id: 'arpeggio', name: '拆開和弦', use: '一個音一個音把和弦走一遍，低音變成伴奏的主力。', needs: '伴奏不要已經在做一樣的分解。', limits: '音多，會吃掉旋律的空間。' },
  { id: 'passing', name: '順著音階走過去', use: '用中間的音，把這個和弦的根音連到下一個。', needs: '兩個和弦之間要有至少一拍可以走。', limits: '經過的音放在弱拍，停太久會跟和弦摩擦。' },
  { id: 'chromatic', name: '半音靠近', use: '下一個和弦前，從隔壁半音滑進去，方向感很強。', needs: '後面要真的接到目標音。', limits: '每個和弦都用就不稀奇了；安靜的歌少用。' },
  { id: 'neighbor', name: '鄰音', use: '離開一步又回來，停在原地也有動作。', needs: '一個和弦停得比較久的地方最好用。', limits: '不會往前推，想推進要換別的方法。' },
  { id: 'pedal', name: '底下不動', use: '和弦在上面換，低音守住同一個音，累積張力。', needs: '選一個跟大部分和弦合得來的音。', limits: '有些和弦會跟它摩擦，那是效果；太久會悶。' },
  { id: 'ostinato', name: '一直重複', use: '同一句低音不斷回來，變成歌的記號。', needs: '和弦最好不要太多，或都在同一個調裡。', limits: '和弦走太遠時，同一句會撞音，要換成跟著和弦移動的版本。' },
  { id: 'descend', name: '往下走', use: '低音一路往下，常讓人覺得沉下來或慢慢放開。', needs: '至少三個和弦，才聽得出一路往下。', limits: '會用到轉位；到底了要跳回高處重新開始。' },
  { id: 'ascend', name: '往上走', use: '低音一路往上，適合推向副歌。', needs: '至少三個和弦。', limits: '越高越輕，到了最重的地方要再落下來。' },
  { id: 'song', name: '自己唱一條', use: '低音有句子、有呼吸，可以單獨哼出來。', needs: '旋律有留白，或旋律比較高。', limits: '跟主旋律同時很忙時會互搶，所以旋律忙的地方它會讓開。' },
  { id: 'free', name: '自由和實驗', use: '大跳、錯位、滑音、長長的空白，找一個沒聽過的方向。', needs: '願意先不管它合不合理。', limits: '不保證聽起來安穩；根音只在關鍵的地方出現。' },
];

const cell = (id: string, notes: CellNote[], x: Partial<Cell> = {}): Cell => ({ id, name: id, role: 'support', styles: [], feel: 'straight' as Feel, bpm: [40, 200], bars: Math.max(1, Math.ceil(Math.max(...notes.map((n) => n[0] + 0.01)) / 4)), adapt: 'chord' as Adapt, notes, near: 37, range: [28, 52], sounds: [], lock: 'anchor', hint: '', license: '', ...x });
/** [id, name, why, notes, options] */
type Fig = [string, string, string, CellNote[], Partial<Cell>?];
const A = 0.84, B = 0.74, C = 0.66;
const FIGS: Partial<Record<MethodId, Fig[]>> = {
  octave: [
    ['up', '低高低高', '低音在拍子上，高八度在反拍，八分音符一路彈。', [[0, 0.5, '1', A], [0.5, 0.4, '1+', C, 'staccato'], [1, 0.5, '1', B], [1.5, 0.4, '1+', C, 'staccato'], [2, 0.5, '1', A], [2.5, 0.4, '1+', C, 'staccato'], [3, 0.5, '1', B], [3.5, 0.4, '1+', C, 'staccato']]],
    ['jump', '跳一下就好', '第一拍穩穩踩住，後面才跳上八度，留著空隙。', [[0, 1.5, '1', A], [2.5, 0.5, '1+', B, 'accent'], [3, 0.75, '1', B]]],
    ['slow', '慢慢上下', '一小節只有兩個音，一低一高，像慢慢呼吸。', [[0, 1.9, '1', B], [2, 1.9, '1+', C, 'legato']]],
  ],
  fifth: [
    ['two', '一低一五', '第一拍根音，第三拍往下找五度，很穩。', [[0, 1.8, '1', A], [2, 1.8, '5-', B]]],
    ['dot', '帶一個小跳步', '根音拉長，五度提早半拍進來，有一點往前。', [[0, 1.45, '1', A], [1.5, 0.5, '5', B], [2, 1.45, '5', B], [3.5, 0.45, '1', C]]],
    ['wide', '根、五、八', '根音、五度、八度往上打開，再從五度回來。', [[0, 1, '1', A], [1, 1, '5', C], [2, 1, '1+', B], [3, 1, '5', C]]],
  ],
  third: [
    ['tenth', '高高的三音', '低的根音先站好，三音放到高處，不混濁。', [[0, 1.9, '1', A], [2, 1.4, '3+', B, 'legato'], [3.5, 0.45, '5', C]], { near: 34, range: [28, 58] }],
    ['walk', '根、三、五、六', '四拍踩過根音、三音、五度、六度，和弦的明暗很清楚。', [[0, 0.95, '1', A], [1, 0.95, '3', B], [2, 0.95, '5', B], [3, 0.95, '6', C]]],
    ['lead', '從三音轉過去', '根音站久一點，最後用五度跟三音轉到下一個和弦。', [[0, 2.4, '1', A], [2.5, 0.5, '5', C], [3, 0.95, '3', B]]],
  ],
  arpeggio: [
    ['rise', '一路打開', '根、三、五、八，每拍往上一層。', [[0, 0.95, '1', A], [1, 0.95, '3', C], [2, 0.95, '5', B], [3, 0.95, '1+', C]], { near: 34 }],
    ['open', '跨大步', '根音、五度、高處的三音，八分音符來回，聲音很開。', [[0, 0.5, '1', A], [0.5, 0.5, '5', C], [1, 1, '3+', B, 'legato'], [2, 0.5, '1+', B], [2.5, 0.5, '5', C], [3, 0.95, '3+', C, 'legato']], { near: 33, range: [28, 58] }],
    ['fall', '從上面掉下來', '先踩根音，再從高八度往下，經過七度（三和弦走六度）、五度落到三度。', [[0, 0.95, '1', A], [1, 0.95, '1+', B], [2, 0.5, '7', C], [2.5, 0.5, '5', C], [3, 0.95, '3', B]], { near: 34 }],
  ],
  chromatic: [
    ['one', '最後一個半音', '根音守到最後半拍，才從下面半音滑進下一個和弦。', [[0, 1.9, '1', A], [2, 1.4, '5', C], [3.5, 0.48, '>c', B]]],
    ['two', '連兩個半音', '最後兩拍從上面一格一格降進下一個根音。', [[0, 1.9, '1', A], [2, 0.95, '<c', C], [3, 0.95, '<c', B]]],
    ['round', '上下包圍', '先踩目標上面的半音，再踩下面的，最後才到。', [[0, 1.4, '1', A], [1.5, 0.5, '1', C], [2, 0.95, '5', B], [3, 0.5, '1', C], [3.5, 0.48, '>c', B]]],
  ],
  neighbor: [
    ['up', '往上探一下', '根音、上面一步、再回根音，像輕輕搖晃。', [[0, 1.45, '1', A], [1.5, 0.5, '2', C], [2, 1.45, '1', B], [3.5, 0.45, '1', C]]],
    ['low', '往下探一下', '離開到下面那一步，馬上回來，然後讓五度收尾。', [[0, 1.95, '1', A], [2, 0.5, '>s', C], [2.5, 0.95, '1', B], [3.5, 0.45, '5-', C]]],
    ['five', '繞著五度', '先站根音，再繞著五度上下各一步。', [[0, 0.95, '1', A], [1, 0.5, '5', B], [1.5, 0.5, '6', C], [2, 0.95, '5', B], [3, 0.5, '4', C], [3.5, 0.45, '5', C]]],
  ],
};

/** Two or three clearly different versions of one method, as whole lines. */
export function byMethod(a: Ask, id: MethodId): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), end = Math.min(r.b, g.len), def = METHODS.find((m) => m.id === id)!, tag = (k: string) => `m-${id}-${k}`;
  const mk = (k: string, name: string, why: string, notes: Note[], sound?: string) => take(tag(k), name, why, notes, sound);
  const fig = (f: Fig, o: { extra?: (d: Draft[]) => Draft[] } = {}) => mk(f[0], f[1], f[2], commit(a, (o.extra ?? ((x) => x))(drafts(cell(tag(f[0]), fit(f[3]), f[4]), g, { range: r }, a.line.filter((n) => n.lock))), tag(f[0])));
  // very fast songs: eighth-note figures keep their shape but breathe
  const fit = (ns: CellNote[]): CellNote[] => (g.bpm >= 168 ? ns.filter((n) => n[0] % 1 === 0 || ns.length <= 4) : ns);
  const out: Take[] = (() => {
    switch (id) {
      case 'root': {
        const firm = { root: 1, chord: 0, scale: 0, chromatic: 0, octave: 0.1, repeat: 1, step: 0.2, leap: 0, lead: 0 }, ft = feet(g, [30, 43]), only = (s: Slot[]) => s.map((x) => ({ ...x, fix: ft[harmFor(g, clock(x.t, g.feel), x.d).i] }));
        const kicks = beats(g.drums).kick.length > 0;
        return [
          mk('long', '一個和弦一個音', '每個和弦只彈一次根音，拉到下一個和弦。', compose(a, only(toSlots(bs.flatMap((b) => onsets(a, b, 'floating', b === bs[0] ? 0 : 0, bs[0])), end, 0.98)), taste(firm), { tag: tag('long') })),
          mk('kick', kicks ? '跟著大鼓' : '長短長', kicks ? '只有根音，重音跟大鼓踩在一起。' : '只有根音，一長一短往前走。', compose(a, only(toSlots(bs.flatMap((b) => onsets(a, b, 'together', 0, bs[0])), end, 0.9)), taste(firm), { tag: tag('kick') })),
          mk('eight', '一直走的八分音符', '只有根音，八分音符平均地推著走。', compose(a, only(toSlots(bs.flatMap((b) => onsets(a, b, 'anchor', 2, bs[0])), end, 0.82).map((s) => ({ ...s, v: s.v - (mod(s.t, BEAT) ? 0.06 : 0) }))), taste(firm), { tag: tag('eight') })),
        ];
      }
      case 'inversion': return inversions(a, mk);
      case 'passing': {
        const w = taste({ root: 0.5, chord: 0.7, scale: 1, chromatic: 0, step: 1, leap: 0.1, repeat: 0.3, lead: 1.3 }), late = (n: number, st: number) => bs.flatMap((b) => { const ts = changes(a, b); return ts.flatMap((t, i) => { const e = ts[i + 1] ?? (b + 1) * BAR, room = e - t, k = Math.min(n, Math.floor((room - BEAT) / st)); return [t, ...Array.from({ length: Math.max(0, k) }, (_, j) => e - (k - j) * st)]; }); });
        return [
          mk('two', '後兩拍走過去', '前半小節站在根音，後面兩拍沿著音階走到下一個和弦。', compose(a, room(late(2, BEAT), end, 0.95), w, { tag: tag('two'), seed: a.seed, noise: 0.1 })),
          mk('quick', '最後一拍小跑', '根音留久一點，最後一拍才用八分音符走過去。', compose(a, room(late(2, E8), end, 0.94), w, { tag: tag('quick'), seed: a.seed + 1, noise: 0.1 })),
          mk('flow', '整小節都在流動', '根音之後每拍都沿著音階走，連成一條線。', compose(a, room(late(3, BEAT), end, 0.97), { ...w, root: 0.1, repeat: 0 }, { tag: tag('flow'), seed: a.seed + 2, noise: 0.3 })),
        ];
      }
      case 'pedal': {
        const ps = pedals(g, r), hold = (k: string, name: string, pc: number, why: string, on: number[], oct: boolean) => { const p = place(pc, 36, 28, 45); return mk(k, name, why, commit(a, room(bs.flatMap((b) => on.map((x) => b * BAR + x * BEAT)), end, on.length > 2 ? 0.8 : 0.98).map((s): Draft => ({ t: clock(s.t, g.feel), d: Math.max(60, clock(s.t + s.d, g.feel) - clock(s.t, g.feel)), p: oct && mod(s.t, BAR) === 2.5 * BEAT ? p + 12 : p, v: s.v, keep: true })), tag(k))); };
        const say = (c: number) => (c < 0.12 ? '跟這段的和弦都合得來' : c < 0.4 ? '有幾個和弦會跟它輕輕摩擦' : '有不少和弦會跟它摩擦，張力很明顯'), nm = { home: '守著主音', fifth: '守著五度', first: '守著第一個根音' };
        const q = ps[1] ?? ps[0]; return [hold('long', nm[ps[0].what], ps[0].pc, `長長的同一個音，${say(ps[0].clash)}。`, [0], false), hold('pulse', '同一個音打拍子', ps[0].pc, '同一個音變成節奏，中間跳一次八度。', [0, 0.75, 1.5, 2.5, 3], true), hold('other', nm[q.what], q.pc, `換另一個音守著，兩小節推一次，${say(q.clash)}。`, [0, 2.5], false)];
      }
      case 'ostinato': return ostinati(a, mk);
      case 'descend': case 'ascend': return slopes(a, id === 'descend' ? -1 : 1, mk);
      case 'song': return songs(a, mk);
      case 'free': return wild(a, mk);
      default: return FIGS[id]!.map((f) => fig(f, id === 'chromatic' && f[0] === 'round' ? { extra: enclose(g) } : {}));
    }
  })();
  void def; return distinct(out, r, 0.08);
}
type Mk = (k: string, name: string, why: string, notes: Note[], sound?: string) => Take;
/** Chord starts of a bar in written time; a bar without one still starts. */
const changes = (a: Ask, b: number): number[] => { const ts = harms(a.ground).map((h) => h.start).filter((t) => t > b * BAR && t < (b + 1) * BAR); return [b * BAR, ...ts]; };
/** The place before the last approach becomes the half step above the target: above, below, home. */
const enclose = (g: Ask['ground']) => (ds: Draft[]): Draft[] => ds.map((n, i) => { const x = ds[i + 1], y = ds[i + 2]; return x && x.keep && Math.abs(unclock(n.t, g.feel) % BAR - 3 * BEAT) < 40 ? { ...n, p: x.p + 2, keep: true, ...(y ? {} : {}) } : n; });

/** The smoothest line that uses each chord's root, third or fifth as its lowest note. */
function inversions(a: Ask, mk: Mk): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), end = Math.min(r.b, g.len), ts = bs.flatMap((b) => changes(a, b)), last = ts.length - 1;
  const line = (k: string, name: string, why: string, cost: (h: Harm, pc: number, i: number) => number, tail: boolean, seed: number) => {
    const posts: Slot[] = ts.map((t, i) => { const h = harmAt(g, clock(t, g.feel)); return { t, d: (ts[i + 1] ?? end) - t, v: 0.8, only: i === 0 || i === last ? [h.bass] : [...new Set([h.bass, h.root, h.third, h.fifth])] }; });
    const w = taste({ root: 0, chord: 1, step: 1, leap: 0.05, repeat: 0.35, octave: 0, lead: 0, home: [31, 45], range: [28, 50] });
    const ps = tune(posts, g, w, { seed, noise: 0.15, unary: (i, p) => cost(harmAt(g, clock(posts[i].t, g.feel)), mod(p), i) });
    const slots = posts.flatMap((s, i): Slot[] => { const long = s.d >= 3 * BEAT; return tail && long ? [{ ...s, fix: ps[i], d: s.d - BEAT * 1.05, keep: true }, { t: s.t + s.d - BEAT, d: BEAT * 0.95, v: 0.68 }] : [{ ...s, fix: ps[i], d: s.d * 0.96, keep: true }]; });
    return mk(k, name, why, compose(a, slots, taste({ step: 1, scale: 1, chord: 0.7, root: 0.2, repeat: 0, lead: 1.2 }), { tag: `m-inv-${k}`, seed }));
  };
  return [
    line('smooth', '走最近的路', '每個和弦挑離上一個音最近的和弦音當底，低音幾乎不跳。', (h, pc) => (pc === h.fifth && pc !== h.bass ? 1.5 : 0), false, a.seed),
    line('third', '踩在三音上', '根音跟三音輪流當底，換和弦前多走一步。', (h, pc, i) => (i % 2 ? (pc === h.third ? 0 : 1.8) : pc === h.bass ? 0 : 1.8), true, a.seed + 1),
  ];
}

/** One figure that never changes, chosen so it rubs against the chords as little as it can, and one that moves with them. */
function ostinati(a: Ask, mk: Mk): Take[] {
  const { ground: g, range: r } = a, key = keyOf(g), minor = key.scale.includes(3), fine = pulse(g) === S16, bs = bars(r);
  const pool: CellNote[][] = [
    [[0, 0.95, 'k1', A], [1.5, 0.45, 'k5', C], [2, 0.95, 'k6', B], [3, 0.95, 'k5', C]], [[0, 0.7, 'k1', A], [0.75, 0.25, 'k1', C], [1.5, 0.5, 'k3', B], [2.5, 0.5, 'k2', C], [3, 0.95, 'k1', B]], [[0, 0.5, 'k5-', B], [0.5, 1, 'k1', A], [2, 0.5, 'k2', C], [2.5, 0.5, 'k3', B], [3, 0.95, 'k2', C]], [[0, 1.4, 'k1', A], [1.5, 0.5, 'k2', C], [2, 1.4, 'k5', B], [3.5, 0.45, 'k3', C]], [[0, 0.5, 'k1', A], [1, 0.5, 'k5', B], [1.5, 1, 'k4', C], [3, 0.5, 'k2', C], [3.5, 0.45, 'k5-', B]],
  ].map((c) => (g.feel === 'swing' ? c.filter((n) => Number(n[0]) % 0.5 === 0) as CellNote[] : c as CellNote[]));
  // how much a fixed figure leans on a clash
  const rub = (ns: CellNote[]) => { let x = 0; for (const b of bs) for (const n of ns) { const t = clock(b * BAR + n[0] * BEAT, g.feel); if (t >= g.len) continue; const h = harmAt(g, t), m = /k(\d)/.exec(n[2])!, pc = mod(key.root + key.scale[Number(m[1]) - 1]); if (!h.solid.includes(pc)) x += (h.solid.some((q) => mod(pc - q) === 1) ? 2.5 : h.scale.includes(pc) ? 0.4 : 2.5) * n[1] * (n[0] === 0 ? 2 : 1); } return x / bs.length + 0; };
  const ranked = pool.map((c, i) => ({ c, x: rub(c) + hash(a.seed, i) * 0.4 })).sort((p, q) => p.x - q.x), use = (k: string, c: CellNote[], x: Partial<Cell>) => commit(a, drafts(cell(`m-ost-${k}`, c, x), g, { range: r }, a.line.filter((n) => n.lock)).map((n) => ({ ...n, keep: true })), `m-ost-${k}`);
  const calm = ranked[0].x < 2.2;
  return [
    mk('same', '同一句不變', calm ? '同一句每小節回來，撞到和弦的音會挪開一步。' : '同一句每小節回來，有些和弦會跟它摩擦，聽起來更固執。', use('same', ranked[0].c, { adapt: 'key' })),
    mk('move', '句型跟著和弦走', '節奏跟形狀固定，音高跟著每個和弦換位置。', use('move', fine ? [[0, 0.7, '1', A], [0.75, 0.25, '1', C], [1.5, 0.5, '5', B], [2, 0.5, '1+', B], [2.75, 0.25, '7', C], [3, 0.95, '5', C]] : [[0, 0.95, '1', A], [1.5, 0.45, '5', C], [2, 0.5, '1+', B], [2.5, 0.5, '7', C], [3, 0.95, '5', C]], {})),
    mk('long', '兩小節一句', '前一小節問，後一小節換尾巴，再整句重來。', use('long', [[0, 1.4, 'k1', A], [1.5, 0.5, 'k3', C], [2, 0.95, 'k5', B], [4, 1.4, 'k1', A], [5.5, 0.5, 'k5-', C], [6, 0.5, minor ? 'k7-' : 'k6-', B], [6.5, 1.4, 'k5-', B]], { adapt: 'key', bars: 2 })),
  ];
}

/** A bass that keeps going one way for as long as it can, then starts again from the other end. */
function slopes(a: Ask, dir: 1 | -1, mk: Mk): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), end = Math.min(r.b, g.len), all = bs.flatMap((b) => changes(a, b)), name = dir < 0 ? '往下' : '往上';
  const run = (k: string, title: string, why: string, ts: number[], pick: (h: Harm, strong: boolean) => number[], max: number, home: [number, number]) => {
    const lo = 28, hi = 53; let p = NaN; const slots = room(ts, end, 0.96), turn: number[] = [];
    const ps = slots.map((s, i) => { const h = harmFor(g, clock(s.t, g.feel), s.d), strong = all.includes(s.t), ok = pick(h, strong), from = p; if (Number.isNaN(p)) return (p = place(h.bass, dir < 0 ? home[1] : home[0], lo, hi));
      const by = k === 'half' && strong ? [dir, -dir, 2 * dir, -2 * dir].find((d) => ok.includes(mod(from + d)) && from + d >= lo && from + d <= hi) : undefined; if (by !== undefined && !(dir > 0 && from + by > 50)) return (p = from + by);
      let q = from + dir; while (!ok.includes(mod(q)) && Math.abs(q - from) <= max) q += dir; if (Math.abs(q - from) > max) q = ok.includes(mod(from)) ? from : place(h.bass, from, lo, hi);
      if (q < lo || q > hi || (dir > 0 && q > 50 && strong)) { q = place(h.bass, dir < 0 ? home[1] : home[0], lo, hi); turn.push(i); } return (p = q); });
    return mk(k, title, why, commit(a, slots.map((s, i): Draft => { const t = clock(s.t, g.feel); return { t, d: Math.max(60, clock(s.t + s.d, g.feel) - t), p: ps[i], v: clamp(s.v + dir * 0.012 * (i % 8) - (dir < 0 ? 0 : 0.03), 0.5, 0.92), keep: true }; }), `m-${dir < 0 ? 'down' : 'up'}-${k}`));
  };
  const halves = bs.flatMap((b) => [0, 2].map((x) => (b * 4 + x) * BEAT)), quarters = bs.flatMap((b) => [0, 1, 2, 3].map((x) => (b * 4 + x) * BEAT));
  return [
    run('chord', `一個和弦${name}一步`, `每個和弦挑一個比上一個${dir < 0 ? '低' : '高'}的和弦音，到了盡頭再回${dir < 0 ? '高' : '低'}處重來。`, all, (h) => h.solid, 7, [31, 48]),
    run('scale', `沿著音階${name}`, `每兩拍${name}一步，換和弦的地方落在和弦音上。`, [...new Set([...halves, ...all])].sort((x, y) => x - y), (h, s) => (s ? h.solid : h.scale), 5, [30, 50]),
    run('half', `半音半音${name}`, `每拍挪一個半音，換和弦時落到最近的和弦音。`, quarters, (h, s) => (s ? h.solid : Array.from({ length: 12 }, (_, i) => i)), 4, [29, 46]),
  ];
}

/** Phrases that can be hummed: they breathe, turn once, and step back when the melody is busy. */
function songs(a: Ask, mk: Mk): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), end = Math.min(r.b, g.len), sing = taste({ root: 0.2, chord: 0.8, scale: 0.95, chromatic: 0.05, color: 0.2, step: 0.95, leap: 0.35, repeat: 0.05, octave: 0.1, lead: 0.7, invert: 0.3, home: [38, 52], range: [31, 60] });
  const busy = (t: number) => (g.melody?.notes ?? []).filter((n) => n.t >= t - 30 && n.t < t + BEAT).length;
  const say = (k: string, name: string, why: string, words: number[][], arc: number, seed: number, yieldTo = true) => {
    const ts = bs.flatMap((b, i) => words[i % words.length].map((x) => b * BAR + x * BEAT)).filter((t) => t < end - S16), keep = ts.filter((t) => mod(t, BAR) === 0 || !yieldTo || mod(t, BEAT) === 0 || busy(clock(t, g.feel)) < 2), sl = room([...new Set([...keep, ...harms(g).map((h) => h.start).filter((t) => t >= r.a && t < end)])].sort((x, y) => x - y), end, 0.97).map((s) => ({ ...s, d: Math.min(s.d, BEAT * 2.6), v: s.v - 0.02, ...(s.d >= BEAT * 1.4 ? { art: 'legato' as const } : {}) }));
    const L = 4 * BAR; return mk(k, name, why, compose(a, sl, sing, { tag: `m-song-${k}`, seed, noise: 0.45, unary: (i, p) => { const t = sl[i]?.t; if (t === undefined) return 0; const x = mod(t - bs[0] * BAR, L) / L, y = x < arc ? x / arc : (1 - x) / (1 - arc); return 0.16 * Math.abs(p - (38 + 13 * Math.sin((y * Math.PI) / 2))); }, extra: (i, q, p) => { const t = sl[i]?.t; if (t === undefined || p === q) return 0; const x = mod(t - bs[0] * BAR, L) / L, up = x < arc; return (p > q) === up ? 0 : 0.45; } }), 'snd-fretless');
  };
  return [
    say('arch', '一個大弧線', '四小節一句，慢慢爬上去，再走回來，中間會換氣。', g.feel === 'swing' ? [[0, 1.5, 2, 3], [0, 1, 2.5], [0, 1.5, 2, 3], [0, 2]] : [[0, 1.5, 2, 3], [0, 1, 2.5], [0, 1.5, 2, 3], [0, 2]], 0.6, a.seed),
    say('late', '晚一點進來', '根音先放好，句子從第二拍才開始唱，像接旋律的話。', [[0, 1.5, 2.5, 3], [0, 2, 3, 3.5], [0, 1, 1.5, 2.5], [0, 1.5]], 0.35, a.seed + 3),
  ];
}

/** Directions nobody asked for: each one still has a rule, and the root returns at the places that hold the song together. */
function wild(a: Ask, mk: Mk): Take[] {
  const { ground: g, range: r } = a, bs = bars(r), end = Math.min(r.b, g.len), f = feet(g, [30, 42]), foot = (t: number) => f[harmAt(g, clock(t, g.feel)).i], put = (k: string, xs: Array<{ t: number; d: number; p: number; v: number; art?: Draft['art']; c?: Draft['c'] }>) => commit(a, xs.filter((x) => x.t < end).map((x): Draft => { const t = clock(x.t, g.feel); return { ...x, t, d: Math.max(60, clock(x.t + x.d, g.feel) - t), keep: true }; }), `m-free-${k}`);
  const leaps: Parameters<typeof put>[1] = []; bs.forEach((b, i) => { const o = b * BAR, R = foot(o), h = harmAt(g, clock(o, g.feel)), hiP = place([h.third, h.seventh, h.fifth, h.second][i % 4], R + 21, 28, 62); if (i % 4 === 3) { leaps.push({ t: o + 2.5 * BEAT, d: BEAT * 1.4, p: R, v: 0.7, art: 'fall' }); return; } leaps.push({ t: o, d: E8 * 0.8, p: R, v: 0.86, art: 'accent' }, { t: o + [1.5, 0.75, 2][i % 4] * BEAT, d: BEAT * 1.6, p: hiP, v: 0.6, art: 'legato' }); if (changes(a, b).length > 1) leaps.push({ t: changes(a, b)[1] + BEAT, d: E8, p: foot(changes(a, b)[1] + BEAT), v: 0.74 }); });
  // five sixteenths (three eighths in swing) against four beats: fourths stacked on the root, back together every four bars
  const st = pulse(g) === S16 ? S16 * 5 : E8 * 3, shift: Parameters<typeof put>[1] = []; for (let t = bs[0] * BAR, k = 0; t < end; t += st, k++) { if (mod(t - bs[0] * BAR, 4 * BAR) < st && t - bs[0] * BAR >= 4 * BAR) t = bs[0] * BAR + Math.floor((t - bs[0] * BAR) / (4 * BAR)) * 4 * BAR; const R = foot(t); shift.push({ t: grid(t), d: st * (k % 3 === 2 ? 0.35 : 0.75), p: R + [0, 5, 10][k % 3], v: [0.84, 0.66, 0.7][k % 3], ...(k % 3 === 2 ? { art: 'staccato' as const } : {}) }); }
  const glide: Parameters<typeof put>[1] = []; bs.forEach((b, i) => { const o = b * BAR, R = foot(o), nx = foot(Math.min(end - 1, o + BAR)); if (i % 2 === 1 && bs.length > 1) return; const d = Math.min(2 * BAR, end - o) * 0.86, to = clamp(nx - R, -7, 7) || (hash(a.seed, b) < 0.5 ? -5 : 7); glide.push({ t: o, d, p: R, v: 0.72, c: [[0, 0], [Math.round(d * 0.45), 0], [Math.round(d * 0.8), to], [Math.round(d), to]] }); });
  return [mk('leap', '跳上跳下留空白', '短短的低音之後跳到高處停住，每四小節有一段幾乎全空。', put('leap', leaps)), mk('shift', '踩不同的格子', st === S16 * 5 ? '每五個十六分音符來一次，四度疊上去，跟拍子慢慢錯開，四小節會合。' : '每一拍半來一次，四度疊上去，跟拍子慢慢錯開，四小節會合。', put('shift', shift)), mk('glide', '一個音慢慢滑走', '兩小節只有一個音，後半慢慢滑到別的高度。', put('glide', glide), 'snd-sub')];
}
