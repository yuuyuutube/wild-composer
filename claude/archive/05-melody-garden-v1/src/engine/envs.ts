/**
 * ENVIRONMENTS (spec §9). Every world is a real musical condition: its own backing
 * (02-style harmony strips built with 01's backing cards, or a drone), its drums, its
 * tempo, and candidate preferences the engine actually reads (EnvPrefs). The list of
 * `conditions` shown on the card is written from the same data.
 *
 * Changing the world never rewrites a melody; it changes the backing and what new
 * candidates prefer. Freedom (溫室／野生／無重力) and locks always win over preferences.
 */
import { BACKINGS, applyBacking, withBacking, type BackingCard } from '@core/harmony/backings';
import { newProject, ensureTimbrePatch } from '@core/domain/project';
import { DEFAULT_GROOVE, type GrooveSettings } from '@core/domain/grooves';
import type { Note, Project } from '@core/domain/types';
import type { PerfId } from '@core/harmony/performance';
import type { EnvPrefs, Environment } from './types';

export const NEUTRAL: EnvPrefs = { world: 'scale', smooth: 0.5, density: 0, rests: 0.3, syncopation: 0.2, register: 0, lengthen: 1, glide: false, colorTones: false, crossGroup: false, spread: 0.2 };

interface Preset {
  id: string;
  name: string;
  hint: string;
  tempoBpm: number;
  card?: BackingCard;
  cardId?: string;
  perf?: PerfId;
  drone?: Array<{ pitch: number; start: number; dur: number; vel: number }>;
  droneTimbre?: string;
  groove?: { preset: string; volume: number; swing?: number | null } | null;
  prefs: Partial<EnvPrefs>;
  conditions: string[];
  p0: boolean;
}

const card = (id: string, name: string, chords: Array<[number, 'maj' | 'min' | 'maj7' | 'm7' | '7', string]>): BackingCard => ({ id, name, hint: '', slot: 3840, chords: chords.map(([root, q, label]) => ({ root, q, label })) });

export const PRESETS: Preset[] = [
  {
    id: 'bright', name: '明亮溫室', hint: '清楚的和聲，一步一步的旋律', tempoBpm: 96, cardId: 'pop-loop', perf: 'breath',
    groove: { preset: 'l1-pillow', volume: 0.35 },
    prefs: { world: 'guide', smooth: 0.85, rests: 0.35, lengthen: 1.15 },
    conditions: ['伴奏：開窗（C、G、Am、F，每小節一個和弦，慢慢進來）', '新的音偏向和弦音與調內音，多一步一步走', '句尾留一口氣', '鼓：枕頭一樣軟的節拍（可以關掉）', '速度 96'], p0: true,
  },
  {
    id: 'forest', name: '爵士森林', hint: '七和弦的顏色、搖擺的重音', tempoBpm: 92, cardId: 'city-night', perf: 'swing',
    groove: { preset: 'jazz', volume: 0.45 },
    prefs: { world: 'guide', colorTones: true, smooth: 0.5, syncopation: 0.45, spread: 0.25 },
    conditions: ['伴奏：深夜散步（Fmaj7、E7、Am7、C7）', '經過的音可以用和弦的延伸色彩音（依實際和弦，不是每個都加）', '重音偏向反拍', '鼓：Midnight Jazz 的搖擺', '速度 92'], p0: true,
  },
  {
    id: 'sea', name: '海底', hint: '很慢、很長、很空', tempoBpm: 72, cardId: 'nostalgic', perf: 'held',
    groove: { preset: 'floating', volume: 0.25 },
    prefs: { world: 'guide', density: -0.6, rests: 0.75, lengthen: 1.7, smooth: 0.75, register: -3 },
    conditions: ['伴奏：舊照片（C、Am、F、G），長長地撐住', '新的音更少、更長、休止更長', '音域稍微往下', '鼓：幾乎沒有拍子的遠方敲擊', '速度 72（慢）'], p0: true,
  },
  {
    id: 'city', name: '都市', hint: '切分、短句、有律動', tempoBpm: 104, cardId: 'royal', perf: 'cut',
    groove: { preset: 'l1-city-lights', volume: 0.5 },
    prefs: { world: 'guide', syncopation: 0.8, density: 0.3, lengthen: 0.7, rests: 0.3 },
    conditions: ['伴奏：青春的陰影（Fmaj7、G7、Em7、Am7），短促的切分和弦', '新的音更常提早或延後半拍、音比較短', '回應比較短', '鼓：City Lights', '速度 104'], p0: true,
  },
  {
    id: 'zerog', name: '無重力花園', hint: '不限音階，音可以滑', tempoBpm: 76, droneTimbre: 'mist',
    drone: [{ pitch: 48, start: 0, dur: 7680, vel: 0.42 }, { pitch: 55, start: 0, dur: 7680, vel: 0.36 }, { pitch: 62, start: 1920, dur: 5760, vel: 0.3 }, { pitch: 50, start: 7680, dur: 7680, vel: 0.4 }, { pitch: 57, start: 7680, dur: 7680, vel: 0.34 }, { pitch: 64, start: 9600, dur: 5760, vel: 0.28 }],
    groove: null,
    prefs: { world: 'free', glide: true, smooth: 0.6, lengthen: 1.2 },
    conditions: ['伴奏：兩組慢慢換的空心長音（沒有固定和弦，和聲標示為「估計」）', '不限音階：無重力模式下保留連續音高和滑音（溫室模式仍會落在音階上）', '移動的音可以從前一個音滑進來', '沒有鼓', '速度 76'], p0: true,
  },
  {
    id: 'mine', name: '我的世界', hint: '用你自己的和聲、旋律或鼓點', tempoBpm: 96,
    prefs: { world: 'guide' }, groove: null,
    conditions: ['伴奏：你匯入的作品（02 的和聲、04 的段落或任何 .wild.json）', '有 02 的和聲時照真正的和弦導引；只有音符時標示為「估計」', '鼓：你匯入的 .wild-rhythm.json（照原樣播放）'], p0: true,
  },
  {
    id: 'desert', name: '沙漠', hint: '很少的音、很長的安靜', tempoBpm: 84, card: card('desert-drone', '沙丘', [[9, 'min', 'Am'], [9, 'min', 'Am'], [7, 'maj', 'G'], [9, 'min', 'Am']]), perf: 'sparse',
    groove: { preset: 'l1-earth-drum', volume: 0.35 },
    prefs: { world: 'pentatonic', rests: 0.85, density: -0.3, spread: 0.35, smooth: 0.4 },
    conditions: ['伴奏：沙丘（Am 停很久，只換一次）、只在幾個點上發聲', '新的音只用五聲音階', '疏密對比大、休止很長', '鼓：大地之鼓', '速度 84'], p0: false,
  },
  {
    id: 'storm', name: '暴風雨', hint: '音域和力度劇烈變化', tempoBpm: 120, cardId: 'minor-start', perf: 'cut',
    groove: { preset: 'l1-break-lane', volume: 0.5 },
    prefs: { world: 'guide', spread: 0.85, density: 0.5, syncopation: 0.4, smooth: 0.25 },
    conditions: ['伴奏：獨行（Am、F、C、G），短促的重音', '新的音音域和力度變化大、比較密', '播放比較時音量對齊，不會突然爆音', '鼓：Break Lane', '速度 120'], p0: false,
  },
  {
    id: 'planet', name: '陌生星球', hint: '非預期的音程與重音組合', tempoBpm: 90, droneTimbre: 'l1-bowl',
    drone: [{ pitch: 48, start: 0, dur: 3840, vel: 0.4 }, { pitch: 54, start: 0, dur: 3840, vel: 0.34 }, { pitch: 50, start: 3840, dur: 3840, vel: 0.4 }, { pitch: 56, start: 3840, dur: 3840, vel: 0.34 }],
    groove: { preset: 'l1-three-over-four', volume: 0.4 },
    prefs: { world: 'wholetone', crossGroup: true, smooth: 0.3, syncopation: 0.5 },
    conditions: ['伴奏：三全音的鐘聲（和聲標示為「估計」）', '新的音用全音音階', '跨拍的三、三、二分組（仍是 4/4，不假裝支援變拍號）', '鼓：三對四', '速度 90'], p0: false,
  },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id);
export const NONE_ENV_ID = 'none';

function droneProject(p: Preset): Project {
  let q = newProject(p.name);
  const { project, patchId } = ensureTimbrePatch({ ...q, tracks: [], patches: [] }, p.droneTimbre ?? 'mist');
  q = project;
  const notes: Note[] = (p.drone ?? []).map((d, i) => ({ id: `${p.id}-d${i + 1}`, trackId: 'pad', startTick: d.start, durationTicks: d.dur, pitch: d.pitch, velocity: d.vel }));
  const len = Math.max(3840, ...notes.map((n) => n.startTick + n.durationTicks));
  q = { ...q, lengthTicks: Math.ceil(len / 3840) * 3840, tracks: [{ id: 'pad', name: '空心長音', patchId, gain: 0.55 }], notes };
  return withBacking(q, { version: 1, trackIds: ['pad'], source: 'preset', title: p.name, repeats: 1 });
}

/** The preset's backing as a WMF project (no melody track). */
export function presetBacking(p: Preset): Project | null {
  if (p.drone) return droneProject(p);
  const c = p.card ?? (p.cardId ? (BACKINGS.find((x) => x.id === p.cardId) ?? null) : null);
  if (!c) return null;
  const base = newProject(p.name);
  const q = applyBacking({ ...base, tempoBpm: p.tempoBpm }, c, { perf: p.perf, lengthTicks: c.chords.length * c.slot });
  // the empty drawing voice of a new 01 work is not part of the backing
  const keep = q.tracks.filter((t) => t.id !== 'lead');
  const used = new Set(keep.map((t) => t.patchId));
  return { ...q, title: p.name, tracks: keep, patches: q.patches.filter((x) => used.has(x.id)), notes: q.notes.filter((n) => n.trackId !== 'lead') };
}

export function grooveOf(g: Preset['groove']): Environment['groove'] {
  if (!g) return null;
  const settings: GrooveSettings = { ...DEFAULT_GROOVE, preset: g.preset, swing: g.swing ?? null };
  return { on: true, settings, volume: g.volume };
}

export function presetEnv(id: string, envId: string): Environment | null {
  const p = presetById(id);
  if (!p || id === 'mine') return null;
  return {
    id: envId, presetId: p.id, name: p.name, backing: presetBacking(p), groove: grooveOf(p.groove), repeat: 'loop',
    prefs: { ...NEUTRAL, ...p.prefs }, tempoBpm: p.tempoBpm, conditions: p.conditions, source: { kind: 'preset', title: p.name },
  };
}
