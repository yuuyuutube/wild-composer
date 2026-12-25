/** Every professional value of a sound as a flat list with plain names, and the difference between two sounds. */
import { pitchToHz } from '@core/domain/music';
import type { Layer } from '@core/audio/recipe';
import { fxDef, type Instrument } from '@kit/instrument';
import type { Change } from './types';

export interface Param { path: string; name: string; value: number | string | boolean; text: string; layer?: string }
const r = (x: number, n = 2) => String(Number(x.toFixed(n)));
export const secText = (s: number) => (s < 1 ? `${r(s * 1000, s < 0.02 ? 1 : 0)} 毫秒` : `${r(s)} 秒`);
const hz = (f: number) => (f >= 1000 ? `${r(f / 1000)} kHz` : `${r(f, f < 20 ? 2 : 0)} Hz`), pct = (x: number) => `${r(x * 100, 1)}%`, times = (x: number) => `${r(x, 3)} 倍`, cents = (c: number) => `${r(c, 1)} 音分`, db = (x: number) => `${x > 0 ? '+' : ''}${r(x, 1)} dB`;
const KIND = { lowpass: '低通', highpass: '高通', bandpass: '帶通' } as const, WAVE = { sawtooth: '鋸齒波', square: '方波', triangle: '三角波' } as const;
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], key = (p: number) => `${NOTE[((p % 12) + 12) % 12]}${Math.floor(p / 12) - 1}`;
export const sourceName = (l: Layer) => (l.kind === 'partials' ? '泛音組' : l.kind === 'wave' ? WAVE[l.wave] : l.kind === 'fm' ? '頻率調變' : '雜訊');

export function paramsOf(i: Instrument): Param[] {
  const o: Param[] = []; let layer: string | undefined;
  const put = (path: string, name: string, value: Param['value'] | undefined, text: (x: never) => string) => { if (value !== undefined) o.push({ path, name, value, text: text(value as never), ...(layer ? { layer } : {}) }); };
  for (const l of i.layers) {
    layer = i.layers.length > 1 ? l.name : undefined; const p = `layers.${l.id}`, q = `${p}.recipe`, c = l.recipe, x = <T,>(s: string, n: string, v: T | undefined, t: (x: T) => string) => put(s, n, v as never, t as never);
    x(`${p}.on`, '開關', l.on, (v) => (v ? '開' : '關')); x(`${p}.gain`, '這一層的音量', l.gain, pct); x(`${p}.pan`, '左右', l.pan, (v) => (v ? `${v < 0 ? '左' : '右'} ${pct(Math.abs(v))}` : '中間')); x(`${p}.semis`, '移調', l.semis, (v) => `${v > 0 ? '+' : ''}${v} 半音`); x(`${p}.cents`, '微調', l.cents, cents); x(`${p}.delay`, '晚進來', l.delay, secText);
    x(`${p}.lo`, '最低音', l.lo, key); x(`${p}.hi`, '最高音', l.hi, key); x(`${p}.velLo`, '最輕力度', l.velLo, pct); x(`${p}.velHi`, '最重力度', l.velHi, pct);
    c.layers.forEach((s, k) => {
      const a = `${q}.layers.${k}`, n = `${sourceName(s)}${c.layers.filter((y) => y.kind === s.kind).length > 1 ? ` ${c.layers.slice(0, k + 1).filter((y) => y.kind === s.kind).length}` : ''}`;
      x(`${a}.kind`, `聲源 ${k + 1}`, s.kind === 'wave' ? s.wave : s.kind, () => sourceName(s)); x(`${a}.gain`, `${n}的音量`, s.gain, (v) => r(v, 3));
      if (s.kind === 'partials') s.partials.forEach((y, m) => { const h = `${n}・第 ${m + 1} 根`; x(`${a}.partials.${m}.ratio`, `${h}的頻率`, y.ratio, times); x(`${a}.partials.${m}.amplitude`, `${h}的強度`, y.amplitude, pct); x(`${a}.partials.${m}.decay`, `${h}的衰減`, y.decay, secText); });
      if (s.kind === 'wave') x(`${a}.ratio`, `${n}的頻率`, s.ratio, times);
      if (s.kind === 'partials' || s.kind === 'wave') x(`${a}.detune`, `${n}的失諧`, s.detune, cents);
      if (s.kind === 'fm') { x(`${a}.ratio`, `${n}的比例`, s.ratio, times); x(`${a}.carrier`, `${n}的載波`, s.carrier, times); x(`${a}.index`, `${n}的深度`, s.index, (v) => r(v)); x(`${a}.indexSustain`, `${n}留下的深度`, s.indexSustain, pct); x(`${a}.indexDecay`, `${n}收回的時間`, s.indexDecay, secText); }
      if (s.kind === 'noise') { x(`${a}.filter`, `${n}的濾波`, s.filter, (v) => KIND[v]); x(`${a}.freqRatio`, `${n}的位置`, s.freqRatio, (v) => `音高的 ${times(v)}`); x(`${a}.q`, `${n}的集中程度`, s.q, (v) => r(v)); x(`${a}.decay`, `${n}的長度`, s.decay, secText); x(`${a}.floor`, `${n}留下的量`, s.floor, pct); }
      if (s.shape) { x(`${a}.shape.a`, `${n}自己的起音`, s.shape.a, secText); x(`${a}.shape.d`, `${n}自己的衰減`, s.shape.d, secText); x(`${a}.shape.s`, `${n}自己的持續量`, s.shape.s, pct); }
    });
    x(`${q}.env.a`, '起音', c.env.a, secText); x(`${q}.env.d`, '衰減', c.env.d, secText); x(`${q}.env.s`, '持續音量', c.env.s, pct); x(`${q}.env.r`, '放開後的尾音', c.env.r, secText); x(`${q}.keyDecay`, '高音收得更快', c.keyDecay, pct);
    if (c.filter) { const f = c.filter; x(`${q}.filter.type`, '濾波器', f.type, (v) => KIND[v]); x(`${q}.filter.base`, '濾波切點', f.base, (v) => `中央 C 時約 ${hz(Math.min(18000, v * 440 * (pitchToHz(60) / 440) ** (f.keytrack ?? 1)))}`); x(`${q}.filter.q`, '濾波共鳴', f.q, (v) => (f.type === 'bandpass' ? r(v) : db(v))); x(`${q}.filter.env`, '起音時多開的量', f.env, times); x(`${q}.filter.envDecay`, '濾波收回的時間', f.envDecay, secText); x(`${q}.filter.keytrack`, '濾波跟著音高', f.keytrack, pct); }
    c.body?.forEach((b, k) => { x(`${q}.body.${k}.hz`, `共鳴 ${k + 1} 的位置`, b.hz, hz); x(`${q}.body.${k}.q`, `共鳴 ${k + 1} 的寬窄`, b.q, (v) => r(v)); x(`${q}.body.${k}.db`, `共鳴 ${k + 1} 的強度`, b.db, db); });
    if (c.pitchEnv) { x(`${q}.pitchEnv.semis`, '起音時的音高偏移', c.pitchEnv.semis, (v) => `${r(v)} 半音`); x(`${q}.pitchEnv.decay`, '音高回正的時間', c.pitchEnv.decay, secText); }
    if (c.vibrato) { x(`${q}.vibrato.rate`, '抖音速度', c.vibrato.rate, hz); x(`${q}.vibrato.depth`, '抖音深度', c.vibrato.depth, cents); x(`${q}.vibrato.delay`, '抖音多久後出現', c.vibrato.delay, secText); }
    if (c.tremolo) { x(`${q}.tremolo.rate`, '音量起伏速度', c.tremolo.rate, hz); x(`${q}.tremolo.depth`, '音量起伏深度', c.tremolo.depth, pct); x(`${q}.tremolo.delay`, '音量起伏多久後出現', c.tremolo.delay, secText); }
    if (c.filterLfo) { x(`${q}.filterLfo.rate`, '濾波移動速度', c.filterLfo.rate, hz); x(`${q}.filterLfo.depth`, '濾波移動深度', c.filterLfo.depth, cents); x(`${q}.filterLfo.delay`, '濾波多久後開始動', c.filterLfo.delay, secText); }
    x(`${q}.drive`, '飽和', c.drive, pct); x(`${q}.velToBright`, '越用力越亮', c.velToBright, pct); x(`${q}.gain`, '聲源總音量', c.gain, (v) => r(v, 3));
  }
  layer = undefined;
  for (const f of i.fx) { const d = fxDef(f.kind), p = `fx.${f.kind}`; put(`${p}.on`, `效果「${d.name}」`, f.on, ((v: boolean) => (v ? '開' : '關')) as never); put(`${p}.wet`, `${d.name}的量`, f.wet, pct as never); for (const y of d.params) put(`${p}.${y.id}`, `${d.name}的${y.name}`, f.p[y.id], ((v: number) => (y.unit === 'Hz' ? hz(v) : y.unit === '秒' ? secText(v) : y.unit === 'dB' ? db(v) : y.unit ? `${r(v)} ${y.unit}` : r(v))) as never); }
  const p = i.play; put('play.voices', '發聲方式', p.voices, ((v: string) => (v === 'mono' ? '一次一個音' : '可以疊音')) as never); put('play.polyphony', '最多幾個音', p.polyphony, String as never); put('play.glide', '滑音', p.glide, secText as never); put('play.touch', '力度反應', p.touch, pct as never); put('play.human', '人味', p.human, pct as never); put('play.seed', '人味的種子', p.seed, String as never);
  put('play.range.0', '可以彈的最低音', p.range[0], key as never); put('play.range.1', '可以彈的最高音', p.range[1], key as never); put('play.sweet.0', '最好聽的最低音', p.sweet[0], key as never); put('play.sweet.1', '最好聽的最高音', p.sweet[1], key as never); put('trim', '整體音量補償', i.trim, db as never);
  return o;
}
/** Every professional value that differs. A part that exists on one side only reads 無 on the other. */
export function describe(a: Instrument, b: Instrument): Change[] {
  // layers with new ids are compared in order, so two unrelated sounds can still be compared
  const same = b.layers.some((l) => a.layers.some((x) => x.id === l.id)), bb = same ? b : { ...b, layers: b.layers.map((l, k) => ({ ...l, id: a.layers[k]?.id ?? l.id })) };
  const A = new Map(paramsOf(a).map((p) => [p.path, p])), B = paramsOf(bb), out: Change[] = [], line = (p: Param, from: string, to: string): Change => ({ path: p.path, name: p.name, from, to, ...(p.layer ? { layer: p.layer } : {}) });
  for (const p of B) { const o = A.get(p.path); A.delete(p.path); if (!o) out.push(line(p, '無', p.text)); else if (o.value !== p.value) out.push(line(p, o.text, p.text)); }
  for (const p of A.values()) out.push(line(p, p.text, '無')); return out;
}
/** Changes too small to read a difference from (they print the same) are left out: for the interface. */
export const visible = (c: Change[]) => c.filter((x) => x.from !== x.to);
