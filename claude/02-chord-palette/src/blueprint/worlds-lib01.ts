/**
 * LIBRARY EXPANSION VOL. 01 — parallel worlds (authored in this file).
 *
 * A world keeps the chord skeleton and the melody and changes HOW they are
 * played: harmony timbre, bass timbre, playing style, bass strategy, drums,
 * density and loudness. Every new world changes at least three of these
 * against every other world, and uses only existing timbre ids
 * (core audio/patches.ts) and base groove ids (core domain/grooves.ts).
 */
import type { World } from './worlds';
import type { MaterialMeta, Style, Mood, Use, Character } from '@core/library/meta';

export const LIB01_WORLDS: World[] = [
  { id: 'l1-sunday-hall', name: '週日禮堂', hint: '風琴般的厚和弦重重落下，中間輕聲回應，搖擺的鼓', harmony: 'lantern', bass: 'deep', perf: 'l1-gospel', density: 0.7, velocity: 0.84, bassStyle: 'keep', groove: { on: true, preset: 'jazz' } },
  { id: 'l1-terrace', name: '海邊露台', hint: '柔軟的鋼琴提早半拍進來，輕巧的邊擊', harmony: 'felt', bass: 'roundbass', perf: 'l1-push', density: 0.5, velocity: 0.74, bassStyle: 'fifth', groove: { on: true, preset: 'bossa' } },
  { id: 'l1-neon-drive', name: '霓虹夜車', hint: '電鋼琴穩穩的八分音符，低音一步一步往前開', harmony: 'amber', bass: 'deep', perf: 'l1-pop8', density: 0.6, velocity: 0.82, bassStyle: 'keep', groove: { on: true, preset: 'funk' } },
  { id: 'l1-campfire', name: '營火邊', hint: '木頭般的聲音像吉他一樣上下刷，只有一點點敲擊', harmony: 'wood', bass: 'roundbass', perf: 'l1-strum', density: 0.5, velocity: 0.8, bassStyle: 'keep', groove: { on: true, preset: 'minimal' } },
  { id: 'l1-island', name: '小島午後', hint: '和弦只在拍子後面輕輕一點，低音沉在很下面，鼓慵懶', harmony: 'wood', bass: 'deep', perf: 'l1-offbeat', density: 0.7, velocity: 0.78, bassStyle: 'low', groove: { on: true, preset: 'lazy' } },
  { id: 'l1-nocturne', name: '夜曲', hint: '沒有鼓，鋼琴慢慢地從低跳到高', harmony: 'felt', bass: 'felt', perf: 'l1-arp-wide', density: 0.5, velocity: 0.7, bassStyle: 'keep', groove: { on: false } },
  { id: 'l1-music-box', name: '音樂盒', hint: '小小的鐘聲輕快地轉圈，沒有鼓', harmony: 'glass', bass: 'wood', perf: 'l1-alberti', density: 0.5, velocity: 0.64, bassStyle: 'keep', groove: { on: false } },
  { id: 'l1-chapel', name: '石造教堂', hint: '柔軟的長音一起唱，低音很深，沒有鼓', harmony: 'velvet', bass: 'deep', perf: 'l1-chorale', density: 0.5, velocity: 0.72, bassStyle: 'low', groove: { on: false } },
  { id: 'l1-tide', name: '漲潮', hint: '一開始只有幾個音，越來越滿，遠方的鼓', harmony: 'mist', bass: 'velvet', perf: 'l1-build', density: 0.5, velocity: 0.8, bassStyle: 'low', groove: { on: true, preset: 'floating' } },
  { id: 'l1-faded', name: '褪色的夢', hint: '氣聲般的和弦慢慢變少，最後只剩兩個音', harmony: 'whisper', bass: 'deep', perf: 'l1-fade', density: 0.6, velocity: 0.72, bassStyle: 'keep', groove: { on: true, preset: 'dream' } },
  { id: 'l1-machine', name: '機械花園', hint: '冷冷的金屬聲五步一組地跛行，低音跳到五度，鼓破碎', harmony: 'metal', bass: 'reed', perf: 'l1-limp', density: 0.7, velocity: 0.76, bassStyle: 'fifth', groove: { on: true, preset: 'broken' } },
  { id: 'l1-letters', name: '往返書信', hint: '木管般的聲音和低音輪流說話，沒有鼓', harmony: 'breath', bass: 'roundbass', perf: 'l1-call-answer', density: 0.4, velocity: 0.74, bassStyle: 'keep', groove: { on: false } },
];

// ── metadata (base 8 + lib-01) ──

const M = (
  id: string, family: string, styles: Style[], moods: Mood[], uses: Use[], character: Character, tempo: [number, number], note: string, added: 'base' | 'lib-01' = 'lib-01',
): MaterialMeta => ({ id, version: 1, kind: 'world', family, styles, moods, uses, character, tempo, role: 'any', harmony: 'any', added, source: 'claude-original', note });

const META_LIST: MaterialMeta[] = [
  M('bar', 'night', ['jazz'], ['warm', 'playful'], ['contrast', 'groove'], 'familiar', [80, 140], 'amber / roundbass / swing / jazz.', 'base'),
  M('velvet', 'night', ['neosoul', 'rnb'], ['warm'], ['groove', 'loop'], 'refined', [70, 100], 'amber / deep / cut (density .4) / velvet.', 'base'),
  M('dream', 'dream', ['ambient'], ['dreamy', 'calm'], ['background', 'contrast'], 'refined', [50, 100], 'mist / deep / breath / no drums, bass an octave lower.', 'base'),
  M('odd', 'strange', ['experimental', 'electronic'], ['strange', 'playful'], ['experiment', 'contrast'], 'strange', [90, 130], 'glass / roundbass / cut (density .9) / broken, bass to the fifth.', 'base'),
  M('room', 'intimate', ['minimalism', 'folk'], ['lonely', 'tender'], ['background', 'contrast'], 'refined', [60, 110], 'felt / roundbass / sparse / no drums, soft.', 'base'),
  M('road', 'daylight', ['pop', 'funk'], ['bright', 'energetic'], ['groove', 'loop'], 'familiar', [95, 130], 'wood / roundbass / ripple (density .8) / funk.', 'base'),
  M('film', 'cinematic', ['cinematic', 'jpop'], ['hopeful', 'nostalgic'], ['opening', 'climax'], 'familiar', [70, 120], 'felt / deep / rain / dream drums.', 'base'),
  M('retro', 'motion', ['game', 'electronic'], ['playful', 'energetic'], ['groove', 'contrast'], 'bold', [100, 140], 'gummy / deep / cut (density .7) / arcade.', 'base'),
  M('l1-sunday-hall', 'motion', ['gospel', 'rnb'], ['warm', 'energetic'], ['climax', 'groove'], 'bold', [65, 105], 'Organ-like lantern stabs (gospel style, density .7 so the in-between answers play) over deep bass and swung ride.'),
  M('l1-terrace', 'daylight', ['bossa', 'citypop'], ['calm', 'warm'], ['groove', 'loop'], 'refined', [70, 105], 'Felt piano anticipations, round bass moved to the chord fifth (bossa-style bass colour), bossa drums, soft.'),
  M('l1-neon-drive', 'night', ['citypop', 'pop'], ['energetic', 'nostalgic'], ['groove', 'main'], 'familiar', [95, 125], 'E-piano straight eighths with a walking-rhythm bass on deep, funk drums.'),
  M('l1-campfire', 'intimate', ['folk', 'pop'], ['warm', 'nostalgic'], ['loop', 'background'], 'familiar', [85, 125], 'Wood timbre strummed (rolled down/up strokes) with only the minimal woodblock pulse.'),
  M('l1-island', 'daylight', ['latin', 'pop'], ['calm', 'playful'], ['groove', 'loop'], 'bold', [70, 95], 'Offbeat chops (upper half only) on wood, deep bass an octave lower, lazy drums: generic island offbeat feel.'),
  M('l1-nocturne', 'night', ['classical', 'cinematic'], ['lonely', 'elegant'], ['background', 'opening'], 'refined', [55, 90], 'Felt piano for both hands: quarter-note-triplet wide arpeggio including the bass, no drums.'),
  M('l1-music-box', 'dream', ['game', 'classical'], ['tender', 'playful'], ['background', 'ending'], 'refined', [70, 110], 'Glass bells in an Alberti figure, wood for the low line, quiet, no drums.'),
  M('l1-chapel', 'cinematic', ['classical', 'chamber', 'gospel'], ['calm', 'elegant'], ['ending', 'background'], 'refined', [50, 80], 'Velvet sustained chorale with deep bass an octave lower, no drums.'),
  M('l1-tide', 'cinematic', ['ambient', 'cinematic'], ['hopeful', 'dreamy'], ['transition', 'climax'], 'bold', [70, 110], 'Mist pad in the build style (layers enter over the strip), velvet low bass, floating percussion.'),
  M('l1-faded', 'dream', ['ambient', 'artpop'], ['melancholy', 'dreamy'], ['ending', 'transition'], 'refined', [60, 100], 'Breathy whisper chords in the fade style, deep bass, dream-pop drums.'),
  M('l1-machine', 'strange', ['experimental', 'electronic', 'game'], ['strange', 'tense'], ['experiment', 'contrast'], 'strange', [80, 120], 'Dark metal in five-sixteenth limping groups, reed as a wobbly bass on the fifth, broken drums.'),
  M('l1-letters', 'intimate', ['chamber', 'jazz'], ['tender', 'playful'], ['contrast', 'background'], 'refined', [80, 120], 'Woodwind-like breath timbre and round bass in call-and-answer, inner voices only at normal density (.4 keeps them out), no drums.'),
];

export const WORLD_META: Record<string, MaterialMeta> = Object.fromEntries(META_LIST.map((m) => [m.id, m]));
