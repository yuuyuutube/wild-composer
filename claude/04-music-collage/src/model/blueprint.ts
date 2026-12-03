/**
 * SONG BLUEPRINT LITE (構圖觀察簿, P2) and the personal layout collection.
 *
 * A blueprint is an ABSTRACT time structure: named section cards with a length in bars, which
 * of the user's seeds plays there (A / A′ / A″ or a rest), who is playing (each player: in,
 * out, comes in halfway, leaves halfway), how lively it is, and how it hands over to the next
 * card. It holds no notes, no audio, no lyrics — so observing someone else's song never copies
 * its melody or arrangement, only "what happens when".
 *
 * Three ways to make one:
 *   fromMarks – the user listens to a song (playing anywhere they like, or 04's own playback)
 *               and taps marks: 新段落, 主旋律出現 / 離開, 鼓進來 / 停, 回應, 主題回來, 高潮,
 *               安靜下來. Seconds become bars at the tempo the user gives.
 *   fromSong  – the structure of one of the user's own 04 songs.
 *   blank     – cards made by hand.
 *
 * applyBlueprint builds a playable song from the user's seeds, with the same reversible erase
 * every layout uses. A seed is never cut: a card longer than its seed repeats it, a shorter one
 * keeps the whole seed and says so. Missing players are said, never filled in by guessing.
 */
import { newId } from '@core/domain/ids';
import { GROOVES } from '@core/domain/grooves';
import { blockFromGroove } from './blocks';
import { addSection, coverage, layout, newSong, placeBlock, resizeSection, setErased, addLane, type SectionSpan } from './song';
import { BAR, BEAT, GROOVE_PART, type Block, type Role, type Song, type TransitionKind } from './types';

export const BP_FORMAT = 'claude.wild-composer.collage-blueprint';
export const BP_VERSION = 1;
export const BP_MAX_SECTIONS = 64;
export const BP_MAX_BARS = 200;
export const BP_MAX_MARKS = 2000;

export type Player = 'melody' | 'harmony' | 'bass' | 'drums' | 'response';
export const BP_PLAYERS: Player[] = ['melody', 'harmony', 'bass', 'drums', 'response'];
export const PLAYER_NAMES: Record<Player, string> = { melody: '主旋律', harmony: '和聲', bass: '低音', drums: '鼓', response: '回應' };

/** on = the whole card, late = from the middle on, early = until the middle, off = rests. */
export type Presence = 'on' | 'late' | 'early' | 'off';
export const PRESENCE: Presence[] = ['on', 'late', 'early', 'off'];
export const PRESENCE_NAMES: Record<Presence, string> = { on: '在', late: '後半才來', early: '前半就走', off: '休息' };

/** 0 = A, 1 = A′, 2 = A″, null = a rest card. */
export type Letter = 0 | 1 | 2 | null;
export const LETTERS = ['A', 'A′', 'A″'];
export const letterName = (l: Letter) => (l === null ? '留白' : LETTERS[l]);

export const ENERGY_NAMES = ['很安靜', '安靜', '中間', '活躍', '很活躍'];
const ENERGY_GAIN = [0.75, 0.88, 1, 1.08, 1.15];

export const SEAM_KINDS: TransitionKind[] = ['direct', 'breath', 'fadein', 'fadeout', 'hush', 'fill', 'falseend', 'preview', 'reunion', 'bridge'];

export interface BpSection {
  id: string;
  name: string;
  bars: number;
  letter: Letter;
  who: Record<Player, Presence>;
  /** 0 … 4 (很安靜 … 很活躍). */
  energy: number;
  /** How this card hands over to the next one. */
  seam: TransitionKind;
}

export type MarkKind = 'section' | 'melody-in' | 'melody-out' | 'drums-in' | 'drums-out' | 'response' | 'theme' | 'climax' | 'quiet';
export const MARKS: Array<{ kind: MarkKind; name: string; key: string }> = [
  { kind: 'section', name: '新段落', key: 'Enter' },
  { kind: 'melody-in', name: '主旋律出現', key: 'M' },
  { kind: 'melody-out', name: '主旋律離開', key: 'N' },
  { kind: 'drums-in', name: '鼓進來', key: 'D' },
  { kind: 'drums-out', name: '鼓停了', key: 'S' },
  { kind: 'response', name: '有人回應', key: 'R' },
  { kind: 'theme', name: '主題回來', key: 'T' },
  { kind: 'climax', name: '高潮', key: 'C' },
  { kind: 'quiet', name: '安靜下來', key: 'Q' },
];
export const markName = (k: MarkKind) => MARKS.find((m) => m.kind === k)?.name ?? k;

export interface BpMark { id: string; at: number; kind: MarkKind }

export interface Blueprint {
  format: typeof BP_FORMAT;
  version: typeof BP_VERSION;
  id: string;
  name: string;
  /** The user's own words (what they observed, why they kept it). Never fetched or analysed. */
  note: string;
  origin: 'observed' | 'song' | 'blank';
  createdAt: number;
  updatedAt: number;
  /** Tempo used to turn observed seconds into bars (applying uses the seeds' own tempo). */
  tempoBpm: number;
  sections: BpSection[];
  /** The raw taps of an observation (seconds), kept so the cards can be re-made. */
  marks: BpMark[];
  /** Length of the observation in seconds. */
  seconds?: number;
}

const allOn = (): Record<Player, Presence> => ({ melody: 'on', harmony: 'on', bass: 'on', drums: 'off', response: 'off' });

export function newBpSection(init: Partial<BpSection> = {}): BpSection {
  return { id: newId('bps'), name: '段落', bars: 4, letter: 0, who: allOn(), energy: 2, seam: 'direct', ...init };
}

export function newBlueprint(name = '新的構圖', origin: Blueprint['origin'] = 'blank'): Blueprint {
  const now = Date.now();
  return { format: BP_FORMAT, version: BP_VERSION, id: newId('bp'), name, note: '', origin, createdAt: now, updatedAt: now, tempoBpm: 100, sections: [newBpSection({ name: '開頭' })], marks: [] };
}

export const blueprintBars = (bp: Blueprint) => bp.sections.reduce((n, x) => n + x.bars, 0);
export const blueprintLetters = (bp: Blueprint) => bp.sections.map((x) => letterName(x.letter)).join(' → ');

// ── from taps ──────────────────────────────────────────────────────────────

/** Turn an observation (taps in seconds) into section cards. Pure: same taps, same cards. */
export function fromMarks(marksIn: BpMark[], seconds: number, tempoBpm: number, name = '觀察到的構圖'): Blueprint {
  const bp = newBlueprint(name, 'observed');
  const bpm = Math.max(30, Math.min(300, tempoBpm || 100));
  const total = Math.max(1, seconds);
  const marks = [...marksIn].filter((m) => m.at >= 0 && m.at <= total).sort((a, b) => a.at - b.at);
  const barSec = 240 / bpm;
  // boundaries: start, every 新段落 (not glued to another one or to the ends), end
  const cuts = [0];
  for (const m of marks) if (m.kind === 'section' && m.at - cuts[cuts.length - 1] >= 1 && total - m.at >= 1) cuts.push(m.at);
  cuts.push(total);
  // who is in at a moment, following the in/out taps (before the first tap: the opposite of it)
  const firstOf = (a: MarkKind, b: MarkKind) => marks.find((m) => m.kind === a || m.kind === b)?.kind;
  const stateAt = (t: number, inK: MarkKind, outK: MarkKind, dflt: boolean) => {
    let on = dflt;
    for (const m of marks) { if (m.at > t) break; if (m.kind === inK) on = true; if (m.kind === outK) on = false; }
    return on;
  };
  const melDefault = firstOf('melody-in', 'melody-out') !== 'melody-in';
  const drumDefault = firstOf('drums-in', 'drums-out') === 'drums-out';
  // a tap within the first / last moments of a card counts as the card's edge (people tap late)
  const presence = (a: number, b: number, inK: MarkKind, outK: MarkKind, dflt: boolean): Presence => {
    const tol = Math.min(1.5, (b - a) * 0.15);
    const s = stateAt(a + tol, inK, outK, dflt);
    const e = stateAt(b - tol, inK, outK, dflt);
    return s === e ? (s ? 'on' : 'off') : e ? 'late' : 'early';
  };
  const sections: BpSection[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i];
    const b = cuts[i + 1];
    const inside = (k: MarkKind) => marks.filter((m) => m.kind === k && m.at >= a && m.at < b);
    const theme = inside('theme').length > 0;
    const climax = inside('climax').length > 0;
    const quiet = inside('quiet');
    const last = i === cuts.length - 2;
    const energy = climax ? 4 : quiet.length ? 1 : 2;
    const letter: Letter = i === 0 || theme ? 0 : climax ? 2 : 1;
    const name = i === 0 ? '開頭' : theme ? '主題回來' : climax ? '高潮' : quiet.length ? '安靜下來' : last ? '結尾' : `第 ${i + 1} 段`;
    // a 安靜下來 tap near the end of a card = the music stops just before the next card
    const seam: TransitionKind = !last && quiet.some((m) => m.at >= b - Math.max(1, (b - a) * 0.15)) ? 'hush' : 'direct';
    sections.push({
      id: newId('bps'), name, bars: Math.max(1, Math.min(64, Math.round((b - a) / barSec))), letter, energy, seam,
      who: {
        melody: presence(a, b, 'melody-in', 'melody-out', melDefault),
        harmony: 'on',
        bass: 'on',
        drums: presence(a, b, 'drums-in', 'drums-out', drumDefault),
        response: inside('response').length ? 'on' : 'off',
      },
    });
  }
  return { ...bp, tempoBpm: bpm, seconds: +total.toFixed(2), sections: clampSections(sections), marks: marks.slice(0, BP_MAX_MARKS).map((m) => ({ ...m, at: +m.at.toFixed(3) })) };
}

/** Keep a blueprint inside the song limits (cards and total bars). */
function clampSections(xs: BpSection[]): BpSection[] {
  const out: BpSection[] = [];
  let bars = 0;
  for (const x of xs.slice(0, BP_MAX_SECTIONS)) {
    if (bars + x.bars > BP_MAX_BARS) break;
    bars += x.bars;
    out.push(x);
  }
  return out;
}

// ── from one of the user's songs ───────────────────────────────────────────

const ROLE_GROUP: Record<Role, Player | null> = { melody: 'melody', harmony: 'harmony', bass: 'bass', drums: 'drums', response: 'response', other: 'harmony', unknown: 'harmony' };

/** The structure of a 04 song as cards (letters by which seed plays, in order of first use). */
export function fromSong(s: Song): Blueprint {
  const bp = newBlueprint(`${s.title} 的構圖`, 'song');
  const lay = layout(s);
  const letterOf = new Map<string, Letter>();
  const sections: BpSection[] = s.sections.map((sec, i) => {
    const sp = lay[i];
    const own = s.clips.filter((c) => c.sectionId === sec.id && c.partId !== GROOVE_PART);
    // the main seed: what the melody plays, or the first pitched clip
    const main = own.find((c) => s.lanes.find((l) => l.id === c.laneId)?.role === 'melody') ?? own[0];
    let letter: Letter = null;
    if (main) {
      if (!letterOf.has(main.blockId)) letterOf.set(main.blockId, Math.min(2, letterOf.size) as Letter);
      letter = letterOf.get(main.blockId)!;
    }
    const half = sp.start + Math.max(BEAT, Math.round((sp.end - sp.start) / 2 / BAR) * BAR || Math.round((sp.end - sp.start) / 2));
    const heard = (p: Player, a: number, b: number) => s.lanes.some((l) => ROLE_GROUP[l.role] === p && (() => { const c = coverage(s, l.id, a, b, lay); return c.present - c.erased > 0.05; })());
    const who = Object.fromEntries(BP_PLAYERS.map((p) => {
      const x = heard(p, sp.start, half);
      const y = heard(p, half, sp.end);
      return [p, x && y ? 'on' : y ? 'late' : x ? 'early' : 'off'];
    })) as Record<Player, Presence>;
    const count = BP_PLAYERS.filter((p) => who[p] !== 'off').length;
    const energy = Math.max(0, Math.min(4, [0, 1, 2, 2, 3, 4][count] + (sec.gain > 1.05 ? 1 : sec.gain < 0.9 ? -1 : 0)));
    const t = s.transitions.find((x) => x.afterSectionId === sec.id);
    return { id: newId('bps'), name: sec.title, bars: Math.max(1, Math.ceil(sec.lengthTicks / BAR)), letter, who, energy, seam: t?.kind ?? 'direct' };
  });
  return { ...bp, tempoBpm: s.tempoBpm, sections: clampSections(sections) };
}

// ── building a song from a blueprint and the user's seeds ──────────────────

export interface Applied { song: Song; notes: string[] }
export type SeamFn = (s: Song, afterId: string, kind: TransitionKind, beats: number) => Song | null;

export function applyBlueprint(bp: Blueprint, seeds: Block[], base: Partial<Song> = {}, seam?: SeamFn): Applied {
  const notes: string[] = [];
  let s = { ...newSong(base.title ?? bp.name, base.tempoBpm ?? seeds[0]?.tempoBpm ?? 100), ...base, sections: [], clips: [], transitions: [], lanes: base.lanes ?? [] } as Song;
  if (!seeds.length) return { song: s, notes: ['沒有素材'] };
  s.seedIds = seeds.map((b) => b.id);
  s.themeId = seeds[0].id;
  const seedFor = (l: number) => seeds[Math.min(l, seeds.length - 1)];
  if (bp.sections.some((x) => x.letter !== null && x.letter >= seeds.length)) notes.push(`只有 ${seeds.length} 段素材：${LETTERS.slice(seeds.length).join('、')} 用最後一段代替`);
  // 1. cards → sections with the seeds (never cut; longer cards repeat the seed)
  bp.sections.forEach((x, i) => {
    const want = Math.max(1, x.bars) * BAR;
    if (x.letter === null) {
      const r = addSection(s, { title: x.name, lengthTicks: want });
      s = r.song;
      return;
    }
    const b = seedFor(x.letter);
    const r = addSection(s, { title: x.name, lengthTicks: b.lengthTicks });
    s = placeBlock(r.song, b, r.sectionId, 0).song;
    if (want > b.lengthTicks) {
      s = resizeSection(s, r.sectionId, want, 'repeat');
      if (want % b.lengthTicks) notes.push(`第 ${i + 1} 段「${x.name}」：素材重複到 ${x.bars} 小節，最後一次只放前 ${Math.round(((want % b.lengthTicks) / BAR) * 10) / 10} 小節`);
    } else if (want < b.lengthTicks) {
      notes.push(`第 ${i + 1} 段「${x.name}」：保留素材完整的 ${Math.round((b.lengthTicks / BAR) * 10) / 10} 小節（構圖寫 ${x.bars} 小節），不裁切`);
    }
    s = { ...s, sections: s.sections.map((y) => (y.id === r.sectionId ? { ...y, gain: ENERGY_GAIN[Math.max(0, Math.min(4, x.energy))] } : y)) };
  });
  // 2. drums asked for but none in the seeds: the shared groove, only in those cards
  const wantsDrums = bp.sections.map((x) => x.letter !== null && x.who.drums !== 'off');
  if (wantsDrums.some(Boolean) && !s.lanes.some((l) => l.role === 'drums')) {
    const g = GROOVES.find((x) => x.id === 'velvet') ?? GROOVES[0];
    const gb = g ? blockFromGroove(g.id, 1, s.tempoBpm) : null;
    if (gb) {
      const r = addLane(s, 'drums');
      s = r.song;
      s.sections.forEach((sec, i) => {
        if (!wantsDrums[i]) return;
        for (let at = 0; at < sec.lengthTicks; at += gb.lengthTicks) s = placeBlock(s, gb, sec.id, at, { laneMap: { [GROOVE_PART]: r.laneId }, length: Math.min(gb.lengthTicks, sec.lengthTicks - at) }).song;
      });
      notes.push(`素材沒有鼓：鼓手用共用鼓點「${g.name}」`);
    }
  }
  const missing = BP_PLAYERS.filter((p) => bp.sections.some((x) => x.letter !== null && x.who[p] !== 'off') && !s.lanes.some((l) => ROLE_GROUP[l.role] === p));
  if (missing.length) notes.push(`素材裡沒有${missing.map((p) => PLAYER_NAMES[p]).join('、')}：那幾段就少了他們（不會自動補）`);
  // 3. who plays: the same reversible erase as the layouts
  const lay = layout(s);
  bp.sections.forEach((x, i) => { if (x.letter !== null) s = sculptCard(s, lay[i], x); });
  // 4. seams
  bp.sections.forEach((x, i) => {
    if (x.seam === 'direct' || i >= bp.sections.length - 1) return;
    const id = s.sections[i].id;
    const r = seam?.(s, id, x.seam, 2) ?? null;
    if (r) s = r;
    else notes.push(`第 ${i + 1} 個接縫做不到這種接法，維持直接接上`);
  });
  return { song: s, notes };
}

function sculptCard(s: Song, sp: SectionSpan, x: BpSection): Song {
  let song = s;
  const len = sp.end - sp.start;
  const half = sp.start + (Math.round(len / 2 / BAR) * BAR || Math.round(len / 2));
  for (const lane of song.lanes) {
    const p = ROLE_GROUP[lane.role];
    if (!p) continue;
    const w = x.who[p];
    if (w === 'off') song = setErased(song, [lane.id], sp.start, sp.end, true);
    if (w === 'late') song = setErased(song, [lane.id], sp.start, half, true);
    if (w === 'early') song = setErased(song, [lane.id], half, sp.end, true);
  }
  return song;
}

// ── files ──────────────────────────────────────────────────────────────────

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** Read a blueprint file: plain data only, every field checked, sizes limited. */
export function readBlueprint(text: string): { bp?: Blueprint; errors: string[] } {
  if (text.length > 2 * 1024 * 1024) return { errors: ['檔案太大（構圖檔最多 2 MB）'] };
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(text); } catch { return { errors: ['不是 JSON 檔'] }; }
  if (!raw || typeof raw !== 'object' || raw.format !== BP_FORMAT) return { errors: ['不是 04 的構圖檔'] };
  if (raw.version !== BP_VERSION) return { errors: [`不認得的構圖檔版本：${String(raw.version)}`] };
  if (!Array.isArray(raw.sections) || !raw.sections.length) return { errors: ['構圖裡沒有段落'] };
  if (raw.sections.length > BP_MAX_SECTIONS) return { errors: [`段落太多（最多 ${BP_MAX_SECTIONS} 段）`] };
  const errors: string[] = [];
  const sections: BpSection[] = (raw.sections as Array<Record<string, unknown>>).map((x, i) => {
    const who = (x?.who ?? {}) as Record<string, unknown>;
    const letter = x?.letter === null ? null : [0, 1, 2].includes(x?.letter as number) ? (x.letter as Letter) : (errors.push(`第 ${i + 1} 段的素材代號不合法`), 0 as Letter);
    const seam = SEAM_KINDS.includes(x?.seam as TransitionKind) ? (x.seam as TransitionKind) : 'direct';
    return {
      id: newId('bps'), name: str(x?.name, 40) || `第 ${i + 1} 段`, bars: Math.round(num(x?.bars, 1, 64, 4)), letter, energy: Math.round(num(x?.energy, 0, 4, 2)), seam,
      who: Object.fromEntries(BP_PLAYERS.map((p) => [p, PRESENCE.includes(who[p] as Presence) ? who[p] : 'off'])) as Record<Player, Presence>,
    };
  });
  if (sections.reduce((n, x) => n + x.bars, 0) > BP_MAX_BARS) errors.push(`太長了（最多 ${BP_MAX_BARS} 小節）`);
  if (errors.length) return { errors };
  const marks = Array.isArray(raw.marks) ? (raw.marks as Array<Record<string, unknown>>).slice(0, BP_MAX_MARKS).filter((m) => MARKS.some((k) => k.kind === m?.kind) && typeof m?.at === 'number' && Number.isFinite(m.at as number) && (m.at as number) >= 0).map((m) => ({ id: newId('mk'), at: m.at as number, kind: m.kind as MarkKind })) : [];
  const origin = ['observed', 'song', 'blank'].includes(raw.origin as string) ? (raw.origin as Blueprint['origin']) : 'blank';
  const now = Date.now();
  return {
    errors: [],
    bp: { format: BP_FORMAT, version: BP_VERSION, id: newId('bp'), name: str(raw.name, 60) || '匯入的構圖', note: str(raw.note, 500), origin, createdAt: now, updatedAt: now, tempoBpm: Math.round(num(raw.tempoBpm, 30, 300, 100)), sections, marks, ...(typeof raw.seconds === 'number' ? { seconds: num(raw.seconds, 0, 3600, 0) } : {}) },
  };
}

export const writeBlueprint = (bp: Blueprint) => JSON.stringify(bp, null, 2);
