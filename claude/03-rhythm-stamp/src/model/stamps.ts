/**
 * RHYTHM STAMPS — functional rhythm fragments (not whole presets). A stamp is a few hits by
 * ROLE; stamping maps each role to this work's voice of that role, previews first, then writes.
 *
 * Provenance is real: a "groove" stamp is materialized from a library groove (01/02 groove
 * companion + Library Expansion Vol. 01) with the shared expandGroove, taking one bar of the
 * listed sounds; an "original" stamp was written for 03. Nothing copies a famous recording.
 */
import { expandGroove, grooveById, type DrumVoice } from '@core/domain/grooves';
import { newId } from '@core/domain/ids';
import type { WrfRole } from '../contracts/wrf';
import { SOUND_ROLE } from './kits';
import { mergeHits, sortHits } from './pattern';
import { BAR, BEAT, type Hit, type PadVoice, type Pattern } from './types';

export type StampFamily = 'heart' | 'step' | 'hand' | 'tiny' | 'sync' | 'talk' | 'fill' | 'stop' | 'rest' | 'wild';
export const STAMP_FAMILIES: Array<{ id: StampFamily; name: string; hint: string }> = [
  { id: 'heart', name: '心跳', hint: '低鼓骨架：稀疏、規律' },
  { id: 'step', name: '步伐', hint: '行走、搖擺、推進' },
  { id: 'hand', name: '手掌', hint: '拍手與小鼓的重音' },
  { id: 'tiny', name: '微小聲音', hint: '鈸、鬼音、沙鈴的細節' },
  { id: 'sync', name: '切分', hint: '落在預期之外的彈性' },
  { id: 'talk', name: '對話', hint: '兩種聲音輪流回應' },
  { id: 'fill', name: '過門', hint: '導向下一段' },
  { id: 'stop', name: '句點', hint: '一次重音、停頓、結尾' },
  { id: 'rest', name: '留白', hint: '讓某些聲音安靜一段（不是假的敲擊）' },
  { id: 'wild', name: '野生', hint: '不規則、有意圖的實驗' },
];

export interface StampHit { role: WrfRole; tick: number; velocity: number; sound?: DrumVoice }

export interface Stamp {
  id: string;
  name: string;
  family: StampFamily;
  hint: string;
  lengthTicks: number;
  hits: StampHit[];
  /** 留白 stamps silence these roles ('all' = every voice) instead of adding hits. */
  rest?: WrfRole[] | 'all';
  source: { kind: 'original' } | { kind: 'groove'; grooveId: string; grooveName: string; variant: number; bar: number }
    /** 我的印章: kept from your own pattern (a selection, a bar or a recorded take). */
    | { kind: 'mine'; from: 'selection' | 'bar' | 'take'; work: string; pattern: string; take?: string; at: number };
  /** Hits per bar (for filtering). */
  density: number;
  roles: WrfRole[];
  version: 1;
}

interface Def {
  id: string; name: string; family: StampFamily; hint: string;
  steps?: Partial<Record<WrfRole, string>>;
  /** Explicit off-grid hits [role, tick, velocity]. */
  hits?: Array<[WrfRole, number, number]>;
  bars?: number;
  /** Half-bar stamps. */
  ticks?: number;
  rest?: WrfRole[] | 'all';
  from?: { groove: string; variant?: number; bar?: number; bars?: number; sounds: DrumVoice[] };
}

const DEFS: Def[] = [
  // 心跳
  { id: 'heart-four', name: '四個腳步', family: 'heart', hint: '每一拍一下大鼓，最穩的地板', steps: { kick: '9...7...8...7...' } },
  { id: 'heart-one-three', name: '一與三', family: 'heart', hint: '只在第一、三拍：留很多空間', steps: { kick: '9.......7.......' } },
  { id: 'heart-lubdub', name: '咚咚', family: 'heart', hint: '心跳的兩下一組（來自 Heartbeat）', from: { groove: 'l1-heartbeat', sounds: ['kickSoft'] } },
  { id: 'heart-funky', name: '跳躍的大鼓', family: 'heart', hint: '切分的大鼓骨架（來自 Funky Steps）', from: { groove: 'funk', sounds: ['kick'] } },
  // 步伐
  { id: 'step-walk', name: '行走', family: 'step', hint: '大鼓一三、小鼓二四', steps: { kick: '9.......8.......', snare: '....9.......9...' } },
  { id: 'step-swing', name: '搖擺步', family: 'step', hint: '搖擺的叮叮鈸與踩鈸（來自 Midnight Jazz）', from: { groove: 'jazz', sounds: ['ride', 'hatSoft'] } },
  { id: 'step-push', name: '推進', family: 'step', hint: '往前推的大鼓小鼓（來自 Funky Steps）', from: { groove: 'funk', sounds: ['kick', 'snare'] } },
  { id: 'step-lazy', name: '慵懶步', family: 'step', hint: '晚一點的軟小鼓（來自 Lazy Afternoon）', from: { groove: 'lazy', sounds: ['kickSoft', 'snareSoft'] } },
  { id: 'step-two', name: '兩步舞', family: 'step', hint: '跳過第三拍的大鼓（來自 Two-Step）', from: { groove: 'l1-two-step', sounds: ['kick', 'snare'] } },
  // 手掌
  { id: 'hand-twofour', name: '二四拍手', family: 'hand', hint: '最直接的拍手', steps: { clap: '....9.......9...' } },
  { id: 'hand-answer', name: '拍手回應', family: 'hand', hint: '拍手之後多一下小小的回答', steps: { clap: '....9.......9..6' } },
  { id: 'hand-snare', name: '小鼓重音', family: 'hand', hint: '二四拍的小鼓，最後補一下', steps: { snare: '....9.......9..5' } },
  // 微小聲音
  { id: 'tiny-eights', name: '八分鈸', family: 'tiny', hint: '一強一弱的鈸', steps: { 'closed-hat': '7.4.7.4.7.4.7.4.' } },
  { id: 'tiny-sixteen', name: '細碎鈸', family: 'tiny', hint: '有高低起伏的十六分鈸（來自 Funky Steps）', from: { groove: 'funk', sounds: ['hatC', 'hatO'] } },
  { id: 'tiny-shaker', name: '沙沙', family: 'tiny', hint: '輕輕的沙鈴（來自 Dream Pop）', from: { groove: 'dream', sounds: ['shaker'] } },
  { id: 'tiny-ghost', name: '鬼音', family: 'tiny', hint: '很輕的小鼓，在拍子之間', steps: { snare: '..2....2..2...2.' } },
  // 切分
  { id: 'sync-skip', name: '跳過一拍', family: 'sync', hint: '大鼓躲開第三拍', steps: { kick: '9..7..7...7.....' } },
  { id: 'sync-tresillo', name: '三三二', family: 'sync', hint: '三、三、二的分組', steps: { kick: '9..6..7.9..6..7.' } },
  { id: 'sync-rim', name: '交錯的邊擊', family: 'sync', hint: '兩小節才繞一圈（來自 Bossa Breeze）', from: { groove: 'bossa', bars: 2, sounds: ['rim'] } },
  // 對話
  { id: 'talk-woods', name: '高低木頭', family: 'talk', hint: '一低一高的木頭聲（來自 Minimal）', from: { groove: 'minimal', sounds: ['woodLow', 'woodHigh'] } },
  { id: 'talk-toms', name: '筒鼓問答', family: 'talk', hint: '低筒鼓問、高筒鼓答', steps: { 'low-tom': '8.......8.......', 'high-tom': '....7.6.....7...' } },
  { id: 'talk-hands', name: '手鼓圍圈', family: 'talk', hint: '低鼓、康加、邦哥互相接話（來自 Hand Circle）', from: { groove: 'l1-hand-circle', sounds: ['tomLow', 'conga', 'bongo'] } },
  // 過門
  { id: 'fill-stairs', name: '筒鼓下樓', family: 'fill', hint: '兩拍的漸強過門（來自 Cinematic）', from: { groove: 'cinematic', bar: 1, sounds: ['tomLow', 'snareSoft'] } },
  { id: 'fill-roll', name: '小鼓滾奏', family: 'fill', hint: '最後兩拍越來越密、越來越大聲', steps: { snare: '........34567789' } },
  { id: 'fill-half', name: '半小節過門', family: 'fill', hint: '半小節：小鼓接筒鼓', ticks: 1920, steps: { snare: '7.6.', 'high-tom': '..7.6...', 'low-tom': '......78' } },
  { id: 'fill-rimroll', name: '邊擊滾奏', family: 'fill', hint: '鼓邊在尾巴越敲越密（來自 Two-Step 的過門）', from: { groove: 'l1-two-step', variant: 2, bar: 1, sounds: ['rim'] } },
  // 句點
  { id: 'stop-crash', name: '一聲句點', family: 'stop', hint: '大鼓加碎音鈸，然後安靜', steps: { kick: '9...............', crash: '9...............' } },
  { id: 'stop-hit', name: '停一下', family: 'stop', hint: '第一拍一起敲，其餘留空', steps: { kick: '9...', snare: '9...' }, ticks: 1920 },
  { id: 'stop-three', name: '最後三下', family: 'stop', hint: '三下齊奏收尾', steps: { kick: '9...9...9.......', snare: '9...9...9.......', crash: '........9.......' } },
  // 留白
  { id: 'rest-bar', name: '整小節留白', family: 'rest', hint: '這一小節全部安靜', rest: 'all' },
  { id: 'rest-cymbals', name: '鈸休息', family: 'rest', hint: '鈸類安靜一小節', rest: ['closed-hat', 'open-hat', 'ride', 'crash'] },
  { id: 'rest-kick-half', name: '大鼓喘口氣', family: 'rest', hint: '大鼓安靜半小節', rest: ['kick'], ticks: 1920 },
  // 野生
  { id: 'wild-machine', name: '破碎機器', family: 'wild', hint: '三拍一組的重音和少掉的拍子（來自 Broken Machine）', from: { groove: 'broken', sounds: ['kick', 'chipSnare', 'hatC'] } },
  { id: 'wild-three', name: '三對四', family: 'wild', hint: '大鼓每三個十六分音符一下（來自 Three Over Four）', from: { groove: 'l1-three-over-four', bars: 2, sounds: ['kick'] } },
  { id: 'wild-wobble', name: '晃動的時間', family: 'wild', hint: '刻意不在格子上：小鼓有時急、有時拖', hits: [['kick', 0, 0.9], ['snare', 1010, 0.8], ['kick', 1700, 0.6], ['snare', 2835, 0.78], ['woodblock', 3290, 0.5], ['snare', 3560, 0.35]] },
  { id: 'wild-late', name: '踩錯步', family: 'wild', hint: '小鼓晚一格又早一格（來自 Late Backbeat）', from: { groove: 'l1-late-backbeat', bars: 2, sounds: ['snare'] } },
];

function stepsToHits(steps: Partial<Record<WrfRole, string>>, length: number): StampHit[] {
  const out: StampHit[] = [];
  for (const [role, str] of Object.entries(steps) as Array<[WrfRole, string]>) {
    // every step is a sixteenth (240 ticks) unless the string covers the stamp exactly in another grid
    const step = Math.round(length / str.length) || 240;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch < '1' || ch > '9') continue;
      out.push({ role, tick: i * step, velocity: Math.round((Number(ch) / 9) * 1000) / 1000 });
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

function build(d: Def): Stamp | null {
  let length = d.ticks ?? (d.bars ?? d.from?.bars ?? 1) * BAR;
  let hits: StampHit[] = [];
  let source: Stamp['source'] = { kind: 'original' };
  if (d.from) {
    const g = grooveById(d.from.groove);
    if (!g) return null;
    const variant = Math.min(d.from.variant ?? 0, g.variants.length - 1);
    const bars = d.from.bars ?? 1;
    const bar = d.from.bar ?? 0;
    const exp = expandGroove(g, { variant, swing: null, density: 1, dynamics: 0.5 });
    const a = bar * BAR, b = a + bars * BAR;
    length = bars * BAR;
    hits = exp.hits.filter((h) => h.tick >= a && h.tick < b && d.from!.sounds.includes(h.voice))
      .map((h) => ({ role: SOUND_ROLE[h.voice], tick: h.tick - a, velocity: h.vel, sound: h.voice }));
    source = { kind: 'groove', grooveId: g.id, grooveName: g.name, variant, bar };
  } else if (d.steps) {
    // a half-bar stamp written with fewer steps uses sixteenths (or 8ths when the string is that short)
    hits = d.ticks && d.ticks < BAR
      ? (Object.entries(d.steps) as Array<[WrfRole, string]>).flatMap(([role, str]) => [...str].flatMap((ch, i) => (ch >= '1' && ch <= '9' ? [{ role, tick: i * 240, velocity: Math.round((Number(ch) / 9) * 1000) / 1000 }] : [])))
      : stepsToHits(d.steps, length);
  } else if (d.hits) {
    hits = d.hits.map(([role, tick, velocity]) => ({ role, tick, velocity }));
  }
  hits.sort((x, y) => x.tick - y.tick);
  const roles = d.rest && d.rest !== 'all' ? d.rest : [...new Set(hits.map((h) => h.role))];
  return { id: d.id, name: d.name, family: d.family, hint: d.hint, lengthTicks: length, hits, rest: d.rest, source, density: hits.length / (length / BAR), roles, version: 1 };
}

let cache: Stamp[] | null = null;
export function allStamps(): Stamp[] {
  if (!cache) cache = DEFS.map(build).filter((s): s is Stamp => !!s);
  return cache;
}
export const stampById = (id: string): Stamp | undefined => allStamps().find((s) => s.id === id);

/** Any bar of any library groove as a stamp (all its sounds). */
export function grooveStamp(grooveId: string, variant = 0, bar = 0): Stamp | null {
  const g = grooveById(grooveId);
  if (!g) return null;
  const exp = expandGroove(g, { variant, swing: null, density: 1, dynamics: 0.5 });
  const sounds = [...new Set(exp.hits.map((h) => h.voice))];
  return build({ id: `groove:${grooveId}:${variant}:${bar}`, name: `${g.name} 第 ${bar + 1} 小節`, family: 'step', hint: g.feel, from: { groove: grooveId, variant, bar, sounds } });
}

export type StampMode = 'overlay' | 'replace';

export interface StampResult {
  p: Pattern;
  added: string[];
  /** Roles this work has no voice for (left out, said plainly). */
  missing: WrfRole[];
  /** Hits that would land past the pattern end (left out). */
  cut: number;
  /** Same-voice same-time hits merged instead of stacked. */
  merged: number;
  replaced: number;
}

/**
 * Stamp at `at` (ticks). overlay = add (same voice, same moment → one hit, the louder);
 * replace = first clear the stamp's voices (or `onlyRoles`) inside the stamp's span.
 * 留白 stamps mute instead (hits are kept, silenced).
 */
export function stampInto(p: Pattern, voices: PadVoice[], s: Stamp, at: number, mode: StampMode, onlyRoles?: WrfRole[]): StampResult {
  const voiceOf = (r: WrfRole) => voices.filter((v) => v.pad >= 0).sort((a, b) => a.pad - b.pad).find((v) => v.role === r) ?? voices.find((v) => v.role === r);
  const a = Math.max(0, Math.round(at));
  const b = Math.min(p.lengthTicks, a + s.lengthTicks);
  if (s.rest) {
    const ids = s.rest === 'all' ? null : new Set(voices.filter((v) => (s.rest as WrfRole[]).includes(v.role)).map((v) => v.id));
    let muted = 0;
    const hits = p.hits.map((h) => {
      if (h.tick >= a && h.tick < b && (!ids || ids.has(h.voiceId)) && !h.locked && !h.muted) { muted++; return { ...h, muted: true }; }
      return h;
    });
    return { p: { ...p, hits }, added: [], missing: [], cut: 0, merged: 0, replaced: muted };
  }
  const roles = onlyRoles?.length ? s.roles.filter((r) => onlyRoles.includes(r)) : s.roles;
  const missing: WrfRole[] = [];
  const add: Hit[] = [];
  let cut = 0;
  for (const h of s.hits) {
    if (!roles.includes(h.role)) continue;
    const v = voiceOf(h.role);
    if (!v) { if (!missing.includes(h.role)) missing.push(h.role); continue; }
    const t = a + h.tick;
    if (t >= p.lengthTicks) { cut++; continue; }
    add.push({ id: newId('h'), voiceId: v.id, tick: t, velocity: h.velocity });
  }
  let base = p.hits;
  let replaced = 0;
  if (mode === 'replace') {
    const ids = new Set(roles.map(voiceOf).filter((v): v is PadVoice => !!v).map((v) => v.id));
    base = p.hits.filter((h) => { const gone = h.tick >= a && h.tick < b && ids.has(h.voiceId) && !h.locked; if (gone) replaced++; return !gone; });
  }
  const before = base.length + add.length;
  const hits = mode === 'replace' ? sortHits([...base, ...add]) : mergeHits(base, add);
  const merged = before - hits.length;
  const kept = new Set(hits.map((h) => h.id));
  return { p: { ...p, hits }, added: add.filter((h) => kept.has(h.id)).map((h) => h.id), missing, cut, merged, replaced };
}

export const stampBeats = (s: Stamp): number => s.lengthTicks / BEAT;
