/**
 * LIBRARY EXPANSION VOL. 01 — grooves (shared by 01 MELODY PAINT and 02 CHORD PALETTE).
 * Design notes: claude/docs/library-01/grooves.md.
 *
 * Every pattern here is original, written for this tool. Traditional timelines
 * (son clave, a 12/8 bell line) are shared musical vocabulary and are named as
 * such in `meta.note`; the parts around them are our own.
 *
 * Format reminders (see domain/grooves.ts): '.' rest, '1'..'9' velocity; the
 * string length sets the grid (16 / bar = sixteenths, 12 / bar = eighth
 * triplets, 24 / bar = sixteenth triplets, 32 / bar = thirty-seconds).
 * `micro` is a designed push / pull per sixteenth position (cycled), in ticks
 * (960 per beat), never random. WMF meter is fixed 4/4: odd-meter ideas are
 * cross-rhythms inside 4/4 loops.
 */
import type { GroovePreset } from '../domain/grooves';
import type { MaterialMeta, Mood, Style, Use, Character } from './meta';

/** `len` rests with the given hits placed by index — for sparse lines (fills, crashes, calls). */
const sp = (len: number, hits: Record<number, number>): string => {
  let s = '';
  for (let i = 0; i < len; i++) s += hits[i] ? String(hits[i]) : '.';
  return s;
};
const rep = (s: string, n: number): string => s.repeat(n);

export const LIB01_GROOVES: GroovePreset[] = [
  // ───────────────────────── straight 直拍 ─────────────────────────
  {
    id: 'l1-garage-eights', name: 'Garage Eights', feel: '車庫搖滾的八分音符：實在的大鼓、正中二四拍的小鼓、往前推的 hi-hat。',
    suggestedBpm: 124, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    micro: [0, 0, -5, 0, 7, 0, -5, 0, 0, 0, -5, 0, 7, 0, -5, 0],
    variants: [
      { name: '基本', steps: { kick: '9.....5.9.7.....' + '9.....5.9.7...5.', snare: '....9.......9...' + '....9.......9..3', hatC: rep('8.5.7.5.8.5.7.5.', 2) } },
      { name: '開鑔', steps: { kick: '9.....5.9.7.....' + '9.....5.9.7..5..', snare: '....9.......9...' + '....9.......9..3', hatC: rep('8.5.7.5.8.5.7...', 2), hatO: rep(sp(16, { 14: 6 }), 2), crash: sp(32, { 0: 6 }) } },
      { name: '過門', steps: { kick: rep('9.....5.9.7.....', 2), snare: '....9.......9...' + '....9.......8...', hatC: '8.5.7.5.8.5.7.5.' + '8.5.7.5.8.5.....', tomHigh: sp(32, { 29: 7 }), tomMid: sp(32, { 30: 7 }), tomLow: sp(32, { 31: 9 }), crash: sp(32, { 0: 6 }) } },
    ],
  },
  {
    id: 'l1-city-lights', name: 'City Lights', feel: '夜晚城市流行：乾淨的十六分 hi-hat 帶一點彈性，第四拍後半拍輕輕打開。',
    suggestedBpm: 108, bars: 2, swing: 0, swingGrid: 240, humanize: 3, offsets: { snare: 6 },
    micro: [0, 5, 0, 7],
    variants: [
      { name: '基本', steps: { kick: '9.....6...9..6..' + '9.....6...9.....', snare: '....9..2....9...' + '....9..2....9.3.', hatC: rep('63536353635363.3', 2), hatO: rep(sp(16, { 14: 5 }), 2) } },
      { name: '鈴鼓', steps: { kick: '9.....6...9..6..' + '9.....6...9.....', snare: '....9..2....9...' + '....9..2....9.3.', hatC: rep('63536353635363.3', 2), hatO: rep(sp(16, { 14: 5 }), 2), tambourine: rep('..3.6.3...3.6.3.', 2) } },
      { name: '過門', steps: { kick: '9.....6...9..6..' + '9.....6...9.....', snare: '....9..2....9...' + '....9..2....5678', hatC: '63536353635363.3' + '635363536353....', hatO: sp(32, { 14: 5 }), crash: sp(32, { 0: 6 }) } },
    ],
  },
  {
    id: 'l1-morning-run', name: 'Morning Run', feel: '日系流行的八拍：ride 帶著走，大鼓在後半拍先跳進下一拍，像一路小跑。',
    suggestedBpm: 138, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    micro: [0, 0, -4, 0],
    variants: [
      { name: '基本', steps: { kick: '9.....7.9.....7.' + '9.....7.9...7.7.', snare: '....9.......9...' + '....9.......9..4', ride: rep('8.5.6.5.8.5.6.5.', 2), tambourine: rep('....6.......6...', 2) } },
      { name: '多一點', steps: { kick: '9.....7.9.....7.' + '9.....7.9...7.7.', snare: '....9.......9...' + '....9.......9..4', ride: rep('8.5.6.5.8.5.6.5.', 2), tambourine: rep('....6.......6...', 2), hatC: rep('.3.3.3.3.3.3.3.3', 2) } },
      { name: '過門', steps: { kick: '9.....7.9.....7.' + '9.....7.7.7.7.7.', snare: '....9.......9...' + '....9...7.7.8.89', ride: '8.5.6.5.8.5.6.5.' + '8.5.6.5.........', tambourine: '....6.......6...' + '....6...........', crash: sp(32, { 0: 7 }) } },
    ],
  },
  {
    id: 'l1-tight-wire', name: 'Tight Wire Funk', feel: '緊繃的放克：小鼓鬼音塞滿縫隙，大鼓在十六分音符上跳，重音很清楚。',
    suggestedBpm: 98, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    micro: [0, -4, 0, 4],
    variants: [
      { name: '基本', steps: { kick: '9..7......9..6..' + '9..7..5...9.....', snare: '..3.9..3.3..9..3' + '..3.9..3.3..9.6.', hatC: '8.4.6.4.8.4.6...' + '8.4.6.4.8.4.6.4.', hatO: sp(32, { 14: 6 }) } },
      { name: '牛鈴', steps: { kick: '9..7......9..6..' + '9..7..5...9.....', snare: '..3.9..3.3..9..3' + '..3.9..3.3..9.6.', hatC: '8.4.6.4.8.4.6...' + '8.4.6.4.8.4.6.4.', hatO: sp(32, { 14: 6 }), cowbell: rep('7..5..7...6.5...', 2) } },
      { name: '過門', steps: { kick: '9..7......9..6..' + '9..7..5...9.....', snare: '..3.9..3.3..9..3' + '..3.9..3.3..6789', hatC: '8.4.6.4.8.4.6...' + '8.4.6.4.8.4.....', hatO: sp(32, { 14: 6 }) } },
    ],
  },

  // ───────────────────────── swing 搖擺 ─────────────────────────
  {
    id: 'l1-pocket-soul', name: 'Pocket Soul', feel: '微醺的 Neo Soul 口袋：大鼓稍早、小鼓明顯落後，hi-hat 一長一短地晃。',
    suggestedBpm: 84, bars: 2, swing: 0.12, swingGrid: 240, humanize: 3,
    offsets: { snare: 28, clap: 20, kick: -10 },
    micro: [0, 6, -4, 10],
    variants: [
      { name: '基本', steps: { kick: '9..5......7..4..' + '9......6..7...5.', snare: '....9.....2.9..2' + '..2.9.....2.9.2.', hatC: '5.4.5.435.4.5.4.' + '5.4.5.435.4.5.43' } },
      { name: '多一點', steps: { kick: '9..5......7..4..' + '9......6..7...5.', snare: '....9.....2.9..2' + '..2.9.....2.9.2.', hatC: '5.4.5.435.4.5.4.' + '5.4.5.435.4.5...', hatO: sp(32, { 30: 4 }), clap: rep('....6.......6...', 2) } },
      { name: '過門', steps: { kick: '9..5......7..4..' + '9......6..7.....', snare: '....9.....2.9..2' + '..2.9.....2.7346', hatC: '5.4.5.435.4.5.4.' + '5.4.5.435.4.....' } },
    ],
  },
  {
    id: 'l1-two-feel', name: 'Two Feel', feel: '爵士的「二拍感」：低音只走一、三拍，ride 輕輕搖，偶爾一聲邊擊。',
    suggestedBpm: 112, bars: 2, swing: 0.3, swingGrid: 480, humanize: 5, offsets: { ride: -5 },
    variants: [
      { name: '基本', steps: { ride: '8...6...7...6.4.' + '8...6.4.7...6...', hatSoft: rep('....6.......6...', 2), kickSoft: rep('5.......4.......', 2), rim: sp(32, { 28: 5 }) } },
      { name: '對話', steps: { ride: '8...6...7...6.4.' + '8...6.4.7...6...', hatSoft: rep('....6.......6...', 2), kickSoft: rep('5.......4.......', 2), rim: sp(32, { 28: 5 }), snareSoft: sp(32, { 6: 3, 22: 3, 26: 4 }) } },
      { name: '過門', steps: { ride: '8...6...7...6.4.' + '8...6.4.7.......', hatSoft: rep('....6.......6...', 2), kickSoft: '5.......4.......' + '5.......4.....6.', snareSoft: sp(32, { 26: 4, 28: 5, 30: 7 }) } },
    ],
  },
  {
    id: 'l1-swing-sixteen', name: 'Swing Sixteen', feel: '搖擺的十六分音符 R&B：hi-hat 一跳一跳，拍手疊在小鼓後面一點點。',
    suggestedBpm: 98, bars: 2, swing: 0.3, swingGrid: 240, humanize: 3, offsets: { clap: 8 },
    variants: [
      { name: '基本', steps: { kick: '9..6..9...7..6..' + '9..6..9...7.....', snare: rep('....9.......9...', 2), clap: rep('....6.......6...', 2), hatC: rep('7464746474647464', 2) } },
      { name: '多一點', steps: { kick: '9..6..9...7..6..' + '9..6..9...7.....', snare: rep('....9.......9...', 2), clap: rep('....6.......6...', 2), hatC: rep('7464746474647464', 2), rim: rep('.......3..3.....', 2) } },
      { name: '過門', steps: { kick: '9..6..9...7..6..' + '9..6..9...7.....', snare: '....9.......9...' + '....9.......7.89', clap: rep('....6.......6...', 2), hatC: '7464746474647464' + '746474647464....' } },
    ],
  },

  // ───────────────────────── shuffle 跳躍拍 ─────────────────────────
  {
    id: 'l1-sunday-shuffle', name: 'Sunday Shuffle', feel: '教會福音的三連音跳躍：二四拍沉沉地落後，中間塞滿輕輕的鬼音。',
    suggestedBpm: 96, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    micro: [0, 0, 0, 0, 10, 0, 0, 0],
    variants: [
      { name: '基本', steps: { kick: '9.....7.....' + '9.....7....5', snare: '...9.2...9.2' + '..29.2...9.3', hatC: rep('8.57.48.57.4', 2) } },
      { name: '拍手', steps: { kick: '9.....7.....' + '9.....7....5', snare: '...9.2...9.2' + '..29.2...9.3', hatC: rep('8.57.48.57.4', 2), clap: rep('...7.....7..', 2), tambourine: rep('...6.....6..', 2) } },
      { name: '過門', steps: { kick: '9.....7.....' + '9..........8', snare: '...9.2...9.2' + '..29.2567...', hatC: '8.57.48.57.4' + '8.57.4......', tomHigh: sp(24, { 21: 7 }), tomMid: sp(24, { 22: 7 }), tomLow: sp(24, { 23: 8 }), crash: sp(24, { 0: 6 }) } },
    ],
  },
  {
    id: 'l1-roadhouse', name: 'Roadhouse Shuffle', feel: '公路酒館的藍調跳躍：ride 長短長短，大鼓穩穩踩在一、三拍。',
    suggestedBpm: 118, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    micro: [0, 0, 0, 0, -6, 0, 0, 0],
    variants: [
      { name: '基本', steps: { kick: '9.....9.....' + '9.....9....6', snare: '...9.....9..' + '...9.....9.4', ride: rep('8.68.68.68.6', 2), hatSoft: rep('...5.....5..', 2) } },
      { name: 'hi-hat', steps: { kick: '9.....9.....' + '9.....9....6', snare: '...9.....9..' + '...9.....9.4', hatC: rep('7.47.47.47.4', 2), crash: sp(24, { 0: 5 }) } },
      { name: '過門', steps: { kick: '9.....9.....' + '9.....9....8', snare: '...9.....9..' + '...9.....789', ride: '8.68.68.68.6' + '8.68.68.6...', hatSoft: rep('...5.....5..', 2) } },
    ],
  },
  {
    id: 'l1-skip-step', name: 'Skip Step', feel: '蹦蹦跳跳的流行跳躍拍：鈴鼓一長一短，拍手代替小鼓，很輕快。',
    suggestedBpm: 104, bars: 2, swing: 0.33, swingGrid: 240, humanize: 3,
    variants: [
      { name: '基本', steps: { kick: '9..6..9...6.....' + '9..6..9...6..6..', clap: rep('....8.......8...', 2), tambourine: rep('5363536353635363', 2), rim: sp(32, { 11: 3, 27: 3 }) } },
      { name: '多一點', steps: { kick: '9..6..9...6.....' + '9..6..9...6..6..', clap: rep('....8.......8...', 2), snare: rep('....6.......6...', 2), tambourine: rep('5363536353635363', 2), rim: sp(32, { 11: 3, 27: 3 }), hatO: sp(32, { 30: 4 }) } },
      { name: '過門', steps: { kick: '9..6..9...6.....' + '9..6..9.........', clap: '....8.......8...' + '....8.......8.79', tambourine: '5363536353635363' + '536353635363....', rim: sp(32, { 11: 3 }) } },
    ],
  },

  // ───────────────────────── half-time 半速感 ─────────────────────────
  {
    id: 'l1-slow-motion', name: 'Slow Motion', feel: '半速搖滾：小鼓只落在第三拍，速度明明很快，聽起來卻像慢動作。',
    suggestedBpm: 140, bars: 2, swing: 0, swingGrid: 240, humanize: 4, offsets: { snare: 12 },
    variants: [
      { name: '基本', steps: { kick: '9......7......5.' + '9.........7.....', snare: rep('........9.......', 2), hatC: rep('7.4.6.4.7.4.6.4.', 2), crash: sp(32, { 0: 6 }) } },
      { name: 'ride', steps: { kick: '9......7......5.' + '9.........7.....', snare: '....2...9.....2.' + '....2...9.......', ride: rep('7.5.7.5.7.5.7.5.', 2), crash: sp(32, { 0: 6 }) } },
      { name: '過門', steps: { kick: '9......7......5.' + '9.........7.....', snare: rep('........9.......', 2), hatC: '7.4.6.4.7.4.6.4.' + '7.4.6.4.7.4.....', tomHigh: sp(32, { 26: 6, 27: 5 }), tomMid: sp(32, { 28: 7, 29: 6 }), tomLow: sp(32, { 30: 8, 31: 8 }), crash: sp(32, { 0: 6 }) } },
    ],
  },
  {
    id: 'l1-trap-air', name: 'Trap Air', feel: '半速的電子節拍：低沉大鼓、第三拍的小鼓加拍手，hi-hat 偶爾滾成一串。',
    suggestedBpm: 140, bars: 2, swing: 0, swingGrid: 240, humanize: 0, offsets: { clap: 6 },
    variants: [
      { name: '基本', steps: { kick: '9......6..9.....' + '9..6......7..5..', snare: rep('........9.......', 2), clap: rep('........7.......', 2), hatC: rep('6.3.4.3.', 4) + rep('6.3.4.3.', 3) + '34455667' } },
      { name: '三連音', steps: { kick: '9......6..9.....' + '9..6......7..5..', snare: rep('........9.......', 2), clap: rep('........7.......', 2), hatC: rep('644', 16) } },
      { name: '過門', steps: { kick: '9......6..9.....' + '9..6......7.....', snare: sp(64, { 16: 9, 48: 9, 56: 4, 58: 5, 60: 6, 62: 7, 63: 8 }), clap: rep('........7.......', 2), hatC: rep('6.3.4.3.', 4) + rep('6.3.4.3.', 3) + '6.......' } },
    ],
  },
  {
    id: 'l1-rain-ballad', name: 'Rain Ballad', feel: '雨夜的 R&B 慢歌：第三拍一聲彈指，柔軟的大鼓，hi-hat 像雨滴。',
    suggestedBpm: 136, bars: 2, swing: 0.18, swingGrid: 240, humanize: 4, offsets: { snap: 10, rim: 14 },
    variants: [
      { name: '基本', steps: { kickSoft: '9.........6.....' + '9......5..6.....', snap: rep('........8.......', 2), hatSoft: rep('3.2.4.2.3.2.4.23', 2), rim: sp(32, { 14: 3, 30: 3 }) } },
      { name: '多一點', steps: { kickSoft: '9.........6.....' + '9......5..6.....', snap: rep('........8.......', 2), hatSoft: rep('3.2.4.2.3.2.4.23', 2), rim: sp(32, { 14: 3, 30: 3 }), shaker: rep('2.3.2.3.2.3.2.3.', 2) } },
      { name: '過門', steps: { kickSoft: '9.........6.....' + '9......5..6....5', snap: rep('........8.......', 2), hatSoft: '3.2.4.2.3.2.4.23' + '3.2.4.2.3.2.....', rim: sp(32, { 14: 3, 28: 3, 29: 4, 30: 5, 31: 6 }) } },
    ],
  },

  // ───────────────────────── triplet / 12-8 三連音律動 ─────────────────────────
  {
    id: 'l1-slow-twelve', name: 'Slow Twelve', feel: '十二八拍的老派抒情：每一拍分成三下，二四拍的小鼓慢慢落下。',
    suggestedBpm: 60, bars: 2, swing: 0, swingGrid: 240, humanize: 5,
    micro: [0, 0, 0, 0, 8, 0, 0, 0],
    variants: [
      { name: '基本', steps: { kickSoft: '9.....6..4..' + '9.....6.....', snare: rep('...8.....8..', 2), hatC: rep('744544744544', 2) } },
      { name: '鈴鼓', steps: { kickSoft: '9.....6..4..' + '9.....6.....', snare: rep('...8.....8..', 2), hatC: rep('744544744544', 2), tambourine: rep('...6.....6..', 2) } },
      { name: '過門', steps: { kickSoft: '9.....6..4..' + '9.....6.....', snare: '...8.....8..' + '...8..456789', hatC: '744544744544' + '744544......', crash: sp(24, { 0: 5 }) } },
    ],
  },
  {
    id: 'l1-bell-six', name: 'Bell Six', feel: '牛鈴領路的六拍子循環：腳下是四拍，鈴聲卻是三拍一組，兩種時間同時走。',
    suggestedBpm: 100, bars: 2, swing: 0, swingGrid: 240, humanize: 5,
    variants: [
      { name: '基本', steps: { cowbell: rep('8.5.67.5.7.5', 2), kick: rep('9.....7.....', 2), shaker: rep('6..4..5..4..', 2), conga: '..5..6..5..6' + '..5..6..7.67' } },
      { name: '多一點', steps: { cowbell: rep('8.5.67.5.7.5', 2), kick: rep('9.....7.....', 2), shaker: rep('6..4..5..4..', 2), conga: '..5..6..5..6' + '..5..6..7.67', bongo: rep('.3.3.5.3.3.5', 2) } },
      { name: '呼喚', steps: { cowbell: '8.5.67.5.7.5' + '8.5.67......', kick: rep('9.....7.....', 2), shaker: rep('6..4..5..4..', 2), conga: '..5..6..5..6' + '..5..6......', tomMid: sp(24, { 18: 7, 20: 6 }), tomLow: sp(24, { 21: 8, 23: 9 }) } },
    ],
  },
  {
    id: 'l1-triplet-rain', name: 'Triplet Rain', feel: '十六分三連音的 hi-hat 細雨：重音每四下一個，和拍子交錯出另一層律動。',
    suggestedBpm: 76, bars: 1, swing: 0, swingGrid: 240, humanize: 2,
    variants: [
      { name: '基本', steps: { kick: sp(24, { 0: 9, 10: 6, 15: 7 }), snare: sp(24, { 6: 8, 18: 8 }), hatC: rep('7333', 6), rim: sp(24, { 21: 3, 23: 3 }) } },
      { name: '多一點', steps: { kick: sp(24, { 0: 9, 10: 6, 15: 7, 20: 5 }), snare: sp(24, { 6: 8, 18: 8 }), hatC: rep('7333', 6), rim: sp(24, { 21: 3, 23: 3 }), snap: sp(24, { 6: 6, 18: 6 }) } },
      { name: '過門', steps: { kick: sp(24, { 0: 9, 10: 6, 15: 7 }), snare: sp(24, { 6: 8, 18: 8, 20: 5, 21: 6, 22: 7, 23: 8 }), hatC: rep('7333', 4) + '73......' } },
    ],
  },

  // ───────────────────────── latin & brazilian 拉丁與巴西 ─────────────────────────
  {
    id: 'l1-bossa-night', name: 'Bossa Night', feel: '深夜的巴薩諾瓦：刷子輕掃八分音符，邊擊敲出不對稱的兩小節句子。',
    suggestedBpm: 130, bars: 2, swing: 0.04, swingGrid: 240, humanize: 4,
    micro: [0, 3, 0, 5],
    variants: [
      { name: '基本', steps: { brush: rep('5.3.4.3.5.3.4.3.', 2), kickSoft: rep('7..4....7..4....', 2), rim: '6..5...5..6.....' + '..6...5..5...6..' } },
      { name: '多一點', steps: { brush: rep('5.3.4.3.5.3.4.3.', 2), kickSoft: rep('7..4....7..4....', 2), rim: '6..5...5..6.....' + '..6...5..5...6..', shaker: rep('3.2.3.2.3.2.3.2.', 2), hatSoft: rep('....3.......3...', 2) } },
      { name: '過門', steps: { brush: '5.3.4.3.5.3.4.3.' + '5.3.4.3.5.3.5567', kickSoft: '7..4....7..4....' + '7..4....7.......', rim: '6..5...5..6.....' + '..6...5..5......', tomMid: sp(32, { 28: 4, 30: 5 }) } },
    ],
  },
  {
    id: 'l1-street-samba', name: 'Street Samba', feel: '街頭森巴：低音鼓在第二下最重，沙鈴滾著十六分音符，木頭聲跳來跳去。',
    suggestedBpm: 98, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    micro: [0, -6, 4, -2],
    variants: [
      { name: '基本', steps: { kick: rep('6...9...6...9...', 2), shaker: rep('3536', 8), tambourine: rep('6..4..5.', 4), woodHigh: '7..7..7...7..7..' + '..7..7..7...7...' } },
      { name: '多一點', steps: { kick: rep('6...9...6...9...', 2), shaker: rep('3536', 8), tambourine: rep('6..4..5.', 4), woodHigh: '7..7..7...7..7..' + '..7..7..7...7...', snareSoft: rep('3.43', 8), tomLow: rep('.......5.......6', 2) } },
      { name: '呼喚', steps: { kick: rep('6...9...6...9...', 2), shaker: rep('3536', 8), tambourine: '6..4..5.6..4..5.' + '6..4..5.........', woodHigh: '7..7..7...7..7..' + '..7..7..9.9.9.99', crash: sp(32, { 0: 4 }) } },
    ],
  },
  {
    id: 'l1-son-night', name: 'Son Night', feel: '古巴頌樂的夜晚：一組二加三的響棒是整首歌的骨架，康加鼓在第四拍說話。',
    suggestedBpm: 96, bars: 2, swing: 0, swingGrid: 240, humanize: 4, offsets: { conga: 6 },
    variants: [
      { name: '基本', steps: { clave: '....8...8.......' + '8.....7.....8...', cowbell: rep('8...5...7...5...', 2), conga: rep('..3.5..3..3.7.7.', 2), kickSoft: rep('......7.....6...', 2) } },
      { name: '多一點', steps: { clave: '....8...8.......' + '8.....7.....8...', cowbell: rep('8...5...7...5...', 2), conga: rep('..3.5..3..3.7.7.', 2), kickSoft: rep('......7.....6...', 2), bongo: rep('7.4.5.4.7.4.5.4.', 2), shaker: rep('3.2.3.2.3.2.3.2.', 2) } },
      { name: '過門', steps: { clave: '....8...8.......' + '8.....7.....8...', cowbell: '8...5...7...5...' + '8...5...7.......', conga: '..3.5..3..3.7.7.' + '..3.5..3..5.6789', kickSoft: rep('......7.....6...', 2) } },
    ],
  },
  {
    id: 'l1-cumbia-walk', name: 'Cumbia Walk', feel: '慢走的昆比亞：刮瓜「嚓—嚓嚓」不停，手鼓落在每一拍的後半。',
    suggestedBpm: 92, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    micro: [0, 0, 6, 0],
    variants: [
      { name: '基本', steps: { guiro: rep('7.337.337.337.33', 2), kickSoft: rep('9.......7.......', 2), conga: rep('..6...6...6...6.', 2), bongo: '.......4....5.3.' + '...4.......5.3.4' } },
      { name: '牛鈴', steps: { guiro: rep('7.337.337.337.33', 2), kickSoft: rep('9.......7.......', 2), conga: rep('..6...6...6...6.', 2), bongo: '.......4....5.3.' + '...4.......5.3.4', cowbell: rep('5.......5...6...', 2) } },
      { name: '過門', steps: { guiro: '7.337.337.337.33' + '7.337.337.......', kickSoft: rep('9.......7.......', 2), conga: '..6...6...6...6.' + '..6...6...6.....', bongo: '.......4....5.3.' + '...4.......45678' } },
    ],
  },
  {
    id: 'l1-baiao-sun', name: 'Baião Sun', feel: '巴西東北的烈日：低音鼓「咚—咚」的附點節奏，三角鐵叮叮不停。',
    suggestedBpm: 104, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    micro: [0, 0, 0, 4],
    variants: [
      { name: '基本', steps: { kick: rep('9..7....', 4), rim: rep('..5...5.', 4), triangle: rep('3237', 8) } },
      { name: '多一點', steps: { kick: rep('9..7....', 4), rim: rep('..5...5.', 4), triangle: rep('3237', 8), tambourine: rep('....6.......6...', 2), kickSoft: rep('......4.......4.', 2) } },
      { name: '過門', steps: { kick: rep('9..7....', 3) + '9..7.789', rim: rep('..5...5.', 3) + '..5.....', triangle: rep('3237', 7) + '3...' } },
    ],
  },

  // ───────────────────────── dance 舞曲 ─────────────────────────
  {
    id: 'l1-warehouse', name: 'Warehouse', feel: '倉庫浩室：每拍一下的大鼓，後半拍打開的 hi-hat，二四拍拍手。',
    suggestedBpm: 124, bars: 2, swing: 0, swingGrid: 240, humanize: 2,
    micro: [0, 0, 8, 0],
    variants: [
      { name: '基本', steps: { kick: rep('9...8...9...8...', 2), clap: rep('....8.......8...', 2), hatO: rep('..7...7...7...7.', 2), shaker: rep('3524', 8) } },
      { name: '多一點', steps: { kick: rep('9...8...9...8...', 2), clap: rep('....8.......8...', 2), hatO: rep('..7...7...7...7.', 2), shaker: rep('3524', 8), conga: rep('...5..4....5.4..', 2), rim: rep('.......4.......4', 2) } },
      { name: '堆疊', steps: { kick: '9...8...9...8...' + '9...8...9.......', clap: '....8.......8...' + '....8.......5678', hatO: '..7...7...7...7.' + '..7...7...7.....', shaker: rep('3524', 8) } },
    ],
  },
  {
    id: 'l1-mirror-ball', name: 'Mirror Ball', feel: '迪斯可舞池：四拍大鼓，hi-hat「次—恰」一開一合，鈴鼓閃閃發亮。',
    suggestedBpm: 118, bars: 2, swing: 0, swingGrid: 240, humanize: 3, offsets: { snare: 4 },
    micro: [0, 4, 0, 4],
    variants: [
      { name: '基本', steps: { kick: rep('9...7...8...7...', 2), snare: rep('....9.......9...', 2), hatC: rep('63.463.463.463.4', 2), hatO: rep('..6...6...6...6.', 2), tambourine: rep('3.3.6.3.3.3.6.3.', 2) } },
      { name: '拍手', steps: { kick: rep('9...7...8...7...', 2), snare: rep('....9.......9...', 2), clap: rep('....7.......7...', 2), hatC: rep('63.463.463.463.4', 2), hatO: rep('..6...6...6...6.', 2), tambourine: rep('3.3.6.3.3.3.6.3.', 2), cowbell: sp(32, { 6: 4, 22: 4 }) } },
      { name: '過門', steps: { kick: rep('9...7...8...7...', 2), snare: '....9.......9...' + '....9.......7789', hatC: '63.463.463.463.4' + '63.463.463.4....', hatO: '..6...6...6...6.' + '..6...6...6.....', tambourine: rep('3.3.6.3.3.3.6.3.', 2), crash: sp(32, { 0: 5 }) } },
    ],
  },
  {
    id: 'l1-two-step', name: 'Two-Step', feel: '英式車庫的兩步舞：大鼓故意跳過第三拍，搖擺的十六分 hi-hat 一跛一跛。',
    suggestedBpm: 132, bars: 2, swing: 0.22, swingGrid: 240, humanize: 2,
    variants: [
      { name: '基本', steps: { kick: '9.........7.....' + '9......6..7.....', snare: rep('....8.......8...', 2), rim: rep('.......4......3.', 2), hatC: rep('.4.6.4.6.4.6.4.6', 2) } },
      { name: '多一點', steps: { kick: '9.........7.....' + '9......6..7.....', snare: rep('....8.......8...', 2), clap: rep('....6.......6...', 2), rim: rep('.......4......3.', 2), hatC: rep('.4.6.4.6.4.6.4.6', 2), shaker: rep('3.2.3.2.3.2.3.2.', 2) } },
      { name: '過門', steps: { kick: '9.........7.....' + '9......6........', snare: '....8.......8...' + '....8.......8...', rim: '.......4......3.' + '.......4..4.5656', hatC: '.4.6.4.6.4.6.4.6' + '.4.6.4.6.4......' } },
    ],
  },
  {
    id: 'l1-break-lane', name: 'Break Lane', feel: '碎拍舞曲：大鼓和小鼓互相搶位，鬼音像鞋底摩擦地板。',
    suggestedBpm: 130, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    micro: [0, 0, -3, 5],
    variants: [
      { name: '基本', steps: { kick: '9......7..9.....' + '..9..7....9.....', snare: '....9..3.3..9..4' + '.3..9..3....9.3.', hatC: rep('7.5.6.5.7.5.6.5.', 2) } },
      { name: '十六分', steps: { kick: '9......7..9.....' + '..9..7....9.....', snare: '....9..3.3..9..4' + '.3..9..3....9.3.', hatC: rep('7353635373536353', 2), hatO: sp(32, { 30: 5 }) } },
      { name: '過門', steps: { kick: '9......7..9.....' + '..9..7....9.....', snare: '....9..3.3..9..4' + '.3..9..3..5.6789', hatC: '7.5.6.5.7.5.6.5.' + '7.5.6.5.7.5.....', crash: sp(32, { 0: 6 }) } },
    ],
  },
  {
    id: 'l1-chip-runner', name: 'Chip Runner', feel: '電玩關卡的快跑：方波大鼓與雜訊小鼓，十六分音符的點點聲一路衝。',
    suggestedBpm: 152, bars: 2, swing: 0, swingGrid: 240, humanize: 0,
    variants: [
      { name: '基本', steps: { chipKick: '9.....9...9.....' + '9.....9...9..9..', chipSnare: '....9.......9...' + '....9.......9.5.', chipHat: rep('7353', 8) } },
      { name: '多一點', steps: { chipKick: '9.....9...9.....' + '9.....9...9..9..', chipSnare: '....9..4....9...' + '....9..4....9.5.', chipHat: rep('7353', 8) } },
      { name: '過門', steps: { chipKick: '9.....9...9.....' + '9.....9...9.....', chipSnare: '....9.......9...' + '....9.......6789', chipHat: rep('7353', 7) + '7...' } },
    ],
  },

  // ───────────────────────── broken / displaced / polymetric 破碎與錯位 ─────────────────────────
  {
    id: 'l1-three-over-four', name: 'Three Over Four', feel: '三對四：大鼓每三個十六分音符一下，小鼓和 hi-hat 仍守著四拍，兩條時間線互相拉扯。',
    suggestedBpm: 112, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    variants: [
      { name: '基本', steps: { kick: sp(32, { 0: 9, 3: 5, 6: 7, 9: 5, 12: 7, 15: 5, 18: 7, 21: 5, 24: 8, 28: 6 }), snare: rep('....8.......8...', 2), hatC: rep('6...4...5...4...', 2) } },
      { name: '多一點', steps: { kick: sp(32, { 0: 9, 3: 5, 6: 7, 9: 5, 12: 7, 15: 5, 18: 7, 21: 5, 24: 8, 28: 6 }), snare: '....8.......8...' + '....8.......8..3', hatC: rep('6...4...5...4...', 2), woodHigh: sp(32, { 1: 3, 4: 4, 7: 3, 10: 4, 13: 3, 16: 4, 19: 3, 22: 4 }), shaker: rep('3232', 8) } },
    ],
  },
  {
    id: 'l1-fives', name: 'Fives', feel: '五拍一組的句子跨在四拍上：每次重音都落在不同的位置，四小節後才回到原點。',
    suggestedBpm: 120, bars: 4, swing: 0, swingGrid: 240, humanize: 3,
    variants: [
      {
        name: '基本', steps: {
          kick: rep('9.......6...........', 2) + '9.......6...........' + '....',
          snare: rep('............8.......', 2) + '............8.......' + '5.67',
          hatC: rep('6...4...5...4...', 4),
        },
      },
      {
        name: '多一點', steps: {
          kick: rep('9.......6...........', 2) + '9.......6...........' + '....',
          snare: rep('............8.......', 2) + '............8.......' + '5.67',
          hatC: rep('6...4...5...4...', 4),
          rim: rep('......4.........4...', 3) + '....',
          shaker: rep('3.2.', 16),
        },
      },
    ],
  },
  {
    id: 'l1-seven-shadows', name: 'Seven Shadows', feel: '七拍子的影子：二、二、三的步伐走兩次，最後補一小步回到四拍。',
    suggestedBpm: 116, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    variants: [
      { name: '二二三', steps: { kick: rep('9.......6.....', 2) + '7...', snare: rep('....8.......5.', 2) + '..46', hatC: rep('7.4.6.4.7.4.4.', 2) + '5.4.' } },
      { name: '三二二', steps: { kick: rep('9.....6...6...', 2) + '7...', snare: rep('......8.....5.', 2) + '..46', hatC: rep('7.4.4.6.4.6.4.', 2) + '5.4.', rim: rep('..3...........', 2) + '....' } },
    ],
  },
  {
    id: 'l1-late-backbeat', name: 'Late Backbeat', feel: '錯位的反拍：第一小節小鼓晚了一格，第二小節又早了一格，像走路踩錯步。',
    suggestedBpm: 96, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    variants: [
      { name: '基本', steps: { kick: '9.....7...9.....' + '9.....7...9..6..', snare: '.....8.......8..' + '...8.......8....', hatC: rep('7.4.6.4.7.4.6.4.', 2) } },
      { name: '多一點', steps: { kick: '9.....7...9.....' + '9.....7...9..6..', snare: '.....8.......8..' + '...8.......8....', hatC: rep('7.4.6.4.7.4.6.4.', 2), rim: rep('....3.......3...', 2), knock: sp(32, { 31: 4 }) } },
    ],
  },

  // ───────────────────────── soft 輕柔 ─────────────────────────
  {
    id: 'l1-brush-sweep', name: 'Brush Sweep', feel: '刷子慢慢畫圈的爵士抒情：每一下都很輕，只有二四拍稍微亮一點。',
    suggestedBpm: 68, bars: 2, swing: 0.33, swingGrid: 480, humanize: 6,
    variants: [
      { name: '基本', steps: { brush: rep('4.3.6.3.4.3.6.3.', 2), kickSoft: rep('4.......3.......', 2), hatSoft: rep('....5.......5...', 2) } },
      { name: '多一點', steps: { brush: rep('4.3.6.3.4.3.6.3.', 2), kickSoft: rep('4.......3.......', 2), hatSoft: rep('....5.......5...', 2), ride: '5...........4...' + '5.......4.......', rim: sp(32, { 30: 3 }) } },
    ],
  },
  {
    id: 'l1-felt-mallets', name: 'Felt Mallets', feel: '毛氈槌輕敲的低鼓：像遠方的定音鼓，柔軟、圓潤、慢慢滾動。',
    suggestedBpm: 76, bars: 2, swing: 0, swingGrid: 240, humanize: 5,
    variants: [
      { name: '基本', steps: { tomLow: '5.......3...4...' + '5.......3.4.5.6.', tomMid: '....4.....3.....' + '....4...........', kickSoft: rep('6...............', 2) } },
      { name: '三層', steps: { tomLow: '5.......3...4...' + '5.......3.4.5.6.', tomMid: '....4.....3.....' + '....4...........', tomHigh: '......3.......3.' + '..3.............', kickSoft: rep('6...............', 2), triangle: sp(32, { 0: 3 }) } },
    ],
  },
  {
    id: 'l1-pillow', name: 'Pillow Beat', feel: '枕頭一樣軟的節拍：彈指代替小鼓，沙鈴輕輕晃，適合哼歌。',
    suggestedBpm: 80, bars: 2, swing: 0.22, swingGrid: 240, humanize: 6, offsets: { snap: 16 },
    variants: [
      { name: '基本', steps: { kickSoft: '7.....5...6.....' + '7.....5.....4...', snap: rep('....7.......7...', 2), shaker: rep('3.2.3.2.3.2.3.23', 2), rim: sp(32, { 15: 3 }) } },
      { name: '多一點', steps: { kickSoft: '7.....5...6.....' + '7.....5.....4...', snap: rep('....7.......7...', 2), shaker: rep('3.2.3.2.3.2.3.23', 2), rim: sp(32, { 15: 3, 27: 2 }), conga: '...........4....' + '...........4..3.' } },
    ],
  },
  {
    id: 'l1-lullaby-tick', name: 'Lullaby Tick', feel: '搖籃邊的滴答：清脆的響棒與低木頭聲，小節頭一聲三角鐵，很安靜。',
    suggestedBpm: 72, bars: 2, swing: 0, swingGrid: 240, humanize: 3,
    variants: [
      { name: '基本', steps: { clave: rep('..6...5...6...5.', 2), woodLow: rep('7.......6.......', 2), triangle: sp(32, { 0: 6, 16: 4 }) } },
      { name: '多一點', steps: { clave: rep('..6...5...6...5.', 2), woodLow: rep('7.......6.......', 2), triangle: sp(32, { 0: 6, 16: 4 }), kickSoft: rep('4...............', 2), shaker: rep('2.2.2.2.2.2.2.3.', 2) } },
    ],
  },

  // ───────────────────────── ritual / hand drums 儀式與手鼓 ─────────────────────────
  {
    id: 'l1-hand-circle', name: 'Hand Circle', feel: '圍成一圈的手鼓：低鼓、康加、邦哥互相接話，沙鈴把大家串在一起。',
    suggestedBpm: 102, bars: 2, swing: 0, swingGrid: 240, humanize: 6,
    micro: [0, 4, -3, 6],
    variants: [
      { name: '基本', steps: { tomLow: rep('9.....7...9.....', 2), conga: '..5..6.7..5..6..' + '..5..6.7..5.6.7.', bongo: rep('.4.5.4...4.5.4..', 2), shaker: rep('4.3.', 8) } },
      { name: '拍手', steps: { tomLow: rep('9.....7...9.....', 2), conga: '..5..6.7..5..6..' + '..5..6.7..5.6.7.', bongo: rep('.4.5.4...4.5.4..', 2), shaker: rep('4.3.', 8), clap: sp(32, { 4: 6, 12: 6, 20: 6, 26: 5, 28: 7 }) } },
      { name: '呼喚', steps: { tomLow: '9.....7...9.....' + '9.....7...9.8.9.', conga: '..5..6.7..5..6..' + '..5..6.7........', bongo: '.4.5.4...4.5.4..' + '.4.5.4...6.6.7.8', shaker: '4.3.4.3.4.3.4.3.' + '4.3.4.3.........' } },
    ],
  },
  {
    id: 'l1-earth-drum', name: 'Earth Drum', feel: '大地之鼓：巨大的太鼓之間留很多空白，鼓邊的木頭聲數著時間，第四小節一起爆發。',
    suggestedBpm: 84, bars: 4, swing: 0, swingGrid: 240, humanize: 4,
    variants: [
      {
        name: '基本', steps: {
          taiko: '9...............' + '9.......6.......' + '9...............' + '9...6...7.7.8889',
          tomLow: '..4.....4.3.....' + '..4.....4.3.....' + '..4.....4.3...5.' + '................',
          woodHigh: rep('6.3.4.3.5.3.4.3.', 3) + '6.3.4.3.........',
        },
      },
      {
        name: '多一點', steps: {
          taiko: '9...............' + '9.......6.......' + '9...............' + '9...6...7.7.8889',
          tomLow: '..4.....4.3.....' + '..4.....4.3.....' + '..4.....4.3...5.' + '................',
          tomMid: '......4.......3.' + '......4.......3.' + '......4.....4.4.' + '..5...5.6.6.7777',
          woodHigh: rep('6.3.4.3.5.3.4.3.', 3) + '6.3.4.3.........',
          crash: sp(64, { 0: 4 }),
        },
      },
    ],
  },

  // ───────────────────────── march 行進 ─────────────────────────
  {
    id: 'l1-parade', name: 'Parade', feel: '遊行隊伍：大鼓每拍踏一步，小鼓帶著滾奏與重音一路前進。',
    suggestedBpm: 116, bars: 2, swing: 0, swingGrid: 240, humanize: 2,
    variants: [
      {
        name: '基本', steps: {
          kick: rep('9...6...8...6...', 2),
          snare: '9...5.5.8...5.5.9...5.5.7...5555' + '9...5.5.8...5.5.9...5.5.45678...',
          crash: sp(32, { 0: 5 }),
        },
      },
      {
        name: '鈸與鈴', steps: {
          kick: rep('9...6...8...6...', 2),
          snare: '9...5.5.8...5.5.9...5.5.7...5555' + '9...5.5.8...5.5.9...5.5.45678...',
          crash: sp(32, { 0: 5, 16: 3 }),
          triangle: rep('....4.......4...', 2),
          snareSoft: rep('..3...3...3...3.', 2),
        },
      },
    ],
  },
  {
    id: 'l1-toy-soldier', name: 'Toy Soldier', feel: '玩具兵的行進：木頭大鼓、電玩小鼓、響棒在後半拍，有點可愛又有點機械。',
    suggestedBpm: 120, bars: 2, swing: 0, swingGrid: 240, humanize: 0,
    variants: [
      { name: '基本', steps: { woodLow: rep('9...7...8...7...', 2), chipSnare: '....7.5.....7.5.' + '....7.5.....7555', clave: rep('..4...4...4...4.', 2) } },
      { name: '多一點', steps: { woodLow: rep('9...7...8...7...', 2), chipSnare: '....7.5.....7.5.' + '....7.5.....7555', clave: rep('..4...4...4...4.', 2), triangle: sp(32, { 0: 5 }), chipHat: rep('4.3.', 8) } },
    ],
  },
  {
    id: 'l1-procession', name: 'Procession', feel: '緩慢的行列：附點節奏的小鼓很莊重，太鼓在每小節頭，第二小節慢慢漲起來。',
    suggestedBpm: 66, bars: 2, swing: 0, swingGrid: 240, humanize: 4,
    variants: [
      { name: '基本', steps: { taiko: sp(32, { 0: 8, 16: 7 }), kickSoft: sp(32, { 8: 5, 24: 5 }), snareSoft: '6..4....5..4....' + '6..4....2345678.' } },
      { name: '鐘聲', steps: { taiko: sp(32, { 0: 8, 16: 7 }), kickSoft: sp(32, { 8: 5, 24: 5 }), snareSoft: '6..4....5..4....' + '6..4....2345678.', triangle: sp(32, { 0: 4, 16: 3 }), crash: sp(32, { 0: 3 }) } },
    ],
  },

  // ───────────────────────── pulse & ambient 脈動與氛圍 ─────────────────────────
  {
    id: 'l1-heartbeat', name: 'Heartbeat', feel: '心跳與呼吸：柔軟的「咚咚」每兩拍一次，沙鈴像一口氣慢慢吸進再吐出。',
    suggestedBpm: 66, bars: 2, swing: 0, swingGrid: 240, humanize: 2,
    variants: [
      { name: '基本', steps: { kickSoft: rep('84......', 4), shaker: '1122233344455566' + '6655544433322211' } },
      { name: '多一點', steps: { kickSoft: rep('84......', 4), shaker: '1122233344455566' + '6655544433322211', triangle: sp(32, { 24: 3 }), knock: sp(32, { 14: 3 }) } },
    ],
  },
  {
    id: 'l1-three-clocks', name: 'Three Clocks', feel: '三個時鐘同時走：四拍、三拍、十六分音符各走各的，卻總在小節頭相遇。',
    suggestedBpm: 100, bars: 1, swing: 0, swingGrid: 240, humanize: 0,
    variants: [
      { name: '基本', steps: { kickSoft: '7...5...6...5...', woodHigh: '8...6...6...', shaker: '5232423252324232' } },
      { name: '多一點', steps: { kickSoft: '7...5...6...5...', woodHigh: '8...6...6...', shaker: '5232423252324232', clave: sp(24, { 0: 5, 5: 3, 10: 4, 15: 3, 20: 4 }) } },
    ],
  },
];

// ───────────────────────── metadata ─────────────────────────

const M = (
  id: string, family: string, styles: Style[], moods: Mood[], uses: Use[], character: Character,
  tempo: [number, number], note: string, added: MaterialMeta['added'] = 'lib-01',
): MaterialMeta => ({
  id, version: 1, kind: 'groove', family, styles, moods, uses, character, tempo, role: 'drums', harmony: 'any',
  added, source: 'claude-original', note,
});

const META_LIST: MaterialMeta[] = [
  // base grooves (data unchanged; metadata only)
  M('velvet', 'swing', ['neosoul', 'rnb'], ['warm', 'tender'], ['groove', 'loop', 'background'], 'refined', [76, 96], 'Light 16th swing (0.16) with the snare 22 ticks behind: a laid-back Neo Soul pocket.', 'base'),
  M('jazz', 'swing', ['jazz'], ['elegant', 'calm'], ['groove', 'background'], 'familiar', [110, 180], 'Spang-a-lang ride with triplet swing on 8ths; hi-hat foot on 2 and 4; feathered kick.', 'base'),
  M('funk', 'straight', ['funk'], ['energetic', 'playful'], ['groove', 'loop'], 'familiar', [92, 112], 'Straight 16ths, syncopated kick, clap layered on beat 4.', 'base'),
  M('lazy', 'soft', ['electronic', 'jpop'], ['nostalgic', 'calm'], ['background', 'loop'], 'familiar', [70, 88], 'Lo-fi: heavy swing (0.28), late soft snare, muffled kick.', 'base'),
  M('dream', 'halftime', ['artpop', 'pop'], ['dreamy', 'hopeful'], ['background', 'loop'], 'refined', [84, 100], 'Half-time backbeat on 3 over a 2-bar kick; shaker 8ths/16ths.', 'base'),
  M('bossa', 'latin', ['bossa'], ['calm', 'elegant'], ['groove', 'background'], 'familiar', [110, 140], 'Two-bar cross-stick figure over a surdo-like kick; shaker 16ths.', 'base'),
  M('arcade', 'dance', ['game'], ['playful', 'bright'], ['groove', 'loop'], 'familiar', [128, 160], 'Chip kit on a rigid grid (no humanize) — the machine is the point.', 'base'),
  M('ritual', 'ritual', ['cinematic', 'folk'], ['mysterious', 'dark'], ['groove', 'background'], 'bold', [86, 108], 'Taiko + low tom ostinato with conga answers.', 'base'),
  M('broken', 'broken', ['experimental', 'electronic'], ['strange', 'tense'], ['experiment', 'contrast'], 'strange', [96, 124], 'Hats in 3s against 4/4, displaced kicks, wide humanize (26 ticks).', 'base'),
  M('floating', 'pulse', ['ambient'], ['calm', 'lonely'], ['background', 'opening'], 'strange', [60, 84], 'Almost no pulse: sparse knocks with long rests.', 'base'),
  M('cinematic', 'ritual', ['cinematic'], ['tense', 'dark'], ['climax', 'transition'], 'bold', [76, 100], 'Big taiko hits; a snare/tom crescendo across bar 2.', 'base'),
  M('minimal', 'pulse', ['minimalism'], ['calm'], ['background', 'loop'], 'refined', [88, 116], 'Two woods only: a time grid that leaves the melody alone.', 'base'),

  // straight
  M('l1-garage-eights', 'straight', ['rock', 'pop'], ['energetic', 'bright'], ['groove', 'loop', 'climax'], 'familiar', [110, 140],
    'Rock 8-beat. micro: 8th off-beats 5 ticks early (drive) and backbeats 7 ticks late (weight). Kick on 1, &2 (light), 3, &3. Fill: snare-hi-mid-low 16ths on beat 4 of bar 2, crash on the return.'),
  M('l1-city-lights', 'straight', ['citypop', 'jpop'], ['nostalgic', 'warm'], ['groove', 'loop'], 'refined', [100, 118],
    '16th hats with a 6-3-5-3 contour; micro pushes the "e" and "a" 5–7 ticks late for a lilt, snare +6. Open hat on &4. Tambourine variant on 2&4 + off-beats.'),
  M('l1-morning-run', 'straight', ['jpop', 'pop', 'rock'], ['bright', 'hopeful', 'energetic'], ['groove', 'climax'], 'familiar', [126, 150],
    'J-pop 8-beat on the ride; kick anticipates beats (&2, &4), tambourine doubles the backbeat. Off-beats 4 ticks early. Fill: snare+kick unison 8ths into a crash.'),
  M('l1-tight-wire', 'straight', ['funk', 'rnb'], ['playful', 'energetic'], ['groove', 'loop'], 'bold', [90, 108],
    'Ghost-note funk: snare ghosts (3) on e/a around the backbeat; micro "e" early / "a" late keeps the 16ths taut. Cowbell variant: a 3-3-4-2 figure.'),

  // swing
  M('l1-pocket-soul', 'swing', ['neosoul', 'rnb', 'gospel'], ['warm', 'tender'], ['groove', 'loop'], 'refined', [76, 92],
    'Designed "drunk" pocket: kick −10, snare +28, clap +20 ticks; micro [0,+6,−4,+10] makes the 16ths lopsided (long e, short &), plus light swing 0.12. Not random: every bar leans the same way.'),
  M('l1-two-feel', 'swing', ['jazz'], ['elegant', 'calm'], ['groove', 'background'], 'refined', [96, 140],
    'Jazz two-feel: feathered kick on 1 and 3 (bass in two), ride slightly ahead (−5), hat foot 2&4, one cross-stick per 2 bars. Variant adds sparse snare comping.'),
  M('l1-swing-sixteen', 'swing', ['rnb', 'funk'], ['playful', 'warm'], ['groove', 'loop'], 'familiar', [90, 106],
    'Swung 16ths (0.3 on the 16th grid) with a 7-4-6-4 hat contour; clap 8 ticks behind the snare for a soft flam.'),

  // shuffle
  M('l1-sunday-shuffle', 'shuffle', ['gospel', 'rnb'], ['warm', 'hopeful'], ['groove', 'climax'], 'refined', [84, 112],
    'Eighth-triplet grid (12/bar). Hat on triplet 1 and 3 (shuffle), backbeats 10 ticks late via micro, triplet ghost notes. Clap variant: congregation claps + tambourine on 2&4. Fill: snare triplet then hi-mid-low tom triplet.'),
  M('l1-roadhouse', 'shuffle', ['rock', 'folk'], ['energetic', 'warm'], ['groove', 'loop'], 'familiar', [104, 132],
    'Blues/rock shuffle on the ride (long-short), kick on 1 and 3, backbeats slightly early (−6) for urgency. Fill: snare triplet on beat 4.'),
  M('l1-skip-step', 'shuffle', ['pop', 'jpop'], ['playful', 'bright'], ['groove', 'loop'], 'familiar', [96, 112],
    'Shuffled 16ths (swing 0.33 on 240) carried by tambourine instead of hats; claps take the backbeat. Light, hand-played pop shuffle.'),

  // half-time
  M('l1-slow-motion', 'halftime', ['rock', 'cinematic'], ['tense', 'dark'], ['climax', 'contrast'], 'bold', [120, 160],
    'Half-time: snare only on beat 3 (+12 ticks), 8th hats at full tempo — fast pulse, slow body. Fill: tom pairs descending.'),
  M('l1-trap-air', 'halftime', ['electronic', 'rnb'], ['tense', 'dark'], ['groove', 'loop'], 'bold', [130, 150],
    'Half-time electronic: snare+clap (clap +6) on 3; hats on a 32nd grid with a roll at the end of bar 2; triplet variant uses a 24-step 16th-triplet grid. No humanize — programmed on purpose.'),
  M('l1-rain-ballad', 'halftime', ['rnb', 'neosoul'], ['melancholy', 'tender'], ['background', 'groove'], 'refined', [120, 144],
    'R&B ballad in half-time: finger snap on 3 (+10 ticks), soft kick, swung soft hats (0.18). Fill: rising rim-shot 16ths.'),

  // triplet / 12-8
  M('l1-slow-twelve', 'triplet', ['rnb', 'gospel', 'pop'], ['nostalgic', 'tender'], ['background', 'ending'], 'familiar', [54, 72],
    '12/8 ballad felt inside 4/4: 12 eighth-triplets per bar, hats 7-4-4 per beat, backbeats 8 ticks late. Fill: triplet crescendo across beats 3-4.'),
  M('l1-bell-six', 'triplet', ['folk', 'latin'], ['mysterious', 'energetic'], ['groove', 'experiment'], 'strange', [90, 116],
    'A 7-stroke asymmetric bell timeline over 12 pulses (the family of 12/8 bell lines used across West African and Afro-Cuban music — shared vocabulary, not a song). Kick on dotted quarters (6/8), shaker on the four beats (4/4): 3-against-2 at once. Conga answers on the last triplet of each beat.'),
  M('l1-triplet-rain', 'triplet', ['rnb', 'electronic'], ['dreamy', 'melancholy'], ['groove', 'background'], 'refined', [68, 84],
    '24-step 16th-triplet grid; hats accented every 4 steps = quarter-note triplets against the 4/4 backbeat.'),

  // latin & brazilian
  M('l1-bossa-night', 'latin', ['bossa', 'jazz'], ['calm', 'elegant'], ['groove', 'background'], 'refined', [116, 140],
    'Bossa feel with brushes on 8ths, kick in dotted-8th + 16th pairs (surdo-like), original asymmetric 2-bar cross-stick line (a partido-alto-flavoured shape, not the base Bossa Breeze line). micro: 16th "a" +5.'),
  M('l1-street-samba', 'latin', ['latin'], ['energetic', 'bright', 'playful'], ['groove', 'climax'], 'bold', [88, 108],
    'Samba-ish in 4/4 (one bar = two 2/4 samba bars): surdo-style kick soft on 1, strong on 2; ganzá-style shaker accent on the 4th 16th; tamborim-like wood figure (original). micro [0,−6,+4,−2]: uneven inner 16ths as a designed nod to samba swing (not measured data). Call variant ends with a wood "chamada".'),
  M('l1-son-night', 'latin', ['latin'], ['warm', 'elegant'], ['groove', 'loop'], 'familiar', [84, 108],
    'Built on 2-3 son clave (traditional timeline). Cowbell on beats, conga tumbao-style open tones on 4 and &4 (original fill-ins), anticipated soft bass on &2 and 4. Variant adds bongo 8ths.'),
  M('l1-cumbia-walk', 'latin', ['latin', 'folk'], ['warm', 'playful'], ['groove', 'loop'], 'familiar', [84, 100],
    'Cumbia-ish: guiro (new voice) in "long-short-short" per beat, conga on every off-beat 8th (llamador role) 6 ticks late, kick on 1 and 3, bongo improvises (alegre role).'),
  M('l1-baiao-sun', 'latin', ['latin', 'folk'], ['bright', 'energetic'], ['groove', 'loop'], 'bold', [96, 120],
    'Baião-ish: zabumba-style kick in dotted-8th + 16th cells, rim off-beats (bacalhau role), triangle 16ths with the 4th 16th accented (triangle is a new voice).'),

  // dance
  M('l1-warehouse', 'dance', ['electronic'], ['energetic'], ['groove', 'loop', 'climax'], 'familiar', [118, 128],
    'House: four-on-the-floor with 9-8 kick contour, open hats on off-beats 8 ticks late, clap 2&4, shaker 3-5-2-4. Build variant drops the last kick and rolls the clap.'),
  M('l1-mirror-ball', 'dance', ['pop', 'funk'], ['bright', 'playful'], ['groove', 'climax'], 'familiar', [110, 124],
    'Disco: four-floor kick, closed/open hat "tss-chk" on 16ths, real snare 2&4, tambourine accents on the backbeat.'),
  M('l1-two-step', 'dance', ['electronic', 'rnb'], ['playful', 'energetic'], ['groove', 'loop'], 'refined', [128, 136],
    'UK-garage two-step: kick skips beat 3, swung 16th hats on the e/a only (swing 0.22), rim ghosts. Fill: rim roll in bar 2.'),
  M('l1-break-lane', 'dance', ['electronic', 'funk'], ['energetic', 'tense'], ['groove', 'climax'], 'bold', [120, 140],
    'Original breakbeat: kick and snare trade places across 2 bars, ghost snares, micro &-early / a-late. Not a copy of any famous break.'),
  M('l1-chip-runner', 'dance', ['game', 'electronic'], ['playful', 'energetic'], ['groove', 'loop'], 'familiar', [140, 168],
    'Fast chip-tune drums on a rigid grid (humanize 0 by design); 7-3-5-3 chip hat contour; fill: chip snare 16ths.'),

  // broken
  M('l1-three-over-four', 'broken', ['experimental', 'electronic'], ['tense', 'strange'], ['experiment', 'contrast'], 'strange', [100, 124],
    'Kick on every 3rd 16th (8 dotted-8ths = 24 steps) then 4+4 to close the 2-bar loop; snare and hats stay in 4. Variant adds wood on the same 3-cycle, offset by one.'),
  M('l1-fives', 'broken', ['experimental', 'artpop'], ['strange', 'mysterious'], ['experiment'], 'strange', [108, 132],
    '5/4 feel expressed inside 4/4 (WMF meter is fixed 4/4): a 5-quarter phrase (kick 1, kick 3, snare 4) repeats 3 times = 15 beats, plus a 1-beat snare pickup = 4 bars. Hats keep the 4/4 grid, so the accents drift against it.'),
  M('l1-seven-shadows', 'broken', ['experimental', 'rock'], ['tense', 'strange'], ['experiment', 'contrast'], 'strange', [104, 128],
    '7/8 feel inside 4/4: two 14-sixteenth groups (2+2+3 or 3+2+2 eighths) + a 4-sixteenth tag = 2 bars of 4/4.'),
  M('l1-late-backbeat', 'broken', ['experimental', 'rnb'], ['strange', 'playful'], ['contrast', 'experiment'], 'bold', [88, 104],
    'Displaced backbeat: bar 1 snare one 16th late (positions 5, 13), bar 2 one 16th early (3, 11); kick and hats stay put.'),

  // soft
  M('l1-brush-sweep', 'soft', ['jazz', 'chamber'], ['tender', 'calm'], ['background', 'ending'], 'refined', [56, 80],
    'Brush ballad: swung 8th strokes 4-3-6-3 (brighter on 2&4), feathered kick, hat foot. Brush attack is slow (20 ms) so strokes blur like sweeps.'),
  M('l1-felt-mallets', 'soft', ['cinematic', 'chamber', 'classical'], ['calm', 'mysterious'], ['background', 'opening'], 'refined', [64, 88],
    'Mallet-like: low/mid toms at low velocities with a rolling figure at the end of bar 2, soft kick as a floor. Three-layer variant adds the new high tom and a soft triangle.'),
  M('l1-pillow', 'soft', ['jpop', 'electronic', 'folk'], ['tender', 'warm'], ['background', 'loop'], 'familiar', [72, 88],
    'Soft lo-fi: finger snap (+16 ticks) instead of snare, swung shaker (0.22), soft kick; one rim tick per bar.'),
  M('l1-lullaby-tick', 'soft', ['ambient', 'minimalism'], ['tender', 'calm'], ['background', 'ending'], 'refined', [60, 84],
    'Tick-tock: clave on off-beats (6-5 contour), low wood on 1 and 3, triangle at the head of each bar.'),

  // ritual
  M('l1-hand-circle', 'ritual', ['folk', 'latin'], ['warm', 'energetic'], ['groove', 'loop'], 'bold', [92, 112],
    'Interlocking hand drums: low tom (bass), conga (mid), bongo (high) each fill gaps the others leave; micro [0,+4,−3,+6] for a hand-played lope. Call variant: a rising tom/bongo phrase.'),
  M('l1-earth-drum', 'ritual', ['cinematic', 'folk'], ['dark', 'tense'], ['climax', 'opening', 'transition'], 'bold', [72, 96],
    'Four bars: big taiko with lots of space (ma), wood "ka" counting 8ths, low toms answering; bar 4 erupts into unison accents. Ending wood rests so the downbeat lands bare.'),

  // march
  M('l1-parade', 'march', ['classical', 'cinematic'], ['bright', 'energetic'], ['opening', 'climax'], 'familiar', [104, 124],
    'Snare on a 32nd grid: 8th taps with accents, 32nd rolls at the end of each bar; bass drum every beat (9-6-8-6). Cymbal + triangle variant.'),
  M('l1-toy-soldier', 'march', ['game', 'classical'], ['playful', 'strange'], ['opening', 'loop'], 'strange', [108, 132],
    'Toy march: wood as bass drum, chip snare "ra-ta" figures, clave off-beats, no humanize — wind-up toy precision.'),
  M('l1-procession', 'march', ['cinematic', 'classical'], ['dark', 'melancholy'], ['opening', 'ending', 'transition'], 'refined', [56, 76],
    'Slow processional: dotted (dotted-8th + 16th) soft snare, taiko on 1 and 3, a 7-step crescendo into the loop return.'),

  // pulse
  M('l1-heartbeat', 'pulse', ['ambient', 'cinematic'], ['calm', 'lonely'], ['background', 'opening'], 'strange', [56, 76],
    'Soft "lub-dub" (two kicks a 16th apart) every two beats; the shaker runs a 32-step velocity swell 1→6→1 like a breath.'),
  M('l1-three-clocks', 'pulse', ['minimalism', 'ambient'], ['calm', 'mysterious'], ['background', 'experiment'], 'refined', [92, 112],
    'Polyrhythm: kick in 4 (16-grid), wood in 3 (12-grid → half-note triplets), shaker 16ths; they meet only on the downbeat. Variant adds a clave every 5 sixteenth-triplets (a 5-cycle on the 24-grid that restarts each bar).'),
];

export const GROOVE_META: Record<string, MaterialMeta> = Object.fromEntries(META_LIST.map((m) => [m.id, m]));
