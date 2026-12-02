/**
 * Library metadata (LIBRARY EXPANSION VOL. 01). One small, shared description
 * for every kind of material in 01 and 02: what family it belongs to, what it
 * is for, its styles and moods, its character (for exploration), and its
 * relation to a parent material (variants never pose as new material).
 *
 * The material data itself (events, patterns, recipes…) stays in its own module
 * and its own format; metadata lives next to it in a META table keyed by id, so
 * pre-existing materials keep their exact data.
 *
 * User-facing words are Chinese and plain; theory stays in `note` (shown only
 * on request).
 */

export const LIB_VOLUME = 'lib-01';

export type MaterialKind = 'stamp' | 'dice' | 'sketch' | 'groove' | 'timbre' | 'swatch' | 'recipe' | 'perf' | 'world' | 'alchemy';

export const KIND_NAMES: Record<MaterialKind, string> = {
  stamp: '旋律印章', dice: '骰子', sketch: '底稿', groove: '律動', timbre: '音色',
  swatch: '色票', recipe: '和聲配方', perf: '演奏方式', world: '平行世界', alchemy: '煉金',
};

export type Style =
  | 'jpop' | 'pop' | 'neosoul' | 'rnb' | 'jazz' | 'gospel' | 'funk' | 'citypop' | 'bossa' | 'latin' | 'rock'
  | 'artpop' | 'classical' | 'impressionism' | 'minimalism' | 'cinematic' | 'ambient' | 'electronic'
  | 'experimental' | 'game' | 'folk' | 'chamber';

export const STYLE_NAMES: Record<Style, string> = {
  jpop: '日系流行', pop: '流行', neosoul: 'Neo Soul', rnb: 'R&B', jazz: '爵士', gospel: '福音', funk: '放克',
  citypop: '城市流行', bossa: '巴薩諾瓦', latin: '拉丁', rock: '搖滾', artpop: '藝術流行', classical: '古典',
  impressionism: '印象派', minimalism: '極簡', cinematic: '電影感', ambient: '氛圍', electronic: '電子',
  experimental: '實驗', game: '遊戲音樂', folk: '民謠', chamber: '室內樂',
};

export type Mood =
  | 'bright' | 'warm' | 'tender' | 'nostalgic' | 'lonely' | 'melancholy' | 'hopeful' | 'playful'
  | 'dreamy' | 'mysterious' | 'tense' | 'dark' | 'calm' | 'energetic' | 'strange' | 'elegant';

export const MOOD_NAMES: Record<Mood, string> = {
  bright: '明亮', warm: '溫暖', tender: '溫柔', nostalgic: '懷念', lonely: '孤單', melancholy: '憂傷',
  hopeful: '有希望', playful: '俏皮', dreamy: '夢幻', mysterious: '神秘', tense: '緊張', dark: '深沉',
  calm: '平靜', energetic: '有活力', strange: '古怪', elegant: '優雅',
};

/** What a material is for, across kinds. */
export type Use =
  | 'opening' | 'main' | 'question' | 'answer' | 'continue' | 'return' | 'ending' | 'climax' | 'transition'
  | 'background' | 'groove' | 'color' | 'loop' | 'contrast' | 'experiment';

export const USE_NAMES: Record<Use, string> = {
  opening: '開場', main: '主角', question: '提問', answer: '回答', continue: '接續', return: '回歸', ending: '結尾',
  climax: '高潮', transition: '轉場', background: '背景', groove: '律動', color: '點綴', loop: '循環',
  contrast: '反差', experiment: '實驗',
};

/** For exploration buckets (§12). Not a quality grade. */
export type Character = 'familiar' | 'refined' | 'bold' | 'strange';
export const CHARACTER_NAMES: Record<Character, string> = {
  familiar: '熟悉而舒服', refined: '精緻有層次', bold: '強烈個性', strange: '陌生值得探索',
};

export type Relation = 'variant' | 'transpose' | 'tempo' | 'timbre' | 'answer' | 'development';

export interface MaterialMeta {
  /** Same id as the material itself (stable, unique within its kind). */
  id: string;
  version: number;
  kind: MaterialKind;
  /** Family id within the kind (see *_FAMILIES). */
  family: string;
  styles: Style[];
  moods: Mood[];
  uses: Use[];
  character: Character;
  /** Derived from another material: kept as a family member, never counted as new. */
  parent?: { id: string; relation: Relation };
  /** Suggested tempo range (BPM). */
  tempo?: [number, number];
  /** Comfortable MIDI range. */
  register?: [number, number];
  role?: 'lead' | 'bass' | 'bg' | 'deco' | 'chords' | 'drums' | 'any';
  /** How it sits with harmony: follows any chord / wants plain diatonic / brings its own colour / free pitch. */
  harmony?: 'any' | 'diatonic' | 'chromatic' | 'free';
  /** 'base' = existed before lib-01 (unchanged). */
  added: 'base' | typeof LIB_VOLUME;
  source: 'claude-original' | 'brief';
  license?: string;
  /** Engineering note (theory, design intent). Shown only on request. */
  note?: string;
}

// ── families per kind (user-facing names) ──

export const STAMP_FAMILIES: Record<string, string> = {
  main: '主旋律', hook: '耳蟲動機', opening: '開場樂句', question: '提問樂句', answer: '回答樂句', tobe: '未完待續',
  ending: '結尾樂句', rising: '上升旋律', falling: '下降旋律', leap: '跳躍旋律', singing: '歌唱性旋律',
  speech: '說話式旋律', dance: '舞蹈型旋律', sigh: '嘆息與呼吸', ornament: '裝飾音型', echo: '回聲與回應',
  counter: '對位與對話', bass: '低音線', riff: '吉他式短句', ostinato: '持續音型', climax: '情緒高潮', experimental: '實驗性旋律',
};

export const GROOVE_FAMILIES: Record<string, string> = {
  straight: '直拍', swing: '搖擺', shuffle: '跳躍拍', halftime: '半速感', triplet: '三連音律動', latin: '拉丁與巴西',
  dance: '舞曲', broken: '破碎與錯位', soft: '輕柔', ritual: '儀式與手鼓', march: '行進', pulse: '脈動與氛圍',
};

export const TIMBRE_FAMILIES: Record<string, string> = {
  piano: '鋼琴', epiano: '電鋼琴', organ: '風琴', bass: '低音', guitar: '撥弦', mallet: '敲擊旋律', strings: '弦樂',
  woodwind: '木管', brass: '銅管', lead: '合成主奏', pad: '合成鋪底', pluck: '撥奏合成', percussion: '音高打擊',
  texture: '氛圍質地', experimental: '實驗',
};

export const SWATCH_FAMILIES_LIB: Record<string, string> = {
  bright: '明亮與開放', soft: '柔軟與回憶', dream: '夢境與曖昧', tension: '張力與異色', still: '安定與留白',
};

export const RECIPE_FAMILIES: Record<string, string> = {
  loop: '循環', cadence: '有結束感', open: '停在懸念', bassline: '低音走向', section: '段落用', short: '兩小節', long: '長句',
};

export const PERF_FAMILIES: Record<string, string> = {
  held: '長音', broken: '分解', arpeggio: '琶音', rhythm: '節奏型', syncopated: '切分', dialogue: '高低對話',
  dynamic: '漸強漸弱', space: '空間與留白', irregular: '不規則',
};

export const WORLD_FAMILIES: Record<string, string> = {
  night: '夜晚', daylight: '日光', dream: '夢境', strange: '奇異', intimate: '親密', motion: '律動', cinematic: '電影',
};

export const DICE_FAMILIES: Record<string, string> = {
  personality: '性格', reference: '從選取的樂句', motif: '動機發展', rhythm: '節奏', range: '音域', form: '樂句結構', harmony: '和聲', experimental: '實驗',
};

export const SKETCH_FAMILIES: Record<string, string> = {
  dialogue: '對話', growth: '成長', loop: '循環', contrast: '反差', space: '留白', story: '敘事',
};

export const ALCHEMY_FAMILIES: Record<string, string> = {
  color: '顏色', motion: '移動', time: '時間', gravity: '重心', wild: '野生',
};

export const FAMILIES: Record<MaterialKind, Record<string, string>> = {
  stamp: STAMP_FAMILIES, groove: GROOVE_FAMILIES, timbre: TIMBRE_FAMILIES, swatch: SWATCH_FAMILIES_LIB, recipe: RECIPE_FAMILIES,
  perf: PERF_FAMILIES, world: WORLD_FAMILIES, dice: DICE_FAMILIES, sketch: SKETCH_FAMILIES, alchemy: ALCHEMY_FAMILIES,
};

/** Validate one META entry (used by the quality suite). Returns problems, empty when fine. */
export function checkMeta(m: MaterialMeta): string[] {
  const out: string[] = [];
  if (!m.id || /\s/.test(m.id)) out.push('bad id');
  if (!(m.version >= 1)) out.push('bad version');
  if (!FAMILIES[m.kind]?.[m.family]) out.push(`unknown family ${m.family}`);
  for (const s of m.styles) if (!STYLE_NAMES[s]) out.push(`unknown style ${s}`);
  for (const s of m.moods) if (!MOOD_NAMES[s]) out.push(`unknown mood ${s}`);
  for (const s of m.uses) if (!USE_NAMES[s]) out.push(`unknown use ${s}`);
  if (!CHARACTER_NAMES[m.character]) out.push('unknown character');
  if (!m.styles.length && m.kind !== 'alchemy') out.push('no style');
  if (m.tempo && !(m.tempo[0] >= 40 && m.tempo[1] <= 200 && m.tempo[0] <= m.tempo[1])) out.push('bad tempo range');
  if (m.register && !(m.register[0] >= 0 && m.register[1] <= 127 && m.register[0] < m.register[1])) out.push('bad register');
  return out;
}
