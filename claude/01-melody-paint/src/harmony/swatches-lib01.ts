/**
 * LIBRARY EXPANSION VOL. 01 — harmony swatches (authored in this file).
 *
 * How a swatch is really voiced (voicing.ts): intervals below 12 form the
 * close "core" (any rotation, chosen by register / voice leading); intervals
 * ≥ 12 are placed at the next matching pitch ABOVE the core's top voice (not
 * at their literal distance from the root). An interval whose pitch class is
 * already in the core is dropped. So [0, 16] voices exactly like [0, 4]; such
 * spellings are not used here.
 *
 * Because the voicer picks the rotation, two swatches with the same set of
 * pitch classes can end up as the same stack at some roots — so no new swatch
 * repeats the pitch-class set of any other (tested). Colours derived from an
 * existing one (a shell, a thinner or richer relative) keep a `parent` in their
 * metadata, so they never pose as unrelated new material.
 */
import type { SwatchDef } from './swatches';
import type { MaterialMeta, Style, Mood, Use, Character, Relation } from '../library/meta';

export const LIB01_SWATCHES: SwatchDef[] = [
  // ── 明亮與開放 ──
  { id: 'l1-sixth', name: '六度', family: 'bright', intervals: [0, 9], color: '#F6E3A8', hint: '只有兩個音，甜而透明', theory: 'major sixth dyad (root + 6)' },
  { id: 'l1-sixspread', name: '遠方的六', family: 'bright', intervals: [0, 9, 16], color: '#E9C46A', hint: '像遠處傳來的和聲，溫和明亮', theory: '6 no 5, 3rd lifted above the 6th' },
  { id: 'l1-add11', name: '亮片', family: 'bright', intervals: [0, 4, 7, 17], color: '#FFD6A5', hint: '亮亮的，帶一點閃爍的摩擦', theory: 'add11 (11th above the triad)' },
  { id: 'l1-pentcloud', name: '晴雲', family: 'bright', intervals: [0, 2, 4, 9], color: '#CDE7B0', hint: '四個音靠在一起，像一團明亮的雲', theory: '6/9 without the 5th, close cluster' },
  { id: 'l1-poly11', name: '暖陽', family: 'bright', intervals: [0, 10, 14, 17], color: '#F4A259', hint: '溫暖飽滿，不急著解決', theory: 'bVII triad over the root (Bb/C = 9sus4 "11" voicing)' },
  { id: 'l1-sus4add9', name: '山谷', family: 'bright', intervals: [0, 5, 7, 14], color: '#A8D5BA', hint: '空曠、沒有三音，上方一點亮光', theory: 'sus4 add9' },
  // ── 柔軟與回憶 ──
  { id: 'l1-mtenth', name: '小十度', family: 'soft', intervals: [0, 15], color: '#9DB4C0', hint: '兩個音，安靜的暗色', theory: 'root + minor 10th (dyad)' },
  { id: 'l1-maj9no3', name: '午睡', family: 'soft', intervals: [0, 7, 11, 14], color: '#E3B5A4', hint: '開闊而柔和，像慢慢醒來', theory: 'maj9 without the 3rd (root–5–7–9)' },
  { id: 'l1-maj7shell', name: '薄紗', family: 'soft', intervals: [0, 11, 16], color: '#EBC8C4', hint: '透明，只留下輪廓', theory: 'maj7 shell (root, 7, 3rd above; no 5)' },
  { id: 'l1-m6', name: '外婆家', family: 'soft', intervals: [0, 3, 7, 9], color: '#B39CD0', hint: '懷舊、帶一點甜的暗色', theory: 'm6 (also the colour of the borrowed minor iv)' },
  { id: 'l1-m69', name: '深秋', family: 'soft', intervals: [0, 3, 7, 9, 14], color: '#8E7DBE', hint: '柔軟的暗色裡有很多層', theory: 'm6/9' },
  { id: 'l1-m7shell', name: '輕嘆', family: 'soft', intervals: [0, 10, 15], color: '#A3A7C9', hint: '只留骨架的柔和暗色', theory: 'm7 shell (root–7, minor 3rd on top, no 5)' },
  { id: 'l1-madd11', name: '夜霧', family: 'soft', intervals: [0, 3, 7, 17], color: '#8D99AE', hint: '柔軟的暗色，邊緣模糊', theory: 'minor add11' },
  { id: 'l1-9sus4', name: '遠方來信', family: 'soft', intervals: [0, 5, 7, 10, 14], color: '#D4A373', hint: '懸著，但很溫暖', theory: '9sus4' },
  // ── 夢境與曖昧 ──
  { id: 'l1-maj13', name: '絲綢', family: 'dream', intervals: [0, 4, 7, 11, 14, 21], color: '#F1C0E8', hint: '寬闊、細緻、閃亮', theory: 'maj13' },
  { id: 'l1-lydpoly', name: '天窗', family: 'dream', intervals: [0, 4, 7, 14, 18, 21], color: '#A0C4FF', hint: '高處打開一扇窗，亮得有點不真實', theory: 'II triad over I triad (maj13#11, lydian upper structure)' },
  { id: 'l1-augmaj7', name: '鏡中', family: 'dream', intervals: [0, 4, 8, 11], color: '#BDB2FF', hint: '熟悉的光，但被扭曲了一點', theory: 'maj7#5' },
  { id: 'l1-quartal4', name: '疊石', family: 'dream', intervals: [0, 5, 10, 15], color: '#7895B2', hint: '一層一層疊上的四度，不明不暗', theory: 'quartal, four notes' },
  { id: 'l1-quartal5', name: '藍色階梯', family: 'dream', intervals: [0, 5, 10, 15, 20], color: '#5E7CE2', hint: '四度一路往上疊，越疊越遠', theory: 'quartal, five notes' },
  { id: 'l1-wholecloud', name: '失重', family: 'dream', intervals: [0, 2, 4, 6], color: '#CDB4DB', hint: '沒有重心，一直飄著', theory: 'whole-tone cluster' },
  { id: 'l1-lyddom', name: '遠航', family: 'dream', intervals: [0, 4, 10, 18], color: '#90DBF4', hint: '有推進力，又帶點奇幻', theory: '7#11 (lydian dominant, no 5)' },
  // ── 張力與異色 ──
  { id: 'l1-dom7shell', name: '骨架', family: 'tension', intervals: [0, 10, 16], color: '#E76F51', hint: '只留骨架的推力', theory: 'dominant 7 shell (root, b7, 3rd above; no 5)' },
  { id: 'l1-mmaj7', name: '偵探', family: 'tension', intervals: [0, 3, 7, 11], color: '#4A4E69', hint: '暗色裡有一根緊繃的線', theory: 'm(maj7)' },
  { id: 'l1-7b9', name: '暗刺', family: 'tension', intervals: [0, 4, 10, 13], color: '#D1495B', hint: '強烈地想往前走', theory: '7b9 (no 5)' },
  { id: 'l1-7aug', name: '傾斜', family: 'tension', intervals: [0, 4, 8, 10], color: '#EF8354', hint: '站不穩，往一邊倒', theory: '7#5' },
  { id: 'l1-dom13', name: '霓虹', family: 'tension', intervals: [0, 4, 10, 14, 21], color: '#F28482', hint: '熱鬧、有光澤的推進', theory: '13 (no 5, no 11)' },
  { id: 'l1-dim', name: '窄門', family: 'tension', intervals: [0, 3, 6], color: '#6D597A', hint: '小小的，不安定', theory: 'diminished triad' },
  { id: 'l1-tritpoly', name: '雙面', family: 'tension', intervals: [0, 4, 7, 18, 22, 25], color: '#9A031E', hint: '兩個明亮的和弦同時響，互相拉扯', theory: 'tritone polychord (F#/C)' },
  { id: 'l1-phrypoly', name: '異鄉', family: 'tension', intervals: [0, 13, 17, 20], color: '#355070', hint: '低處一個音，上面是遙遠的另一個和弦', theory: 'bII triad over the root (Db/C, phrygian colour)' },
  // ── 安定與留白 ──
  { id: 'l1-third', name: '兩個人', family: 'still', intervals: [0, 4], color: '#EDE0D4', hint: '最簡單的兩個音', theory: 'major third dyad' },
  { id: 'l1-fourth', name: '遠鐘', family: 'still', intervals: [0, 5], color: '#B8B8AA', hint: '空空的兩個音，像遠處的鐘', theory: 'perfect fourth dyad (root + 4)' },
  { id: 'l1-fog', name: '霧中燈', family: 'still', intervals: [0, 7, 10, 14], color: '#C9CBA3', hint: '沒有三音，開放而安靜', theory: '9 without the 3rd (root–5–b7–9)' },
];

// ── metadata (base 28 + lib-01) ──

const M = (
  id: string, family: string, styles: Style[], moods: Mood[], uses: Use[], character: Character,
  harmony: MaterialMeta['harmony'], note: string, extra: { added?: 'base' | 'lib-01'; parent?: [string, Relation] } = {},
): MaterialMeta => ({
  id, version: 1, kind: 'swatch', family, styles, moods, uses, character, role: 'chords', harmony,
  added: extra.added ?? 'lib-01', source: 'claude-original', note,
  ...(extra.parent ? { parent: { id: extra.parent[0], relation: extra.parent[1] } } : {}),
});
const B = { added: 'base' as const };

const META_LIST: MaterialMeta[] = [
  // base (unchanged data; metadata only)
  M('dawn', 'bright', ['pop', 'jpop', 'folk'], ['bright', 'hopeful'], ['opening', 'main'], 'familiar', 'diatonic', 'Major triad.', B),
  M('window', 'bright', ['pop', 'jpop', 'citypop'], ['bright', 'hopeful'], ['main', 'color'], 'familiar', 'diatonic', 'add9.', B),
  M('clear', 'bright', ['rock', 'ambient', 'cinematic'], ['calm'], ['opening', 'background'], 'familiar', 'any', 'Open fifth (octave pc dropped by the voicer).', B),
  M('water', 'bright', ['ambient', 'pop'], ['calm', 'dreamy'], ['color', 'continue'], 'familiar', 'any', 'sus2.', B),
  M('breeze', 'bright', ['folk', 'pop', 'citypop'], ['warm', 'bright'], ['main', 'ending'], 'familiar', 'diatonic', 'Major 6.', B),
  M('photo', 'soft', ['citypop', 'neosoul', 'jpop'], ['nostalgic', 'tender'], ['main', 'color'], 'familiar', 'diatonic', 'maj7 close.', B),
  M('rain', 'soft', ['pop', 'folk', 'jpop'], ['melancholy'], ['main', 'answer'], 'familiar', 'diatonic', 'Minor triad.', B),
  M('letter', 'soft', ['neosoul', 'rnb', 'jazz'], ['tender', 'nostalgic'], ['main', 'loop'], 'familiar', 'diatonic', 'm7 close.', B),
  M('amber', 'soft', ['neosoul', 'jazz'], ['warm', 'elegant'], ['color', 'loop'], 'refined', 'diatonic', 'm9.', B),
  M('afternoon', 'soft', ['bossa', 'jazz', 'citypop'], ['warm', 'calm'], ['ending', 'color'], 'refined', 'diatonic', '6/9.', B),
  M('float', 'dream', ['citypop', 'neosoul', 'ambient'], ['dreamy', 'elegant'], ['color', 'main'], 'refined', 'diatonic', 'maj9 close.', B),
  M('frosted', 'dream', ['neosoul', 'ambient'], ['dreamy', 'mysterious'], ['color', 'continue'], 'refined', 'diatonic', 'm11.', B),
  M('astral', 'dream', ['jazz', 'ambient', 'cinematic'], ['mysterious'], ['color', 'transition'], 'strange', 'any', 'Quartal triad.', B),
  M('moonedge', 'dream', ['impressionism', 'cinematic', 'jazz'], ['dreamy', 'strange'], ['color', 'ending'], 'refined', 'chromatic', 'maj7#11.', B),
  M('thinice', 'dream', ['pop', 'ambient', 'rock'], ['calm', 'hopeful'], ['question', 'continue'], 'familiar', 'any', 'sus4.', B),
  M('question', 'tension', ['pop', 'jazz', 'classical'], ['tense'], ['question', 'transition'], 'familiar', 'diatonic', 'Dominant 7.', B),
  M('unsaid', 'tension', ['pop', 'gospel', 'neosoul'], ['hopeful', 'tense'], ['question', 'transition'], 'familiar', 'diatonic', '7sus4.', B),
  M('darkdoor', 'tension', ['jazz', 'classical'], ['dark', 'melancholy'], ['transition', 'question'], 'refined', 'diatonic', 'm7b5.', B),
  M('otherworld', 'tension', ['cinematic', 'game'], ['strange', 'mysterious'], ['transition', 'color'], 'strange', 'chromatic', 'Augmented triad.', B),
  M('crack', 'tension', ['cinematic', 'classical'], ['tense', 'dark'], ['transition', 'climax'], 'bold', 'chromatic', 'Diminished 7.', B),
  M('shards', 'tension', ['experimental', 'cinematic'], ['strange', 'tense'], ['experiment', 'color'], 'strange', 'free', 'Semitone cluster over a fifth.', B),
  M('home', 'still', ['pop', 'classical', 'folk'], ['calm', 'warm'], ['ending', 'return'], 'familiar', 'diatonic', 'Contextual tonic (major or minor by palette), root–5–10 layout.', B),
  M('horizon', 'still', ['ambient', 'minimalism'], ['calm', 'lonely'], ['background', 'opening'], 'familiar', 'any', 'Octave pedal.', B),
  M('breath', 'still', ['ambient', 'minimalism'], ['calm'], ['background', 'transition'], 'refined', 'any', 'Rest.', B),
  M('farhills', 'dream', ['ambient', 'cinematic', 'folk'], ['calm', 'hopeful'], ['background', 'color'], 'refined', 'any', 'Stacked fifths, 4 notes.', B),
  M('dusk', 'soft', ['jpop', 'pop', 'cinematic'], ['melancholy', 'hopeful'], ['main', 'color'], 'familiar', 'diatonic', 'Minor add9.', B),
  M('bluepane', 'tension', ['rnb', 'funk', 'rock'], ['tense', 'playful'], ['groove', 'color'], 'bold', 'chromatic', '7#9 (no 5).', B),
  M('glow', 'bright', ['jpop', 'pop', 'ambient'], ['warm', 'tender'], ['color', 'main'], 'familiar', 'diatonic', 'add2 close.', B),
  // lib-01
  M('l1-sixth', 'bright', ['classical', 'folk', 'chamber'], ['bright', 'tender'], ['opening', 'background'], 'familiar', 'diatonic', 'Two-voice writing: a bare major sixth; with the bass it reads as a light major-6 colour.'),
  M('l1-sixspread', 'bright', ['folk', 'impressionism', 'pop'], ['warm', 'nostalgic'], ['ending', 'color'], 'refined', 'diatonic', 'Root–6th–10th: the sweet open 6 voicing; no fifth.', { parent: ['breeze', 'variant'] }),
  M('l1-add11', 'bright', ['pop', 'rock', 'artpop'], ['bright', 'playful'], ['color', 'main'], 'bold', 'diatonic', 'Major triad with the 11th placed above: the 3rd–11th rub (a minor 9th apart) gives a shimmer.'),
  M('l1-pentcloud', 'bright', ['ambient', 'jpop', 'game'], ['bright', 'dreamy'], ['color', 'background'], 'refined', 'diatonic', 'Four pentatonic tones (1–2–3–6) in close position: a soft cluster without the anchoring fifth.'),
  M('l1-poly11', 'bright', ['gospel', 'neosoul', 'rnb'], ['warm', 'hopeful'], ['transition', 'color'], 'refined', 'diatonic', 'Slash/polychord voicing: whole-step-below triad over the root; the gospel "11" sound, a softer cousin of 9sus4.', { parent: ['l1-9sus4', 'variant'] }),
  M('l1-sus4add9', 'bright', ['folk', 'ambient', 'rock'], ['calm', 'hopeful'], ['opening', 'background'], 'familiar', 'any', 'sus4 with the 9th on top: open, neither major nor minor.', { parent: ['thinice', 'development'] }),
  M('l1-mtenth', 'soft', ['classical', 'chamber', 'folk'], ['melancholy', 'calm'], ['background', 'answer'], 'familiar', 'diatonic', 'Root and minor tenth only.'),
  M('l1-maj9no3', 'soft', ['citypop', 'jazz', 'ambient'], ['tender', 'calm'], ['color', 'background'], 'refined', 'diatonic', 'maj9 with no third: the 7–9 shimmer without the major-third sweetness.', { parent: ['float', 'development'] }),
  M('l1-maj7shell', 'soft', ['jazz', 'bossa'], ['tender', 'calm'], ['color', 'loop'], 'refined', 'diatonic', 'Shell voicing root–7–10.', { parent: ['photo', 'variant'] }),
  M('l1-m6', 'soft', ['jazz', 'bossa', 'cinematic'], ['nostalgic', 'melancholy'], ['color', 'transition'], 'refined', 'diatonic', 'm6: placed on the 4th degree of a major key it is the borrowed iv (iv–I "plagal sigh").'),
  M('l1-m69', 'soft', ['bossa', 'jazz', 'neosoul'], ['melancholy', 'elegant'], ['color', 'ending'], 'refined', 'diatonic', 'm6/9: dorian-flavoured minor tonic colour.', { parent: ['l1-m6', 'development'] }),
  M('l1-m7shell', 'soft', ['jazz', 'neosoul'], ['tender', 'lonely'], ['loop', 'background'], 'refined', 'diatonic', 'Shell voicing root–7–minor 10th.', { parent: ['letter', 'variant'] }),
  M('l1-madd11', 'soft', ['neosoul', 'rnb', 'jpop'], ['tender', 'dreamy'], ['loop', 'color'], 'refined', 'diatonic', 'Minor triad with the 11th above: the 3rd/11th whole-step rub, no seventh.'),
  M('l1-9sus4', 'soft', ['neosoul', 'gospel', 'citypop'], ['warm', 'hopeful'], ['transition', 'question'], 'familiar', 'diatonic', '9sus4: dominant function without the leading-tone pull.', { parent: ['unsaid', 'development'] }),
  M('l1-maj13', 'dream', ['citypop', 'jazz', 'neosoul'], ['dreamy', 'elegant'], ['main', 'color'], 'refined', 'diatonic', 'maj13: maj9 plus the 13th on top — six notes; best with thickness 0 or less.', { parent: ['float', 'development'] }),
  M('l1-lydpoly', 'dream', ['cinematic', 'impressionism', 'jazz'], ['dreamy', 'hopeful'], ['climax', 'color'], 'bold', 'chromatic', 'Upper-structure triad a whole step above the root triad (lydian #11).', { parent: ['moonedge', 'development'] }),
  M('l1-augmaj7', 'dream', ['impressionism', 'jazz', 'cinematic'], ['strange', 'dreamy'], ['color', 'transition'], 'strange', 'chromatic', 'maj7#5 (lydian augmented).'),
  M('l1-quartal4', 'dream', ['jazz', 'cinematic', 'ambient'], ['mysterious', 'calm'], ['color', 'background'], 'refined', 'any', 'Four stacked fourths: modal, neither major nor minor.', { parent: ['astral', 'development'] }),
  M('l1-quartal5', 'dream', ['jazz', 'cinematic', 'ambient'], ['mysterious', 'dark'], ['color', 'climax'], 'strange', 'any', 'Five stacked fourths: modal, darker than four (the b6 appears on top).', { parent: ['l1-quartal4', 'development'] }),
  M('l1-wholecloud', 'dream', ['impressionism', 'experimental', 'ambient'], ['dreamy', 'strange'], ['color', 'experiment'], 'strange', 'chromatic', 'Four notes of the whole-tone scale in close position.'),
  M('l1-lyddom', 'dream', ['jazz', 'cinematic', 'game'], ['hopeful', 'strange'], ['transition', 'color'], 'refined', 'chromatic', 'Lydian dominant without the fifth (root–3–b7–#11).'),
  M('l1-dom7shell', 'tension', ['jazz', 'gospel', 'funk'], ['tense', 'warm'], ['transition', 'question'], 'familiar', 'diatonic', 'Shell voicing root–b7–10.', { parent: ['question', 'variant'] }),
  M('l1-mmaj7', 'tension', ['cinematic', 'jazz'], ['mysterious', 'tense'], ['color', 'transition'], 'bold', 'chromatic', 'm(maj7): minor triad with the leading tone.'),
  M('l1-7b9', 'tension', ['jazz', 'latin', 'classical'], ['tense', 'dark'], ['transition', 'question'], 'bold', 'chromatic', '7b9 without the fifth; the strongest pull toward the next chord.'),
  M('l1-7aug', 'tension', ['jazz', 'gospel', 'rnb'], ['tense', 'playful'], ['transition', 'question'], 'refined', 'chromatic', '7#5.'),
  M('l1-dom13', 'tension', ['funk', 'jazz', 'citypop'], ['energetic', 'bright'], ['groove', 'transition'], 'refined', 'diatonic', '13 (root–3–b7–9–13): bright, sweet dominant.'),
  M('l1-dim', 'tension', ['classical', 'folk', 'game'], ['tense', 'melancholy'], ['transition', 'question'], 'familiar', 'diatonic', 'Diminished triad (vii°).'),
  M('l1-tritpoly', 'tension', ['cinematic', 'experimental', 'classical'], ['strange', 'tense'], ['climax', 'experiment'], 'strange', 'chromatic', 'Two major triads a tritone apart (polychord).'),
  M('l1-phrypoly', 'tension', ['cinematic', 'latin', 'experimental'], ['dark', 'mysterious'], ['color', 'transition'], 'strange', 'chromatic', 'Semitone-above triad over the root: phrygian colour as a slash chord.'),
  M('l1-third', 'still', ['folk', 'minimalism', 'chamber'], ['tender', 'calm'], ['background', 'answer'], 'familiar', 'diatonic', 'Bare major third (with the bass: a two-voice major sound).'),
  M('l1-fourth', 'still', ['ambient', 'minimalism', 'folk'], ['lonely', 'calm'], ['background', 'opening'], 'refined', 'any', 'Bare perfect fourth over the bass root: hollow, bell-like, open to any mode.'),
  M('l1-fog', 'still', ['ambient', 'cinematic', 'folk'], ['calm', 'dreamy'], ['background', 'ending'], 'refined', 'any', 'Dominant 9 without the third: soft pull, no major/minor decision.'),
];

export const SWATCH_META: Record<string, MaterialMeta> = Object.fromEntries(META_LIST.map((m) => [m.id, m]));
