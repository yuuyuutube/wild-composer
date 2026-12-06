/**
 * WRF ⇄ the shared drum engine, for every Claude tool (01 / 02 groove companion, 03, 04).
 *
 *   rhythmFromWrf   a WRF file → a CustomRhythm the engine plays exactly (sound per WRF role,
 *                   or the exact core sound when the file carries our private hint)
 *   wrfFromGroove   what a groove setting plays now → a WRF document (a custom rhythm gives its
 *                   own WRF back unchanged; a preset is expanded with its current controls)
 *
 * The role → sound fallback is the 03 「紙鼓組」 kit, so a file from another track still sounds
 * like a drum kit; the rhythm data itself is never changed.
 */
import { expandSettings, grooveById, type CustomRhythm, type DrumVoice, type GrooveSettings, type Hit } from '../domain/grooves';
import { canonicalWrf, validateWrf, type WrfDoc, type WrfRole } from './wrf';

export const WRF_OWN_EXT = 'claude.wild-composer';

export const ROLE_SOUND: Record<WrfRole, DrumVoice> = {
  kick: 'kick', snare: 'snare', 'closed-hat': 'hatC', 'open-hat': 'hatO', clap: 'clap', rim: 'rim', 'low-tom': 'tomLow', 'high-tom': 'tomHigh',
  crash: 'crash', ride: 'ride', shaker: 'shaker', tambourine: 'tambourine', cowbell: 'cowbell', woodblock: 'woodHigh', 'hand-drum': 'conga', fx: 'triangle',
};

export const SOUND_ROLE: Record<DrumVoice, WrfRole> = {
  kick: 'kick', kickSoft: 'kick', chipKick: 'kick', taiko: 'kick',
  snare: 'snare', snareSoft: 'snare', brush: 'snare', chipSnare: 'snare',
  clap: 'clap', snap: 'clap', rim: 'rim',
  hatC: 'closed-hat', hatSoft: 'closed-hat', chipHat: 'closed-hat', hatO: 'open-hat',
  ride: 'ride', crash: 'crash', shaker: 'shaker', tambourine: 'tambourine', cowbell: 'cowbell',
  tomLow: 'low-tom', tomMid: 'low-tom', tomHigh: 'high-tom', conga: 'hand-drum', bongo: 'hand-drum',
  woodLow: 'woodblock', woodHigh: 'woodblock', clave: 'woodblock', knock: 'woodblock',
  guiro: 'fx', triangle: 'fx',
};

export const SOUND_NAMES: Record<DrumVoice, string> = {
  kick: '大鼓', kickSoft: '軟大鼓', chipKick: '方波大鼓', taiko: '太鼓',
  snare: '小鼓', snareSoft: '軟小鼓', brush: '刷子', clap: '拍手', rim: '鼓邊', chipSnare: '雜訊小鼓',
  hatC: '閉合鈸', hatO: '開放鈸', hatSoft: '軟鈸', chipHat: '雜訊鈸', ride: '叮叮鈸', shaker: '沙鈴',
  tomLow: '低筒鼓', conga: '康加鼓', woodLow: '低木魚', woodHigh: '高木魚', knock: '敲門聲',
  tomMid: '中筒鼓', tomHigh: '高筒鼓', cowbell: '牛鈴', tambourine: '鈴鼓', clave: '響棒', bongo: '邦哥鼓', snap: '彈指', crash: '碎音鈸', guiro: '刮瓜', triangle: '三角鐵',
};

export const isDrumVoice = (x: unknown): x is DrumVoice => typeof x === 'string' && Object.prototype.hasOwnProperty.call(SOUND_ROLE, x);

const ownOf = (e: Record<string, unknown> | undefined): Record<string, unknown> => {
  const o = e?.[WRF_OWN_EXT];
  return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
};

/** The core sound a WRF voice plays here. */
export function soundOfVoice(v: { role: WrfRole; extensions?: Record<string, unknown> }): DrumVoice {
  const s = ownOf(v.extensions).sound;
  return isDrumVoice(s) ? s : ROLE_SOUND[v.role];
}

/** A WRF document as a rhythm the engine plays exactly (voice gain × velocity; silent hits make no sound). */
export function rhythmFromWrf(doc: WrfDoc, source = ''): CustomRhythm {
  const voices = new Map(doc.voices.map((v) => [v.id, v]));
  const hits: Hit[] = [];
  for (const h of doc.hits) {
    const v = voices.get(h.voiceId);
    if (!v || h.velocity <= 0) continue;
    const vel = Math.max(0, Math.min(1, h.velocity * v.gain));
    if (vel <= 0) continue;
    hits.push({ tick: h.tick, voice: soundOfVoice(v), vel });
  }
  hits.sort((a, b) => a.tick - b.tick);
  return { title: doc.title || '我的節奏', lengthTicks: doc.lengthTicks, hits, wrf: doc, source };
}

/** Read a stored custom rhythm's WRF again (null if it is missing or no longer valid). */
export function wrfOfRhythm(r: CustomRhythm | null | undefined): WrfDoc | null {
  if (!r?.wrf) return null;
  const v = validateWrf(r.wrf);
  return v.ok ? v.doc : null;
}

/** What this groove setting plays, as a WRF document (null when there is nothing to play). */
export function wrfFromGroove(s: GrooveSettings, tempoBpm: number, id: string, title?: string): WrfDoc | null {
  const own = wrfOfRhythm(s.rhythm);
  if (own) return canonicalWrf(own);
  const exp = expandSettings(s);
  if (!exp) return null;
  const preset = grooveById(s.preset);
  const sounds = [...new Set(exp.hits.map((h) => h.voice))];
  const vid = (x: DrumVoice) => `v-${x}`;
  const voices = sounds.map((x) => {
    const role = SOUND_ROLE[x];
    return { id: vid(x), name: SOUND_NAMES[x], role, gain: 1, ...(ROLE_SOUND[role] !== x ? { extensions: { [WRF_OWN_EXT]: { sound: x } } } : {}) };
  });
  const hits = exp.hits
    .map((h, i) => ({ id: `h${i + 1}`, voiceId: vid(h.voice), tick: Math.round(h.tick), velocity: Math.round(Math.max(0, Math.min(1, h.vel)) * 1000) / 1000 }))
    .filter((h) => h.tick >= 0 && h.tick < exp.lengthTicks);
  return canonicalWrf({
    format: 'wild-rhythm', version: '0.1.0', kind: 'rhythm', id, title: title ?? preset?.name ?? '鼓點', ppq: 960, meter: [4, 4],
    tempoBpm: Math.max(20, Math.min(400, tempoBpm)), lengthTicks: exp.lengthTicks, voices, hits,
    extensions: { [WRF_OWN_EXT]: { groove: { preset: s.preset, variant: s.variant, swing: s.swing, density: s.density, dynamics: s.dynamics } } },
  });
}
