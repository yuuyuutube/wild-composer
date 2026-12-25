/** Eight ways for a sound to live and end. Seconds; s = the level kept while a note is held. */
export interface EnvPreset { id: string; name: string; about: string; env: { a: number; d: number; s: number; r: number } }
const e = (id: string, name: string, about: string, a: number, d: number, s: number, r: number): EnvPreset => ({ id, name, about, env: { a, d, s, r } });
export const ENVELOPES: EnvPreset[] = [
  e('hit', '瞬間敲擊', '一碰就到最大聲，馬上消失，按再久也不會留著。', 0.002, 0.22, 0, 0.08),
  e('pluck', '撥弦', '起音很快，之後自己慢慢變小，放開時還留一點。', 0.003, 1.8, 0, 0.35),
  e('keys', '柔和鍵盤', '起音圓一點，先退一步，再用小小的音量撐著。', 0.012, 1.4, 0.32, 0.4),
  e('hold', '長時間維持', '按著就不變，放開就停，像風琴。', 0.02, 0.1, 1, 0.09),
  e('rise', '緩慢浮現', '聽不出從哪裡開始，要一秒多才完全出現。', 1.4, 0.8, 0.9, 1.6),
  e('breath', '呼吸感', '吸氣般地進來，退下去一些，再長長地吐出去。', 0.45, 1.1, 0.5, 0.9),
  e('vanish', '戲劇性消失', '慢慢長大，放開的瞬間整個不見。', 0.9, 0.3, 1, 0.012),
  e('ghost', '倒著活', '按著的時候幾乎沒有，放開之後才留下長長的影子。', 0.003, 0.12, 0.2, 4.5),
];
