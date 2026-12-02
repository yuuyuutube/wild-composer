/**
 * LIBRARY EXPANSION VOL. 01 — progression sketches (底稿 in 02).
 *
 * Same contract as the base sketches: each slot asks for a KIND of colour
 * (category, families or ids, root rule, voicing); the context engine finds
 * the real chord for this melody / palette / seed. Root rules are written
 * relative to the palette home (and sometimes the previous chord), so a
 * sketch is a compositional gesture, not a fixed key or song.
 */
import type { SketchDef, RootCtx } from './sketches';
import type { MaterialMeta, Style, Mood, Use, Character } from '../library/meta';

const m12 = (v: number) => ((v % 12) + 12) % 12;
const at = (...steps: number[]) => (c: RootCtx) => steps.map((s) => m12(c.home + s));
const fromPrev = (...steps: number[]) => (c: RootCtx) => steps.map((s) => m12((c.prev ?? c.home) + s));

export const LIB01_HSKETCHES: SketchDef[] = [
  {
    // the floor never moves; the colours travel above it and come back
    id: 'l1-pedal-journey', name: '不動的地面', hint: '低音一直不動，上面的顏色出門旅行再回來',
    slots: [
      { cat: 'continue', roots: at(0), families: ['bright', 'still', 'soft'], voicing: { bass: 'pedal' } },
      { cat: 'continue', roots: at(5, 2, 9, 7), families: ['bright', 'soft', 'dream'], voicing: { bass: 'pedal' } },
      { cat: 'turn', roots: at(10, 8, 3, 1), families: ['dream', 'tension'], voicing: { bass: 'pedal' } },
      { cat: 'settle', roots: at(0), families: ['bright', 'soft', 'still'], voicing: { bass: 'pedal' } },
    ],
  },
  {
    // A B | B' A' — a palindrome: the second half is the first half seen in a mirror
    id: 'l1-mirror', name: '照鏡子', hint: '走過去，再照原路倒著走回來',
    slots: [
      { cat: 'continue', roots: at(0), families: ['bright', 'soft'] },
      { cat: 'turn', roots: at(9, 4, 5, 8), families: ['soft', 'dream', 'tension'] },
      { cat: 'continue', same: 1, revoice: { spread: 'open', bass: 'third' } },
      { cat: 'settle', same: 0, revoice: { spread: 'wide' } },
    ],
  },
  {
    // thin and close → thick and wide; the last colour opens up at home
    id: 'l1-slow-bloom', name: '慢慢開花', hint: '從兩三個音開始，一格比一格更寬、更厚', perf: 'l1-build',
    slots: [
      { cat: 'continue', roots: at(0), families: ['still', 'bright'], voicing: { thickness: -2, spread: 'close' } },
      { cat: 'continue', roots: at(5, 9, 2), families: ['bright', 'soft'], voicing: { thickness: -1, spread: 'close' } },
      { cat: 'turn', families: ['soft', 'dream'], voicing: { thickness: 0, spread: 'open' } },
      { cat: 'settle', roots: at(0), families: ['dream', 'soft', 'bright'], voicing: { thickness: 1, spread: 'wide' } },
    ],
  },
  {
    // the root climbs by semitones into home: each step a little more tension, then light
    id: 'l1-chromatic-climb', name: '半音爬上來', hint: '低音一格一格往上爬，最後走進家門',
    slots: [
      { cat: 'continue', roots: at(9), families: ['soft', 'dream'] },
      { cat: 'continue', roots: at(10), families: ['dream', 'tension', 'bright'] },
      { cat: 'turn', roots: at(11), families: ['tension'] },
      { cat: 'settle', roots: at(0), families: ['bright', 'still', 'soft'] },
    ],
  },
  {
    // plagal homecoming: before home, the IV chord turns minor (a borrowed colour) — the "amen" sigh
    id: 'l1-plagal-home', name: '溫柔回家', hint: '回家前，先經過一個帶點憂傷的顏色',
    slots: [
      { cat: 'continue', roots: at(0), families: ['bright', 'soft'] },
      { cat: 'continue', roots: at(9, 4), families: ['soft', 'dream'] },
      { cat: 'turn', roots: at(5), ids: ['l1-m6', 'l1-m69', 'rain', 'letter', 'amber', 'dusk', 'l1-m7shell'] },
      { cat: 'settle', roots: at(0), families: ['bright', 'still'] },
    ],
  },
  {
    // modal mixture: the same home turns to its parallel minor, then the borrowed bVII and bVI
    id: 'l1-modal-shift', name: '換一片天空', hint: '同一個家，天空忽然換了顏色',
    slots: [
      { cat: 'continue', roots: at(0), families: ['bright'] },
      { cat: 'turn', roots: at(0), ids: ['rain', 'letter', 'dusk', 'amber', 'frosted', 'l1-m69', 'l1-mmaj7'] },
      { cat: 'continue', roots: at(10), families: ['bright', 'soft'] },
      { cat: 'suspend', roots: at(8), families: ['dream', 'bright', 'soft'] },
    ],
  },
  {
    // a call, a silent bar, its far-away echo (thinner, wider), then an answer in a new colour
    id: 'l1-echo', name: '山谷回聲', hint: '喊一聲，安靜一下，遠遠傳回來，再回答',
    slots: [
      { cat: 'continue', roots: at(0), families: ['bright', 'soft', 'dream'] },
      { cat: 'continue', rest: true },
      { cat: 'continue', same: 0, revoice: { spread: 'wide', thickness: -2, bass: 'none' } },
      { cat: 'settle', families: ['soft', 'still', 'bright'] },
    ],
  },
  {
    // each step a fourth higher and one notch more tension; it stops on the top rung, unresolved
    id: 'l1-tension-ladder', name: '張力階梯', hint: '每一格都比前一格更緊，停在最高的地方',
    slots: [
      { cat: 'settle', roots: at(0), families: ['still', 'bright'] },
      { cat: 'continue', roots: fromPrev(5), families: ['soft', 'bright'] },
      { cat: 'turn', roots: fromPrev(5), families: ['tension', 'dream'] },
      { cat: 'suspend', roots: fromPrev(5, 6), families: ['tension'] },
    ],
  },
];

// ── metadata (base 8 + lib-01) ──

const M = (
  id: string, family: string, styles: Style[], moods: Mood[], uses: Use[], character: Character, note: string, added: 'base' | 'lib-01' = 'lib-01',
): MaterialMeta => ({ id, version: 1, kind: 'sketch', family, styles, moods, uses, character, role: 'chords', harmony: 'any', added, source: 'claude-original', note });

const META_LIST: MaterialMeta[] = [
  M('qa', 'dialogue', ['pop', 'jpop'], ['hopeful'], ['question', 'answer'], 'familiar', 'continue → turn → suspend → settle on home.', 'base'),
  M('roundtrip', 'story', ['pop', 'folk'], ['warm', 'hopeful'], ['main', 'ending'], 'familiar', 'Home → near roots → far roots → home.', 'base'),
  M('float', 'space', ['ambient', 'cinematic'], ['dreamy', 'calm'], ['background', 'continue'], 'refined', 'Dream colours over a pedal, ends suspended; plays with breath.', 'base'),
  M('shadow', 'contrast', ['jpop', 'citypop'], ['nostalgic', 'melancholy'], ['main', 'color'], 'refined', 'Bright tonic alternating with minor / borrowed colours on bVI, bVII, IV.', 'base'),
  M('sink', 'growth', ['cinematic', 'artpop'], ['melancholy', 'dark'], ['transition', 'main'], 'refined', 'Root descends by step each bar.', 'base'),
  M('twocolor', 'loop', ['neosoul', 'minimalism'], ['calm', 'tender'], ['loop', 'background'], 'familiar', 'A B A′ B′ — two colours, re-voiced.', 'base'),
  M('swerve', 'contrast', ['pop', 'artpop'], ['playful', 'strange'], ['contrast', 'transition'], 'bold', 'Regular start, sudden far turn (tritone / b3 / b6 / b2) at the end.', 'base'),
  M('unsaid', 'story', ['pop', 'neosoul'], ['hopeful', 'tender'], ['question', 'continue'], 'familiar', 'Ends on a suspended colour.', 'base'),
  M('l1-pedal-journey', 'story', ['ambient', 'cinematic', 'minimalism'], ['calm', 'mysterious'], ['background', 'main'], 'refined', 'Tonic pedal under every bar; upper colours go to IV/II/VI/V, then bVII/bVI/bIII/bII, and return. Pedal-point harmony.'),
  M('l1-mirror', 'loop', ['pop', 'jpop', 'classical'], ['nostalgic', 'calm'], ['loop', 'main'], 'familiar', 'Palindrome A B B′ A′: the return re-voices both chords (B with the third in the bass, A wide).'),
  M('l1-slow-bloom', 'growth', ['cinematic', 'ambient', 'pop'], ['hopeful', 'dreamy'], ['opening', 'climax'], 'refined', 'Thickness −2 → +1 and spread close → wide across the four bars; suggests the build playing style.'),
  M('l1-chromatic-climb', 'growth', ['jazz', 'cinematic', 'citypop'], ['tense', 'hopeful'], ['transition', 'ending'], 'bold', 'Roots vi → bVII → VII → I (chromatic ascent into the tonic); tension family on the leading-tone chord.'),
  M('l1-plagal-home', 'story', ['gospel', 'classical', 'folk'], ['warm', 'nostalgic'], ['ending', 'return'], 'familiar', 'I → vi/iii → iv (borrowed minor subdominant) → I: plagal cadence with modal mixture.'),
  M('l1-modal-shift', 'contrast', ['rock', 'cinematic', 'pop'], ['nostalgic', 'hopeful'], ['contrast', 'transition'], 'bold', 'I → i (parallel minor) → bVII → bVI, left open: modal mixture / Aeolian shift.'),
  M('l1-echo', 'space', ['ambient', 'minimalism', 'cinematic'], ['lonely', 'calm'], ['question', 'answer'], 'strange', 'Bar 2 is silence; bar 3 repeats bar 1 thin, wide and without bass (an echo); bar 4 answers.'),
  M('l1-tension-ladder', 'growth', ['jazz', 'cinematic', 'rock'], ['tense', 'energetic'], ['transition', 'climax', 'question'], 'bold', 'Roots climb in fourths (I → IV → bVII → bIII or a tritone above) while the families tighten still → tension; ends suspended.'),
];

export const HSKETCH_META: Record<string, MaterialMeta> = Object.fromEntries(META_LIST.map((m) => [m.id, m]));
