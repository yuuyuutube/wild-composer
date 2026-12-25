/** Every sound of the library: [id, family, name]. Ids are public (07, 08 and saved works point at them): never rename or remove one. */
export const SOUND_IDS = [
  ['snd-felt-piano', 'piano', '毛氈鋼琴'], ['snd-bright-piano', 'piano', '明亮鋼琴'],
  ['snd-tine-ep', 'ep', '音叉電鋼琴'], ['snd-fm-ep', 'ep', '數位電鋼琴'],
  ['snd-drawbar', 'organ', '拉桿風琴'], ['snd-pipe', 'organ', '小教堂風琴'],
  ['snd-nylon', 'guitar', '尼龍弦'], ['snd-clean-gtr', 'guitar', '清音電吉他'], ['snd-muted-gtr', 'guitar', '悶音吉他'],
  ['snd-finger-bass', 'bass', '指彈低音'], ['snd-upright', 'bass', '木質大提琴撥弦'], ['snd-slap-bass', 'bass', '拍弦低音'], ['snd-muted-bass', 'bass', '悶音低音'], ['snd-sub', 'bass', '深水低音'], ['snd-acid', 'bass', '酸液低音'], ['snd-synth-bass', 'bass', '圓潤合成低音'], ['snd-fretless', 'bass', '無琴格低音'],
  ['snd-ensemble', 'strings', '弦樂群'], ['snd-solo-string', 'strings', '獨奏弓弦'], ['snd-pizz', 'strings', '撥奏弦'],
  ['snd-soft-horn', 'brass', '柔號角'], ['snd-brass-stab', 'brass', '短促銅管'],
  ['snd-flute', 'woodwind', '長笛般的氣息'], ['snd-clarinet', 'woodwind', '單簧木管'], ['snd-reed', 'woodwind', '沙啞簧片'],
  ['snd-vibes', 'mallet', '顫音鐵琴'], ['snd-marimba', 'mallet', '木琴'], ['snd-kalimba', 'mallet', '拇指琴'], ['snd-bells', 'mallet', '小鐘'],
  ['snd-skin', 'percussion', '有音高的皮鼓'], ['snd-woodblock', 'percussion', '木魚'],
  ['snd-square-lead', 'lead', '方波主奏'], ['snd-glide-lead', 'lead', '滑行主奏'], ['snd-whistle', 'lead', '口哨'],
  ['snd-warm-pad', 'pad', '暖鋪底'], ['snd-choir', 'pad', '無字合唱'], ['snd-slow-sweep', 'pad', '緩慢展開'],
  ['snd-pluck', 'pluck', '合成撥奏'], ['snd-harp', 'pluck', '豎琴'],
  ['snd-glass-bowl', 'glass', '玻璃碗'], ['snd-glass-breath', 'glass', '玻璃上的呼吸'], ['snd-velvet-hum', 'velvet', '絨布低鳴'],
  ['snd-hollow-wood', 'wood', '空心木'], ['snd-bent-metal', 'metal', '彎曲的鐵片'], ['snd-ceramic-cup', 'ceramic', '陶杯'],
  ['snd-paper-reed', 'paper', '紙簧片'], ['snd-paper-flick', 'paper', '翻紙'], ['snd-rubber', 'rubber', '橡皮筋'],
  ['snd-liquid-drop', 'liquid', '水滴'], ['snd-underwater', 'liquid', '水面下'], ['snd-mist', 'mist', '薄霧'], ['snd-sand', 'sand', '流沙'],
  ['snd-tape-memory', 'tape', '褪色錄音帶'], ['snd-wire', 'electric', '通電的線'], ['snd-machine-heart', 'machine', '機器心跳'], ['snd-machine-bell', 'machine', '工廠鐘'],
  ['snd-creature-voice', 'creature', '不知名的叫聲'], ['snd-cricket', 'creature', '夜裡的蟲'], ['snd-cosmic-dust', 'cosmic', '宇宙塵'], ['snd-far-star', 'cosmic', '很遠的星'],
] as const;
export type SoundId = (typeof SOUND_IDS)[number][0];
