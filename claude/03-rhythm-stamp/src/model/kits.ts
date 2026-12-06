/**
 * The 4×4 pads: 16 playable sounds (not 16 time steps). Every pad carries a WRF role, so a
 * rhythm made here means the same thing in any tool; the sound is the shared core's
 * synthesized drum kit (original synthesis, no samples — see core audio/drums.ts).
 */
import type { DrumVoice } from '@core/domain/grooves';
import type { WrfRole } from '../contracts/wrf';
import type { PadVoice, Pattern } from './types';
import { ROLE_SOUND } from '@core/storage/wrfBridge';

/** Pad order, row by row (top-left = pad 0). Keys: 1234 / QWER / ASDF / ZXCV. */
export const PAD_ROLES: WrfRole[] = [
  'kick', 'snare', 'closed-hat', 'open-hat',
  'clap', 'rim', 'low-tom', 'high-tom',
  'crash', 'ride', 'shaker', 'tambourine',
  'cowbell', 'woodblock', 'hand-drum', 'fx',
];
const KEY_NAMES: Record<string, string> = { Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Backslash: '\\' };
/** A KeyboardEvent.code as printed on the key. */
export const keyName = (code: string): string => KEY_NAMES[code] ?? code.replace(/^(Key|Digit|Numpad)/, '');
export const PAD_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyZ', 'KeyX', 'KeyC', 'KeyV'];
export const PAD_KEYS = ['1', '2', '3', '4', 'Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];

export const ROLE_NAMES: Record<WrfRole, string> = {
  kick: '大鼓', snare: '小鼓', 'closed-hat': '閉合鈸', 'open-hat': '開放鈸', clap: '拍手', rim: '鼓邊',
  'low-tom': '低筒鼓', 'high-tom': '高筒鼓', crash: '碎音鈸', ride: '叮叮鈸', shaker: '沙鈴', tambourine: '鈴鼓',
  cowbell: '牛鈴', woodblock: '木魚', 'hand-drum': '手鼓', fx: '特殊聲',
};

/** Ink colours (screen-print inks). Shape always carries the role too: colour is never the only cue. */
export const ROLE_INK: Record<WrfRole, string> = {
  kick: '#2c4fa3', 'low-tom': '#3f78c4', 'high-tom': '#5b97d6',
  snare: '#e0443a', clap: '#ee6f8f', rim: '#b23a5d',
  'closed-hat': '#d9a400', 'open-hat': '#e9b92c', crash: '#c98a12', ride: '#a7861f',
  shaker: '#2f9a6c', tambourine: '#52ae73', 'hand-drum': '#e07a2f', cowbell: '#c8642a', woodblock: '#8a5a3c',
  fx: '#7b55b5',
};

export type Shape = 'disc' | 'square' | 'tri' | 'triOpen' | 'diamond' | 'bar' | 'half' | 'halfSmall' | 'burst' | 'ring' | 'dots' | 'ringDots' | 'trap' | 'block' | 'hex' | 'zig';
export const ROLE_SHAPE: Record<WrfRole, Shape> = {
  kick: 'disc', snare: 'square', 'closed-hat': 'tri', 'open-hat': 'triOpen', clap: 'diamond', rim: 'bar',
  'low-tom': 'half', 'high-tom': 'halfSmall', crash: 'burst', ride: 'ring', shaker: 'dots', tambourine: 'ringDots',
  cowbell: 'trap', woodblock: 'block', 'hand-drum': 'hex', fx: 'zig',
};

export interface Kit {
  id: string;
  name: string;
  /** What it sounds like, in a few plain words. */
  feel: string;
  sounds: Record<WrfRole, DrumVoice>;
}

export const KITS: Kit[] = [
  {
    id: 'paper', name: '紙鼓組', feel: '乾淨清楚的標準鼓組',
    sounds: { ...ROLE_SOUND },
  },
  {
    id: 'felt', name: '毛氈', feel: '柔軟悶悶的，適合安靜的歌',
    sounds: { kick: 'kickSoft', snare: 'snareSoft', 'closed-hat': 'hatSoft', 'open-hat': 'hatO', clap: 'snap', rim: 'rim', 'low-tom': 'tomLow', 'high-tom': 'tomMid', crash: 'crash', ride: 'ride', shaker: 'shaker', tambourine: 'tambourine', cowbell: 'cowbell', woodblock: 'woodLow', 'hand-drum': 'bongo', fx: 'triangle' },
  },
  {
    id: 'arcade', name: '電玩', feel: '方波和雜訊，像老遊戲機',
    sounds: { kick: 'chipKick', snare: 'chipSnare', 'closed-hat': 'chipHat', 'open-hat': 'hatO', clap: 'clap', rim: 'rim', 'low-tom': 'tomLow', 'high-tom': 'tomHigh', crash: 'crash', ride: 'ride', shaker: 'shaker', tambourine: 'tambourine', cowbell: 'cowbell', woodblock: 'clave', 'hand-drum': 'conga', fx: 'guiro' },
  },
  {
    id: 'earth', name: '大地', feel: '厚重的手鼓與木頭',
    sounds: { kick: 'taiko', snare: 'snareSoft', 'closed-hat': 'hatSoft', 'open-hat': 'hatO', clap: 'clap', rim: 'clave', 'low-tom': 'tomLow', 'high-tom': 'tomHigh', crash: 'crash', ride: 'ride', shaker: 'shaker', tambourine: 'tambourine', cowbell: 'cowbell', woodblock: 'woodHigh', 'hand-drum': 'conga', fx: 'knock' },
  },
];
export const kitById = (id: string): Kit => KITS.find((k) => k.id === id) ?? KITS[0];

/** Every core sound, grouped for the 「換聲音」 picker. */
export const SOUND_GROUPS: Array<{ name: string; sounds: DrumVoice[] }> = [
  { name: '低鼓', sounds: ['kick', 'kickSoft', 'chipKick', 'taiko'] },
  { name: '小鼓與拍手', sounds: ['snare', 'snareSoft', 'brush', 'chipSnare', 'clap', 'snap', 'rim'] },
  { name: '鈸', sounds: ['hatC', 'hatSoft', 'chipHat', 'hatO', 'ride', 'crash'] },
  { name: '筒鼓與手鼓', sounds: ['tomLow', 'tomMid', 'tomHigh', 'conga', 'bongo'] },
  { name: '小打擊', sounds: ['shaker', 'tambourine', 'cowbell', 'triangle', 'guiro'] },
  { name: '木頭', sounds: ['woodLow', 'woodHigh', 'clave', 'knock'] },
];

export { SOUND_NAMES, SOUND_ROLE } from '@core/storage/wrfBridge';

/** The local fallback sound for each WRF role (used for another track's file). */
export const ROLE_FALLBACK: Record<WrfRole, DrumVoice> = ROLE_SOUND;

/** The 16 pad voices of a kit. Ids are stable per role so patterns survive a kit change. */
export function kitVoices(kitId: string): PadVoice[] {
  const kit = kitById(kitId);
  return PAD_ROLES.map((role, pad) => ({
    id: `p-${role}`,
    name: ROLE_NAMES[role],
    role,
    sound: kit.sounds[role],
    gain: role === 'crash' || role === 'ride' ? 0.7 : role === 'closed-hat' || role === 'shaker' ? 0.75 : 0.85,
    mute: false,
    solo: false,
    pad,
  }));
}

/** Change kit: every pad that still plays its old kit sound takes the new kit's sound (a sound the person picked by hand stays). */
export function applyKit(voices: PadVoice[], fromKit: string, toKit: string): PadVoice[] {
  const a = kitById(fromKit), b = kitById(toKit);
  return voices.map((v) => (v.pad >= 0 && v.sound === a.sounds[v.role] ? { ...v, sound: b.sounds[v.role] } : v));
}

export const audibleVoices = (voices: PadVoice[]): Set<string> => {
  const solo = voices.some((v) => v.solo);
  return new Set(voices.filter((v) => !v.mute && (!solo || v.solo)).map((v) => v.id));
};

/** Voices a pattern uses, in pad order (extras last). */
export const rowOrderUsed = (voices: PadVoice[], p: Pattern): PadVoice[] => {
  const used = new Set(p.hits.map((h) => h.voiceId));
  return voices.filter((v) => used.has(v.id)).sort((a, b) => (a.pad < 0 ? 99 : a.pad) - (b.pad < 0 ? 99 : b.pad));
};
