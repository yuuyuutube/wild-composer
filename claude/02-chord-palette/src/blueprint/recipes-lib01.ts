/**
 * LIBRARY EXPANSION VOL. 01 — progression recipes P41–P110 (authored in this
 * file; design notes in claude/docs/library-01/recipes.md).
 *
 * Every recipe here is a different harmonic idea: a different time skeleton,
 * root motion, bass line or colour — never a transposition, tempo or timbre
 * variant of another (the library test normalises shapes). Simple ones sit next
 * to dense ones on purpose: complexity is not quality.
 *
 * Notation is the same as recipes.ts: chords separated by spaces, `X*2` lasts
 * two bars, `(X Y)` shares one bar. Names are plain images; theory lives only in
 * `focus` and the metadata `note` (advanced view).
 *
 * This module must not import values from './recipes' (that module imports this
 * one); types only.
 */
import type { Def, Style as RecipeStyle } from './recipes';
import { LIB_VOLUME, type Character, type MaterialMeta, type Mood as MetaMood, type Style as MetaStyle, type Use } from '@core/library/meta';

type Harmony = NonNullable<MaterialMeta['harmony']>;
type Family = 'loop' | 'cadence' | 'open' | 'bassline' | 'section' | 'short' | 'long';

/** One library row: the recipe itself plus what the metadata needs. */
interface Row extends Def {
  fam: Family;
  /** Metadata styles (the recipe's own style first; may add a neighbour). */
  ms: MetaStyle[];
  /** Metadata moods beyond the ones implied by the recipe's moods. */
  mx?: MetaMood[];
  uses: Use[];
  ch: Character;
  h: Harmony;
}

const ROWS: Row[] = [
  // ── classic pop ─────────────────────────────────────────────────────────
  { id: 'P41', name: '晴天口袋', style: 'pop', moods: ['summer', 'room'], center: 'C', centerPc: 0, notation: 'C F/C', tempo: 104, perf: 'ripple', tension: 1,
    focus: 'I–IV/I 主音持續低音的搖擺；兩小節，最簡單的「家—離家一點點」', fam: 'short', ms: ['pop', 'folk'], mx: ['warm'], uses: ['loop', 'background', 'opening'], ch: 'familiar', h: 'diatonic' },
  { id: 'P42', name: '長長的坡道', style: 'pop', moods: ['morning', 'summer'], center: 'C', centerPc: 0, notation: 'C Dm7 Em7 Fmaj7 G Am7 G/B C', tempo: 90, ending: 'cadence', perf: 'ripple', tension: 1,
    focus: '自然音階上行低音 C D E F G A B C，一路往上爬，最後回到高八度的家（與 P05 的下行低音相反）', fam: 'long', ms: ['pop'], mx: ['hopeful'], uses: ['climax', 'ending', 'transition'], ch: 'familiar', h: 'diatonic' },
  { id: 'P43', name: '落葉的台階', style: 'pop', moods: ['tears', 'room'], center: 'C', centerPc: 0, notation: 'F C/E Dm7 Cadd9', tempo: 82, perf: 'rain', tension: 1,
    focus: 'IV–I6–ii7–I(add9)：從 IV 開始的級進下行低音 F E D C，主和弦放在最後才出現', fam: 'bassline', ms: ['pop'], mx: ['tender'], uses: ['loop', 'main'], ch: 'familiar', h: 'diatonic' },
  { id: 'P44', name: '門前的倒數', style: 'pop', moods: ['move', 'morning'], center: 'C', centerPc: 0, notation: 'Dm7 Em7 Fmaj7 (Gsus4 G)', tempo: 100, ending: 'open', perf: 'ripple', tension: 2,
    focus: '預備段（pre-chorus）：ii–iii–IV 上行，末小節 Vsus4→V 停在屬和弦，把下一段推出去', fam: 'section', ms: ['pop', 'jpop'], mx: ['hopeful'], uses: ['transition', 'question'], ch: 'familiar', h: 'diatonic' },
  { id: 'P45', name: '一起唱的那段', style: 'pop', moods: ['summer', 'tears'], center: 'C', centerPc: 0, notation: 'F G E7/G# Am F G Csus4 C', tempo: 96, ending: 'cadence', perf: 'ripple', tension: 2,
    focus: '副歌（chorus）：IV–V–V/vi(第一轉位)–vi，低音 G→G#→A 半音上推；後半 IV–V–Isus4–I 落地', fam: 'section', ms: ['pop', 'jpop'], mx: ['hopeful'], uses: ['climax', 'main', 'answer'], ch: 'familiar', h: 'chromatic' },
  { id: 'P46', name: '安靜的尾聲', style: 'pop', moods: ['room', 'tears'], center: 'C', centerPc: 0, notation: 'Fmaj7 Fm6 Cadd9*2', tempo: 72, ending: 'cadence', perf: 'breath', tension: 1,
    focus: '尾奏（outro）：IVmaj7–iv6–I 的小四級變格終止，A→Ab→G 內聲部下滑，最後兩小節留給餘韻', fam: 'section', ms: ['pop', 'cinematic'], mx: ['tender'], uses: ['ending'], ch: 'refined', h: 'chromatic' },
  { id: 'P47', name: '幕還沒拉開', style: 'pop', moods: ['morning', 'dream'], center: 'C (G pedal)', centerPc: 0, notation: 'F/G C/G F/G G7sus4', tempo: 88, ending: 'open', perf: 'breath', tension: 2,
    focus: '前奏（intro）：整段踩在屬音 G 持續低音上，上方 IV 與 I 交替，最後 V7sus4 懸著，等主歌進來', fam: 'section', ms: ['pop', 'cinematic'], uses: ['opening', 'question'], ch: 'refined', h: 'diatonic' },
  { id: 'P48', name: '平凡的星期二', style: 'pop', moods: ['room', 'lonely'], center: 'C', centerPc: 0, notation: 'Dm7 C/E Fmaj7 G', tempo: 92, perf: 'swing', tension: 1,
    focus: '主歌（verse）：ii7–I6–IVmaj7–V，低音 D E F G 緩慢上行，不落在主和弦根音上，留空間給旋律', fam: 'section', ms: ['pop'], mx: ['calm'], uses: ['main', 'background', 'loop'], ch: 'familiar', h: 'diatonic' },
  { id: 'P49', name: '借來的鑰匙', style: 'pop', moods: ['dream', 'tears'], center: 'C (bridge)', centerPc: 0, notation: 'Abmaj7 Bb/Ab Gm7 C7 Fm9 Bb13 Gsus4 G', tempo: 90, ending: 'open', perf: 'rain', tension: 2,
    focus: '過門段（bridge）：借用 bVI–bVII/bVI，經 v7–I7 指向小四級 iv9–bVII13（後門），最後回到 V 等待回歸', fam: 'section', ms: ['pop', 'artpop'], mx: ['nostalgic'], uses: ['contrast', 'transition', 'question'], ch: 'refined', h: 'chromatic' },

  // ── J-pop (abstract vocabulary) ────────────────────────────────────────
  { id: 'P50', name: '放學的月台', style: 'jpop', moods: ['lonely', 'summer'], center: 'C', centerPc: 0, notation: 'Fmaj7 G/F Em7 Am7', tempo: 94, perf: 'ripple', tension: 1,
    focus: '王道型 IV–V–iii–vi 的變體：V 放在 IV 的低音上（G/F），低音 F F E A，更懸、更透明', fam: 'loop', ms: ['jpop'], mx: ['nostalgic'], uses: ['loop', 'main'], ch: 'familiar', h: 'diatonic' },
  { id: 'P51', name: '快門', style: 'jpop', moods: ['move', 'summer'], center: 'C', centerPc: 0, notation: '(Fadd9 G) (Am7 Am7/G)', tempo: 132, perf: 'cut', tension: 1,
    focus: 'IV(add9)–V–vi7–vi7/5：兩小節內低音 F G A G 爬上去再退一步，接回 F；半小節換和弦的快速推進', fam: 'short', ms: ['jpop'], mx: ['energetic'], uses: ['loop', 'groove'], ch: 'familiar', h: 'diatonic' },
  { id: 'P52', name: '老相簿的最後一頁', style: 'jpop', moods: ['tears', 'tale'], center: 'C', centerPc: 0, notation: 'C E7/B Am7 (Gm7 C7) Fmaj7 Fm6 (Em7 A7) (Dm7 G7)', tempo: 76, perf: 'held', tension: 2,
    focus: '抒情長句：I–V/vi(低音 B)–vi–(v7–I7 指向 IV)–IV–iv–(iii–VI7)–(ii–V)。低音 C B A G-C F F E-A D-G，次屬和弦與小四級交織', fam: 'long', ms: ['jpop', 'pop'], mx: ['nostalgic'], uses: ['main', 'loop'], ch: 'refined', h: 'chromatic' },
  { id: 'P53', name: '舊校舍的傍晚', style: 'jpop', moods: ['lonely', 'tears'], center: 'A minor', centerPc: 9, notation: 'Am Am/G F#m7b5 Fmaj7', tempo: 84, perf: 'rain', tension: 2,
    focus: '小調半音下行低音 A G F# F（line cliché in bass），F#m7b5 借自旋律小調，Fmaj7 再回 Am', fam: 'bassline', ms: ['jpop', 'pop'], mx: ['nostalgic'], uses: ['main', 'loop'], ch: 'familiar', h: 'chromatic' },
  { id: 'P54', name: '最後一次大聲唱', style: 'jpop', moods: ['tears', 'move'], center: 'C → Db', centerPc: 0, notation: 'Fmaj7 G Em7 Am Gbmaj7 Ab Fm7 Bbm', tempo: 100, ending: 'open', perf: 'cut', tension: 2,
    focus: '最後一段的整體升半音：同一個 IV–V–iii–vi 骨架，後四小節整體上移半音（無過渡和弦的直接轉調），停在新調 vi', fam: 'section', ms: ['jpop'], mx: ['energetic'], uses: ['climax', 'transition'], ch: 'bold', h: 'chromatic' },

  // ── jazz ───────────────────────────────────────────────────────────────
  { id: 'P55', name: '從後院回家', style: 'jazz', moods: ['room', 'city'], center: 'C', centerPc: 0, notation: 'Fm7 Bb7 Cmaj7*2', tempo: 84, ending: 'cadence', perf: 'swing', tension: 2,
    focus: '後門終止 iv7–bVII7–Imaj7：不經過 V，從小四級滑回家（對照 P19 的 ii–V–I）', fam: 'cadence', ms: ['jazz'], mx: ['warm'], uses: ['ending', 'answer'], ch: 'refined', h: 'chromatic' },
  { id: 'P56', name: '下樓梯的口哨', style: 'jazz', moods: ['city', 'move'], center: 'C → Bb', centerPc: 10, notation: 'Em7 A7 Dm7 G7 Cm7 F7 Bbmaj7*2', tempo: 112, ending: 'cadence', perf: 'swing', tension: 2,
    focus: '連鎖 ii–V 以全音下行：(Em7 A7)→(Dm7 G7)→(Cm7 F7)→Bbmaj7，每組都像要回家又被帶往下一層', fam: 'long', ms: ['jazz'], mx: ['playful'], uses: ['transition', 'ending'], ch: 'refined', h: 'chromatic' },
  { id: 'P57', name: '三面鏡', style: 'jazz', moods: ['dream', 'danger'], center: 'C (major-third axis)', centerPc: 0, notation: '(Cmaj7 Eb7) (Abmaj7 B7) (Emaj7 G7) Cmaj7', tempo: 96, ending: 'cadence', perf: 'swing', tension: 3,
    focus: '大三度三等分 C→Ab→E→C，每個中心前用自己的屬七導入（Eb7→Ab、B7→E、G7→C）；對稱的調性迴旋', fam: 'cadence', ms: ['jazz', 'experimental'], mx: ['strange'], uses: ['contrast', 'experiment'], ch: 'strange', h: 'chromatic' },
  { id: 'P58', name: '一根細線', style: 'jazz', moods: ['danger', 'city'], center: 'D minor', centerPc: 2, notation: 'Dm Dm(maj7) Dm7 Dm6', tempo: 80, perf: 'held', tension: 2,
    focus: '小調和弦內聲部半音下行 D C# C B（line cliché）：根音不動，只有一條內聲部移動', fam: 'loop', ms: ['jazz', 'cinematic'], mx: ['mysterious'], uses: ['loop', 'background', 'opening'], ch: 'refined', h: 'chromatic' },
  { id: 'P59', name: '同一片海兩種藍', style: 'jazz', moods: ['city', 'dream'], center: 'D Dorian → Eb Dorian', centerPc: 2, notation: 'Dm11*4 Ebm11*2 Dm11*2', tempo: 112, perf: 'swing', tension: 2, register: 64,
    focus: '調式爵士：同一個 m11 色彩停四小節，再整體上移半音兩小節後回來；和聲節奏極慢，靠音域與空間變化', fam: 'long', ms: ['jazz'], mx: ['calm'], uses: ['loop', 'background', 'contrast'], ch: 'refined', h: 'chromatic' },
  { id: 'P60', name: '謝幕', style: 'jazz', moods: ['city', 'room'], center: 'C', centerPc: 0, notation: '(Dm7 G7) (Ebmaj7 Abmaj7) Dbmaj7(#11) C69', tempo: 92, ending: 'cadence', perf: 'swing', tension: 2,
    focus: '結尾段（tag）：ii–V 之後不直接回家，繞 bIIImaj7–bVImaj7–bIImaj7(#11)，半音落在 I6/9', fam: 'section', ms: ['jazz', 'citypop'], mx: ['elegant'], uses: ['ending'], ch: 'refined', h: 'chromatic' },
  { id: 'P61', name: '地下室的深夜', style: 'blues', moods: ['city', 'danger'], center: 'C minor', centerPc: 0, notation: 'Cm9 Fm9 Cm9 Cm9 Fm9 Fm9 Cm9 Cm9 Ab7 G7(#9) Cm9 (Dm7b5 G7)', tempo: 72, perf: 'swing', tension: 2,
    focus: '12 小節小調藍調：i–iv–i，第 9–10 小節 bVI7→V7(#9) 半音下行，最後一小節 iiø–V7 轉回（對照 P24 的大調 jazz-blues）', fam: 'long', ms: ['jazz'], mx: ['dark'], uses: ['loop', 'main'], ch: 'refined', h: 'chromatic' },

  // ── neo soul / R&B / gospel ────────────────────────────────────────────
  { id: 'P62', name: '霧裡的耳語', style: 'neosoul', moods: ['dream', 'city'], center: 'C minor', centerPc: 0, notation: 'Dbmaj7(#11) Cm9', tempo: 74, perf: 'breath', tension: 2,
    focus: 'bIImaj7(#11)→i9：從上方半音滑入小調主和弦，兩個和弦共享 C、F、G 等多個音，只有色彩在動', fam: 'short', ms: ['neosoul'], mx: ['mysterious'], uses: ['loop', 'background', 'color'], ch: 'refined', h: 'chromatic' },
  { id: 'P63', name: '黃昏咖啡', style: 'neosoul', moods: ['city', 'tears'], center: 'C', centerPc: 0, notation: 'Fmaj9 Fm9 Em9 A7(b13) Dm9 G13 Cmaj9 C7(#9)', tempo: 78, perf: 'swing', tension: 2,
    focus: 'IVmaj9–iv9–iii9–VI7(b13)–ii9–V13–Imaj9–I7(#9)：小四級接連鎖次屬，C7(#9) 把循環接回 F', fam: 'long', ms: ['neosoul', 'rnb'], mx: ['warm'], uses: ['main', 'loop'], ch: 'refined', h: 'chromatic' },
  { id: 'P64', name: '雨後的柏油路', style: 'neosoul', moods: ['city', 'danger'], center: 'C minor', centerPc: 0, notation: 'Abmaj7 G7(#9) Cm9 Cm9/Bb', tempo: 76, perf: 'swing', tension: 2,
    focus: 'bVImaj7–V7(#9)–i9–i9/b7：小調裡的半音下行 Ab→G，#9 同時帶出大小三度的摩擦；低音 Ab G C Bb', fam: 'loop', ms: ['neosoul'], mx: ['dark'], uses: ['loop', 'groove'], ch: 'refined', h: 'chromatic' },
  { id: 'P65', name: '把話說得很慢', style: 'rnb', moods: ['city', 'room'], center: 'C', centerPc: 0, notation: '(Cmaj9 Bm7b5) (E7 Am9) (Gm9 C13) (Fmaj9 Fm9)', tempo: 70, perf: 'swing', tension: 2,
    focus: '兩組 2–5：先 iiø–V 到 vi，再 v–I 到 IV，最後 IV–iv 回家；每半小節換和弦，慢速下才不擁擠', fam: 'loop', ms: ['rnb', 'gospel'], mx: ['tender'], uses: ['main', 'loop'], ch: 'refined', h: 'chromatic' },
  { id: 'P66', name: '床邊小燈', style: 'rnb', moods: ['room', 'city'], center: 'Eb', centerPc: 3, notation: 'Abmaj9 Gm7 Fm9 Bb13', tempo: 68, perf: 'breath', tension: 1,
    focus: 'IVmaj9–iii7–ii9–V13：級進下行的四個七和弦，最後的 V13 不急著解決，循環回 IV', fam: 'loop', ms: ['rnb'], mx: ['warm', 'tender'], uses: ['loop', 'background'], ch: 'familiar', h: 'diatonic' },
  { id: 'P67', name: '階梯上的合唱', style: 'gospel', moods: ['morning', 'tears'], center: 'C', centerPc: 0, notation: 'C/E F F#dim7 C/G A7 (Dm9 Dm7/G) G7(b9) C', tempo: 70, ending: 'cadence', perf: 'held', tension: 2,
    focus: '福音式半音上行低音 E F F# G A：I6–IV–#iv°7（經過減七）–I64–VI7–(ii9 ii/V)–V7(b9)–I', fam: 'long', ms: ['gospel'], mx: ['hopeful', 'warm'], uses: ['climax', 'ending'], ch: 'familiar', h: 'chromatic' },
  { id: 'P68', name: '長嘆之後', style: 'gospel', moods: ['room', 'tears'], center: 'F', centerPc: 5, notation: 'Bb/C Fmaj9', tempo: 66, ending: 'cadence', perf: 'breath', tension: 1,
    focus: 'IV/V（= V11，屬音上的下屬三和弦）→Imaj9：福音與 R&B 常用的柔軟終止，沒有導音的拉扯', fam: 'short', ms: ['gospel', 'rnb'], mx: ['warm'], uses: ['ending', 'answer'], ch: 'refined', h: 'diatonic' },
  { id: 'P69', name: '一階一階往上', style: 'gospel', moods: ['move', 'morning'], center: 'C', centerPc: 0, notation: '(Cmaj7 C#dim7) (Dm7 D#dim7) (Em7 A7) (Dm7 G7)', tempo: 96, perf: 'swing', tension: 2,
    focus: '經過減七和弦把低音半音推上去 C C# D D# E，再 VI7–ii–V 回到起點', fam: 'bassline', ms: ['gospel', 'jazz'], mx: ['playful'], uses: ['loop', 'transition'], ch: 'familiar', h: 'chromatic' },

  // ── city pop / bossa / latin / funk ────────────────────────────────────
  { id: 'P70', name: '海邊的高樓', style: 'citypop', moods: ['city', 'summer'], center: 'C', centerPc: 0, notation: 'Fmaj7 Em7', tempo: 100, perf: 'cut', tension: 1,
    focus: 'IVmaj7–iii7 兩和弦搖擺：不回主和弦的開放循環，靠 7 和弦色彩撐住都會感', fam: 'short', ms: ['citypop'], mx: ['elegant'], uses: ['loop', 'groove', 'background'], ch: 'familiar', h: 'diatonic' },
  { id: 'P71', name: '高架道路', style: 'citypop', moods: ['city', 'move'], center: 'C', centerPc: 0, notation: 'Fmaj7 Fm7 Em7 A7 Dm7 F/G Cmaj7 Bb/C', tempo: 104, perf: 'cut', tension: 2,
    focus: 'IV–iv–iii–VI7–ii–IV/V（斜線屬和弦）–I–bVII/I（= I11，指回 IV）：城市流行常見的斜線和弦與小四級', fam: 'long', ms: ['citypop'], mx: ['elegant'], uses: ['main', 'loop'], ch: 'refined', h: 'chromatic' },
  { id: 'P72', name: '白色窗簾', style: 'bossa', moods: ['summer', 'room'], center: 'C', centerPc: 0, notation: 'C69 D7(#11)', tempo: 116, perf: 'cut', tension: 1,
    focus: 'I6/9–II7(#11)：巴西風格常見的「升高四度的重屬」，只有 E→F#、G→A 兩處移動，明亮而鬆', fam: 'short', ms: ['bossa'], mx: ['warm'], uses: ['loop', 'groove', 'background'], ch: 'refined', h: 'chromatic' },
  { id: 'P73', name: '沿著石階走下來', style: 'bossa', moods: ['summer', 'city'], center: 'C', centerPc: 0, notation: 'Em7 Eb7(#11) Dm9 Db7(#11) C69*2', tempo: 112, ending: 'cadence', perf: 'cut', tension: 2,
    focus: 'iii–bIII7–ii–bII7–I：三全音替代的屬和弦讓根音半音下行 E Eb D Db C，落在 6/9', fam: 'cadence', ms: ['bossa', 'jazz'], mx: ['elegant'], uses: ['ending', 'transition'], ch: 'refined', h: 'chromatic' },
  { id: 'P74', name: '繞一圈回到門口', style: 'bossa', moods: ['tale', 'tears'], center: 'D minor', centerPc: 2, notation: 'Gm7 C7 Fmaj7 Bbmaj7 Em7b5 A7(b9) Dm69*2', tempo: 104, ending: 'cadence', perf: 'cut', tension: 2,
    focus: '小調全五度循環 iv–VII–III–VI–iiø–V–i：先在關係大調走 ii–V–I–IV，再以小調 ii–V 回到 i6/9', fam: 'long', ms: ['bossa', 'jazz'], mx: ['nostalgic'], uses: ['main', 'ending'], ch: 'familiar', h: 'diatonic' },
  { id: 'P75', name: '市集的鈴鐺', style: 'latin', moods: ['move', 'play'], center: 'C', centerPc: 0, notation: '(C F) (G F)', tempo: 124, perf: 'cut', tension: 1,
    focus: 'I–IV–V–IV 兩小節的 montuno 式循環：每半小節換和弦，重點在切分與反覆，不在和聲新奇', fam: 'short', ms: ['latin'], mx: ['bright'], uses: ['groove', 'loop'], ch: 'familiar', h: 'diatonic' },
  { id: 'P76', name: '午夜探戈', style: 'latin', moods: ['danger', 'city'], center: 'D minor', centerPc: 2, notation: 'Dm Gm6/D A7(b9)/C# Dm', tempo: 116, perf: 'cut', tension: 3,
    focus: 'i–iv6/i–V7(b9)/3–i：主音持續後低音以導音 C# 回 D；Gm6 的 E 與 A7(b9) 的 Bb 製造小調戲劇感', fam: 'loop', ms: ['latin'], mx: ['tense', 'elegant'], uses: ['loop', 'main'], ch: 'bold', h: 'chromatic' },
  { id: 'P77', name: '地板在發熱', style: 'funk', moods: ['move'], center: 'E dominant', centerPc: 4, notation: 'E7(#9) (G5 A5)', tempo: 108, perf: 'cut', tension: 2, register: 58,
    focus: 'I7(#9) 停一整小節，接 bIII5–IV5 的空心五度回推；#9 同時有大小三度，五度和弦沒有三度', fam: 'short', ms: ['funk', 'rock'], mx: ['energetic'], uses: ['groove', 'loop'], ch: 'bold', h: 'chromatic' },

  // ── rock ───────────────────────────────────────────────────────────────
  { id: 'P78', name: '曠野公路', style: 'rock', moods: ['move', 'summer'], center: 'E Mixolydian', centerPc: 4, notation: 'E D A E', tempo: 120, perf: 'cut', tension: 1, register: 60,
    focus: 'I–bVII–IV–I 混合利地安：bVII 取代 V，沒有導音，開闊而不急著收', fam: 'loop', ms: ['rock', 'folk'], mx: ['energetic', 'bright'], uses: ['loop', 'main'], ch: 'familiar', h: 'diatonic' },
  { id: 'P79', name: '鐵橋', style: 'rock', moods: ['move', 'danger'], center: 'A Aeolian', centerPc: 9, notation: 'A5 C5 D5 (F5 G5)', tempo: 128, perf: 'cut', tension: 2, register: 56,
    focus: '五度和弦（無三度）的小調 riff：i–bIII–IV–(bVI bVII)，大小由旋律決定', fam: 'loop', ms: ['rock'], mx: ['energetic', 'dark'], uses: ['groove', 'loop'], ch: 'bold', h: 'diatonic' },
  { id: 'P80', name: '雷雨將至', style: 'rock', moods: ['danger', 'tears'], center: 'D Aeolian', centerPc: 2, notation: 'Dm C Bb C', tempo: 110, perf: 'ripple', tension: 2,
    focus: 'i–bVII–bVI–bVII 自然小調的往返：bVII 兩次出現，像在原地蓄力', fam: 'loop', ms: ['rock', 'cinematic'], mx: ['dark'], uses: ['loop', 'climax'], ch: 'familiar', h: 'diatonic' },

  // ── cinematic ─────────────────────────────────────────────────────────
  { id: 'P81', name: '穿過雲層', style: 'cinematic', moods: ['dream', 'morning'], center: 'C (chromatic mediants)', centerPc: 0, notation: 'C E Ab C', tempo: 72, ending: 'cadence', perf: 'breath', tension: 2,
    focus: '大三度關係的大三和弦 I–III–bVI–I：每步保留一個共同音，其餘半音移動；不靠功能也能回家', fam: 'cadence', ms: ['cinematic'], mx: ['hopeful'], uses: ['opening', 'climax'], ch: 'bold', h: 'chromatic' },
  { id: 'P82', name: '古老的告別', style: 'cinematic', moods: ['tale', 'tears'], center: 'D', centerPc: 2, notation: 'D D/C G/B Gm/Bb D/A A7sus4 A7 D', tempo: 68, ending: 'cadence', perf: 'rain', tension: 2,
    focus: '大調裡的半音下行低音 D C B Bb A：I–I/b7–IV6–iv6（小四級）–I64–V7sus4–V7–I，完整的開始與結束', fam: 'long', ms: ['cinematic', 'classical'], mx: ['nostalgic'], uses: ['main', 'ending'], ch: 'refined', h: 'chromatic' },
  { id: 'P83', name: '浮起來的地板', style: 'cinematic', moods: ['dream', 'morning'], center: 'C Lydian', centerPc: 0, notation: 'C D/C', tempo: 70, perf: 'breath', tension: 1, register: 65,
    focus: 'I–II/I 利地安搖擺：C 持續低音上 D 大三和弦帶出 #4（F#），明亮而懸浮', fam: 'short', ms: ['cinematic', 'ambient'], mx: ['hopeful'], uses: ['opening', 'background', 'loop'], ch: 'refined', h: 'chromatic' },
  { id: 'P84', name: '從黑夜到天亮', style: 'cinematic', moods: ['tale', 'morning'], center: 'C minor → C', centerPc: 0, notation: 'Cm Ab Bb Cm Ab Bb C*2', tempo: 76, ending: 'cadence', perf: 'ripple', tension: 2,
    focus: '敘事型：i–bVI–bVII 走兩次，第一次回到小調 i，第二次落在大調 I（皮卡第式轉亮）', fam: 'long', ms: ['cinematic', 'game'], mx: ['hopeful'], uses: ['climax', 'ending'], ch: 'familiar', h: 'chromatic' },
  { id: 'P85', name: '霧中的燈塔', style: 'cinematic', moods: ['danger', 'lonely'], center: 'D minor', centerPc: 2, notation: 'Dm Bbmaj7 Gm7 A7sus4', tempo: 70, ending: 'open', perf: 'rain', tension: 2,
    focus: 'i–bVImaj7–iv7–V7sus4：最後停在掛留屬和弦，導音不出現，懸念留給下一段', fam: 'open', ms: ['cinematic'], mx: ['mysterious'], uses: ['question', 'transition'], ch: 'refined', h: 'diatonic' },

  // ── classical / impressionism / chamber ─────────────────────────────────
  { id: 'P86', name: '行禮', style: 'classical', moods: ['room', 'tale'], center: 'C', centerPc: 0, notation: '(C F) (C/G G7) C*2', tempo: 80, ending: 'cadence', perf: 'held', tension: 1,
    focus: '古典終止式 I–IV–I64–V7–I：終止四六和弦讓低音 G 停兩拍再解決', fam: 'cadence', ms: ['classical'], uses: ['ending', 'answer'], ch: 'familiar', h: 'diatonic' },
  { id: 'P87', name: '午後的練習曲', style: 'classical', moods: ['room', 'tale'], center: 'C', centerPc: 0, notation: 'C F Bdim Em Am Dm G C', tempo: 96, ending: 'cadence', perf: 'ripple', tension: 1,
    focus: '自然音階五度下行模進 I–IV–vii°–iii–vi–ii–V–I：七個音級各走一次，巴洛克式的規律感', fam: 'long', ms: ['classical'], mx: ['calm'], uses: ['main', 'ending'], ch: 'familiar', h: 'diatonic' },
  { id: 'P88', name: '褪色的信封', style: 'classical', moods: ['tears', 'tale'], center: 'A minor', centerPc: 9, notation: '(Am Dm/F) (Bb/D E7) Am*2', tempo: 76, ending: 'cadence', perf: 'held', tension: 2,
    focus: 'i–iv6–N6（拿坡里六和弦 Bb/D）–V7–i：bII 的 Bb 半音下到 V 的 G#/A，小調裡最戲劇的一步', fam: 'cadence', ms: ['classical'], mx: ['melancholy'], uses: ['ending'], ch: 'refined', h: 'chromatic' },
  { id: 'P89', name: '水面的倒影', style: 'impressionism', moods: ['dream', 'room'], center: 'C (planing)', centerPc: 0, notation: 'Cmaj9 Bbmaj9 Abmaj9 Bbmaj9', tempo: 72, perf: 'rain', tension: 2, register: 65,
    focus: '平行和弦（planing）：同一個 maj9 形狀全音下移再回來，不屬於單一調性，聽色彩而不是方向', fam: 'loop', ms: ['impressionism'], mx: ['dreamy'], uses: ['background', 'color', 'loop'], ch: 'strange', h: 'chromatic' },
  { id: 'P90', name: '沒有地面的夢', style: 'impressionism', moods: ['dream', 'danger'], center: 'whole-tone', centerPc: 0, notation: 'C7(#5) D7(#5)', tempo: 68, perf: 'breath', tension: 3, register: 65,
    focus: '全音音階：兩個增屬七和弦合起來正好是完整的六音全音音階，沒有半音也沒有主音', fam: 'short', ms: ['impressionism', 'experimental'], mx: ['strange'], uses: ['color', 'transition', 'experiment'], ch: 'strange', h: 'free' },
  { id: 'P91', name: '輕輕放下', style: 'chamber', moods: ['room', 'tale'], center: 'C', centerPc: 0, notation: '(Csus4 C) (Fsus2 F) (Gsus4 G) C', tempo: 72, ending: 'cadence', perf: 'held', tension: 1,
    focus: '掛留音與解決的鏈：每個和弦先懸（4→3、2→3）再落下，I–IV–V–I 的骨架被「拖延」出表情', fam: 'cadence', ms: ['chamber', 'classical'], mx: ['tender'], uses: ['ending', 'answer'], ch: 'familiar', h: 'diatonic' },
  { id: 'P92', name: '一問一答', style: 'chamber', moods: ['room', 'play'], center: 'C', centerPc: 0, notation: 'C (F G) C G C (F G7) C*2', tempo: 100, ending: 'cadence', perf: 'ripple', tension: 1,
    focus: '古典樂段：前四小節停在 V（半終止＝提問），後四小節同樣起頭、改以 V7–I 完全終止（回答）', fam: 'long', ms: ['chamber', 'classical'], mx: ['playful'], uses: ['question', 'answer', 'main'], ch: 'familiar', h: 'diatonic' },

  // ── minimalism / ambient / electronic ──────────────────────────────────
  { id: 'P93', name: '鐘擺', style: 'minimalism', moods: ['room', 'dream'], center: 'D minor', centerPc: 2, notation: 'Dm*4 Bb/D*4', tempo: 84, perf: 'ripple', tension: 1,
    focus: '極慢和聲節奏：四小節換一次，兩個和弦只差一個音（A→Bb），低音一直是 D；變化靠演奏的反覆', fam: 'long', ms: ['minimalism'], mx: ['calm'], uses: ['background', 'loop'], ch: 'refined', h: 'diatonic' },
  { id: 'P94', name: '一次只動一顆', style: 'minimalism', moods: ['dream', 'danger'], center: 'hexatonic cycle', centerPc: 0, notation: 'C Cm Ab Abm E Em', tempo: 80, perf: 'held', tension: 2,
    focus: '六聲循環（新黎曼 P/L 交替）：每次換和弦只有一個音移動半音，六步回到起點，沒有主屬功能', fam: 'loop', ms: ['minimalism', 'cinematic'], mx: ['strange'], uses: ['background', 'experiment', 'loop'], ch: 'strange', h: 'free' },
  { id: 'P95', name: '光在牆上移動', style: 'ambient', moods: ['room', 'dream'], center: 'E (pedal)', centerPc: 4, notation: 'Esus2*2 C#m7/E*2 Amaj9/E*2 Bsus4/E*2', tempo: 64, perf: 'breath', tension: 1, register: 66,
    focus: 'E 持續低音八小節，上方 sus2、vi7、IVmaj9、Vsus4 緩慢輪替；沒有三度落定的主和弦', fam: 'long', ms: ['ambient'], mx: ['calm'], uses: ['background', 'loop'], ch: 'refined', h: 'diatonic' },
  { id: 'P96', name: '水底', style: 'ambient', moods: ['room', 'dream'], center: 'D', centerPc: 2, notation: 'Dmaj9 Bm11', tempo: 62, perf: 'breath', tension: 1, register: 66,
    focus: 'Imaj9–vi11：兩個和弦共享 D、A、C#、E，換和弦時幾乎只有低音在走', fam: 'short', ms: ['ambient'], mx: ['calm', 'tender'], uses: ['background', 'loop'], ch: 'familiar', h: 'diatonic' },
  { id: 'P97', name: '沒有說完的夢', style: 'ambient', moods: ['dream', 'lonely'], center: 'C / F Lydian', centerPc: 0, notation: 'Fmaj7(#11) Am7/E Dm9/C Gsus2/B', tempo: 66, ending: 'open', perf: 'rain', tension: 1, register: 65,
    focus: '低音 F E C B 斷續下行，上方 IVmaj7(#11)–vi7–ii9–Vsus2，最後停在不含三度的屬和弦', fam: 'open', ms: ['ambient', 'cinematic'], mx: ['dreamy'], uses: ['question', 'ending', 'background'], ch: 'refined', h: 'diatonic' },
  { id: 'P98', name: '凌晨四點的舞池', style: 'electronic', moods: ['city', 'lonely'], center: 'F minor', centerPc: 5, notation: 'Fm Cm Db Bbm', tempo: 124, perf: 'cut', tension: 1,
    focus: 'i–v–bVI–iv 全用小調自然音（v 為小三和弦），沒有導音，循環時不會被拉回去', fam: 'loop', ms: ['electronic'], mx: ['melancholy'], uses: ['loop', 'groove'], ch: 'familiar', h: 'diatonic' },
  { id: 'P99', name: '心跳燈', style: 'electronic', moods: ['move', 'city'], center: 'F minor', centerPc: 5, notation: 'Fm (Db Eb)', tempo: 128, perf: 'cut', tension: 1,
    focus: 'i 停一小節，接 bVI–bVII 半小節推回 i：兩小節的上升循環', fam: 'short', ms: ['electronic'], mx: ['energetic'], uses: ['loop', 'groove'], ch: 'familiar', h: 'diatonic' },

  // ── game music ─────────────────────────────────────────────────────────
  { id: 'P100', name: '關卡通過', style: 'game', moods: ['play', 'morning'], center: 'C', centerPc: 0, notation: '(Ab Bb) C', tempo: 132, ending: 'cadence', perf: 'held', tension: 1,
    focus: 'bVI–bVII–I 號角式終止：兩個借用大三和弦往上推，落在明亮的主和弦', fam: 'short', ms: ['game'], mx: ['bright', 'energetic'], uses: ['ending'], ch: 'familiar', h: 'chromatic' },
  { id: 'P101', name: '轉圈的木馬', style: 'game', moods: ['play', 'summer'], center: 'C', centerPc: 0, notation: 'C A7 D7 G7', tempo: 128, perf: 'swing', tension: 1,
    focus: 'I–VI7–II7–V7：全部用屬七的老派轉回句（ragtime 式），每個和弦都指向下一個', fam: 'loop', ms: ['game', 'jazz'], mx: ['bright'], uses: ['loop', 'groove'], ch: 'familiar', h: 'chromatic' },
  { id: 'P102', name: '地下迷宮的火把', style: 'game', moods: ['danger', 'dream'], center: 'D minor', centerPc: 2, notation: 'Dm Eb Dm C#dim7', tempo: 100, perf: 'sparse', tension: 3,
    focus: 'i–bII–i–vii°7：弗里吉亞的 bII 與導音減七從上下兩邊包圍主和弦', fam: 'loop', ms: ['game'], mx: ['mysterious', 'tense'], uses: ['loop', 'background'], ch: 'bold', h: 'chromatic' },
  { id: 'P103', name: '大魔王的走廊', style: 'game', moods: ['danger'], center: 'C minor (tritone)', centerPc: 0, notation: 'Cm F#m', tempo: 90, perf: 'held', tension: 3,
    focus: '兩個小三和弦相距三全音：沒有共同音，整體聽起來像來回翻轉的不安', fam: 'short', ms: ['game', 'cinematic'], mx: ['dark', 'tense'], uses: ['loop', 'contrast'], ch: 'bold', h: 'free' },

  // ── folk ──────────────────────────────────────────────────────────────
  { id: 'P104', name: '高地的風', style: 'folk', moods: ['tale', 'lonely'], center: 'E Dorian / Aeolian', centerPc: 4, notation: 'Em D', tempo: 108, perf: 'ripple', tension: 1,
    focus: '雙主音（double tonic）：i 與 bVII 輪流，像民謠中的兩個「家」互相呼應', fam: 'short', ms: ['folk'], mx: ['nostalgic'], uses: ['loop', 'groove'], ch: 'familiar', h: 'diatonic' },
  { id: 'P105', name: '門廊的搖椅', style: 'folk', moods: ['tale', 'room'], center: 'C', centerPc: 0, notation: 'C C7/E F Fm6 C/G G7 C*2', tempo: 84, ending: 'cadence', perf: 'ripple', tension: 1,
    focus: 'I–I7/3–IV–iv6–I64–V7–I：低音 C E F F G G C，小四級在中間一閃而過，整段有清楚的起點和終點', fam: 'long', ms: ['folk', 'pop'], mx: ['warm'], uses: ['ending', 'main'], ch: 'familiar', h: 'chromatic' },

  // ── experimental / art pop ──────────────────────────────────────────────
  { id: 'P106', name: '多走了一步', style: 'experimental', moods: ['dream', 'lonely'], center: 'A minor', centerPc: 9, notation: 'Am9 Fmaj7(#11) Dm9 Bbmaj7 E7(#9)', tempo: 84, perf: 'rain', tension: 2,
    focus: '五小節的不對稱循環：i9–VImaj7(#11)–iv9–bIImaj7–V7(#9)，比四小節多一步，接縫處總是晚一拍回家', fam: 'loop', ms: ['experimental', 'artpop'], mx: ['strange'], uses: ['loop', 'experiment'], ch: 'strange', h: 'chromatic' },
  { id: 'P107', name: '拐了三個彎', style: 'experimental', moods: ['dream', 'play'], center: 'minor-third axis', centerPc: 0, notation: '(C Eb Gb) A', tempo: 96, perf: 'held', tension: 3,
    focus: '小三度四等分 C Eb Gb A，三個和弦擠在一小節（三連音式的和聲節奏），第四個停一整小節', fam: 'short', ms: ['experimental', 'game'], mx: ['strange'], uses: ['experiment', 'transition'], ch: 'strange', h: 'free' },
  { id: 'P108', name: '舊電影的樓梯間', style: 'experimental', moods: ['danger', 'city'], center: 'C minor', centerPc: 0, notation: 'Cm(maj7) Abmaj7(#5) Fm9 Bdim7', tempo: 72, ending: 'open', perf: 'sparse', tension: 3,
    focus: 'i(maj7)–bVImaj7(#5)–iv9–vii°7：小大七與增大七共用 C、G、B，最後停在減七和弦', fam: 'open', ms: ['experimental', 'cinematic'], mx: ['mysterious', 'dark'], uses: ['question', 'color'], ch: 'strange', h: 'chromatic' },
  { id: 'P109', name: '未完成的樓梯', style: 'artpop', moods: ['dream', 'lonely'], center: 'C (pedal)', centerPc: 0, notation: 'Cadd9 Bb/C Abmaj7/C Gsus4', tempo: 80, ending: 'open', perf: 'sparse', tension: 2,
    focus: 'C 持續低音上 I–bVII–bVImaj7 逐級下滑，最後低音離開到 Vsus4，懸著不收', fam: 'open', ms: ['artpop'], mx: ['dreamy'], uses: ['question', 'opening'], ch: 'refined', h: 'chromatic' },
  { id: 'P110', name: '繞了遠路才到家', style: 'artpop', moods: ['tale', 'dream'], center: 'C', centerPc: 0, notation: 'Dm7 G7 Ebmaj7 Abmaj7 Dm7 G7 Cmaj7*2', tempo: 88, ending: 'cadence', perf: 'rain', tension: 2,
    focus: '敘事型：第一次 ii–V 假終止到 bIIImaj7 再到 bVImaj7（繞路），第二次 ii–V 才真正回到 Imaj7', fam: 'long', ms: ['artpop', 'jazz'], mx: ['hopeful'], uses: ['main', 'ending'], ch: 'refined', h: 'chromatic' },
];

export const LIB01_DEFS: Def[] = ROWS.map(({ fam: _f, ms: _s, mx: _x, uses: _u, ch: _c, h: _h, ...d }) => d);

// ── metadata ───────────────────────────────────────────────────────────────

/** Recipe moods → library moods (shared vocabulary across 01 and 02). */
const MOOD_MAP: Record<Def['moods'][number], MetaMood[]> = {
  lonely: ['lonely'], danger: ['tense', 'elegant'], summer: ['nostalgic', 'bright'], city: ['elegant'], tears: ['melancholy'],
  dream: ['dreamy'], room: ['calm'], move: ['energetic'], morning: ['hopeful', 'bright'], tale: ['nostalgic', 'tender'], play: ['playful'],
};
const toMetaStyle = (s: RecipeStyle): MetaStyle => (s === 'blues' ? 'jazz' : s);
const uniq = <T,>(a: T[]) => [...new Set(a)];
const range = (tempo: number): [number, number] => [Math.max(40, tempo - 16), Math.min(200, tempo + 16)];
const reg = (r = 62): [number, number] => [r - 12, r + 14];

function metaOf(r: Row): MaterialMeta {
  return {
    id: r.id, version: 1, kind: 'recipe', family: r.fam,
    styles: uniq([toMetaStyle(r.style), ...r.ms]),
    moods: uniq([...r.moods.flatMap((m) => MOOD_MAP[m]), ...(r.mx ?? [])]),
    uses: r.uses, character: r.ch, tempo: range(r.tempo), register: reg(r.register), role: 'chords', harmony: r.h,
    added: LIB_VOLUME, source: 'claude-original', license: 'original (this project)', note: r.focus,
  };
}

/**
 * P01–P40 (the Phase 2.1 brief's table; data unchanged in recipes.ts). Tempo and
 * register are written here again because this module cannot read DEFS at load
 * time; the library test checks they agree.
 */
type BaseRow = [id: string, fam: Family, styles: MetaStyle[], moods: MetaMood[], uses: Use[], ch: Character, h: Harmony, tempo: number, register?: number];
const BASE: BaseRow[] = [
  ['P01', 'loop', ['pop'], ['lonely', 'nostalgic', 'bright'], ['loop', 'main'], 'familiar', 'diatonic', 92],
  ['P02', 'loop', ['pop'], ['nostalgic', 'melancholy'], ['loop', 'main'], 'familiar', 'diatonic', 80],
  ['P03', 'loop', ['pop'], ['lonely', 'melancholy'], ['loop', 'main'], 'familiar', 'diatonic', 88],
  ['P04', 'cadence', ['pop'], ['calm', 'warm'], ['ending', 'answer'], 'familiar', 'diatonic', 84],
  ['P05', 'bassline', ['pop', 'classical'], ['nostalgic', 'calm'], ['main', 'loop'], 'familiar', 'diatonic', 76],
  ['P06', 'bassline', ['pop'], ['melancholy', 'tender'], ['main', 'loop'], 'familiar', 'diatonic', 78],
  ['P07', 'loop', ['pop'], ['melancholy', 'nostalgic'], ['loop', 'contrast'], 'refined', 'chromatic', 80],
  ['P08', 'loop', ['jpop'], ['melancholy', 'lonely'], ['loop', 'main'], 'familiar', 'diatonic', 96],
  ['P09', 'long', ['jpop'], ['nostalgic', 'hopeful'], ['main', 'ending'], 'familiar', 'diatonic', 92],
  ['P10', 'loop', ['jpop'], ['melancholy', 'energetic'], ['loop', 'main'], 'familiar', 'diatonic', 100],
  ['P11', 'loop', ['citypop'], ['elegant', 'tense'], ['loop', 'main'], 'refined', 'chromatic', 90],
  ['P12', 'loop', ['citypop'], ['elegant', 'lonely'], ['loop', 'main'], 'refined', 'chromatic', 90],
  ['P13', 'loop', ['jpop'], ['melancholy', 'elegant'], ['loop', 'main'], 'familiar', 'chromatic', 94],
  ['P14', 'loop', ['rnb'], ['elegant', 'calm'], ['loop', 'background'], 'refined', 'diatonic', 78],
  ['P15', 'loop', ['neosoul'], ['tense', 'elegant'], ['loop', 'main'], 'refined', 'chromatic', 76],
  ['P16', 'loop', ['neosoul'], ['melancholy', 'calm'], ['loop', 'background'], 'refined', 'chromatic', 72],
  ['P17', 'loop', ['neosoul'], ['tense', 'elegant'], ['loop', 'color'], 'bold', 'chromatic', 80],
  ['P18', 'loop', ['rnb'], ['bright', 'elegant'], ['loop', 'main'], 'familiar', 'chromatic', 84],
  ['P19', 'cadence', ['jazz'], ['calm', 'elegant'], ['ending', 'answer'], 'familiar', 'diatonic', 88],
  ['P20', 'cadence', ['jazz'], ['tense', 'melancholy'], ['ending', 'answer'], 'refined', 'chromatic', 80],
  ['P21', 'loop', ['jazz'], ['elegant', 'nostalgic'], ['loop', 'transition'], 'familiar', 'diatonic', 96],
  ['P22', 'loop', ['jazz'], ['elegant', 'tense'], ['loop', 'transition'], 'refined', 'chromatic', 100],
  ['P23', 'cadence', ['jazz'], ['tense', 'calm'], ['ending'], 'refined', 'chromatic', 84],
  ['P24', 'long', ['jazz', 'funk'], ['energetic', 'nostalgic'], ['loop', 'groove'], 'familiar', 'chromatic', 108],
  ['P25', 'long', ['citypop'], ['nostalgic', 'elegant'], ['main', 'loop'], 'refined', 'chromatic', 104],
  ['P26', 'long', ['citypop'], ['elegant', 'melancholy'], ['main', 'loop'], 'refined', 'chromatic', 98],
  ['P27', 'loop', ['funk'], ['energetic'], ['groove', 'loop'], 'familiar', 'diatonic', 104],
  ['P28', 'loop', ['funk'], ['energetic', 'elegant'], ['groove', 'loop'], 'bold', 'chromatic', 100],
  ['P29', 'bassline', ['classical'], ['calm', 'nostalgic'], ['main', 'loop'], 'familiar', 'diatonic', 72],
  ['P30', 'bassline', ['classical'], ['tense', 'melancholy'], ['loop', 'main'], 'familiar', 'chromatic', 84],
  ['P31', 'cadence', ['classical'], ['calm'], ['ending', 'answer'], 'familiar', 'diatonic', 76],
  ['P32', 'loop', ['cinematic'], ['dreamy', 'lonely'], ['opening', 'loop'], 'bold', 'chromatic', 72],
  ['P33', 'loop', ['cinematic'], ['melancholy', 'tense'], ['loop', 'climax'], 'familiar', 'chromatic', 70],
  ['P34', 'open', ['cinematic'], ['dreamy', 'lonely'], ['question', 'opening'], 'refined', 'diatonic', 74],
  ['P35', 'loop', ['ambient'], ['calm', 'dreamy'], ['background', 'loop'], 'refined', 'diatonic', 66, 66],
  ['P36', 'loop', ['ambient'], ['dreamy', 'calm'], ['background', 'loop'], 'refined', 'diatonic', 66, 66],
  ['P37', 'open', ['artpop'], ['dreamy', 'tense'], ['question', 'color'], 'bold', 'chromatic', 80],
  ['P38', 'loop', ['artpop'], ['dreamy', 'energetic'], ['contrast', 'loop'], 'bold', 'chromatic', 96],
  ['P39', 'loop', ['experimental'], ['tense', 'mysterious'], ['experiment', 'background'], 'strange', 'chromatic', 84],
  ['P40', 'loop', ['experimental'], ['dreamy', 'strange'], ['experiment', 'color'], 'strange', 'free', 76],
];

/** Metadata for every recipe (P01–P40 and lib-01). */
export const RECIPE_META: Record<string, MaterialMeta> = Object.fromEntries([
  ...BASE.map(([id, family, styles, moods, uses, character, harmony, tempo, register]): [string, MaterialMeta] => [id, {
    id, version: 1, kind: 'recipe', family, styles, moods, uses, character, tempo: range(tempo), register: reg(register),
    role: 'chords', harmony, added: 'base', source: 'brief', note: 'Phase 2.1 起始配方（資料未更動）',
  }]),
  ...ROWS.map((r): [string, MaterialMeta] => [r.id, metaOf(r)]),
]);
