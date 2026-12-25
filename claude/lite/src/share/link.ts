/**
 * A finished piece as a web address. Nothing is stored anywhere: everything a friend needs is behind the #, which
 * browsers never send to the server.
 *
 * #p= is the usual, short form: the choices that made the piece. The friend's browser works the notes out again and
 * compares them with the check at the end, so it either plays exactly this piece or says that it cannot.
 * #n= carries the notes themselves. It is only used when the choices no longer lead to the same notes, for example for
 * a piece made with an earlier engine.
 *
 * Links live for ever in other people's chats. Never change what version 1 means: when the engine or a material changes,
 * keep the old one for old links or give the new one the next version. tests/fixtures/links.json holds links that must
 * keep opening.
 */
import { LIB, SCENES } from '../music/lib';
import { STEPS, type H, type Mat, type N, type SceneId, type SectionMusic, type Step } from '../music/types';
import { BACKUP_FORMAT, BACKUP_VERSION, readLiteBackup } from '../export/exports';
import { complete, newPiece, pool, render, type Picks, type Piece } from '../state/piece';

export const LINK_VERSION = '1';
const LONG_VERSION = '1';
const MAX_TITLE = 80, MAX_LINK = 40_000, MAX_UNPACKED = 4 * 1024 * 1024;

export type Opened = { ok: true; piece: Piece } | { ok: false; why: 'broken' | 'newer' };

// ── small tools ───────────────────────────────────────────────────────────

const toB64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** FNV-1a. It finds accidents (a link cut short, a changed engine); it is not a signature. */
const hash = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ (s.charCodeAt(i) & 255), 0x01000193); h = Math.imul(h ^ (s.charCodeAt(i) >> 8), 0x01000193); } return (h >>> 0).toString(36); };
const clip = (t: string) => [...t.trim()].slice(0, MAX_TITLE).join('');

/** Everything that can be heard, in a fixed order, so two pieces are equal exactly when this text is. */
export const heard = (p: Pick<Piece, 'bpm' | 'key' | 'music'>): string => JSON.stringify([p.bpm, p.key.root, p.key.scale, (p.music ?? []).map((s) => [
  s.name, s.gain, s.fade ?? null, s.chords.map((c) => [c.sym, c.root, c.bass, c.ints, c.start, c.dur]),
  s.parts.map((x) => [x.lane, x.role, x.patch, x.name, x.gain, x.pan, x.notes.map((n) => [n.t, n.d, n.p, n.v, n.c ?? null])]), s.drums.map((h) => [h.t, h.s, h.v]),
])]);
export const samePiece = (a: Piece, b: Piece) => clip(a.title) === clip(b.title) && a.scene === b.scene && heard(a) === heard(b);

// ── short: the choices ────────────────────────────────────────────────────

/** Ids look like "bs-c-walk"; the scene and the step are known from the place in the link. */
const tail = (id: string) => id.slice(id.lastIndexOf('-') + 1);
const matBy = (scene: SceneId, step: Step, t: string) => (LIB[scene][step] as Mat[]).find((m) => tail(m.id) === t)?.id;
const again = (scene: SceneId, seed: number, shift: number, picks: Picks): Piece => render({ ...newPiece(scene, seed), shift, picks });

/** null when the choices would not give these notes again. */
export function shortCode(p: Piece): string | null {
  if (!complete(p) || !p.music) return null;
  try {
    if (heard(again(p.scene, p.seed, p.shift, p.picks)) !== heard(p)) return null;
  } catch { return null; }
  const body = [LINK_VERSION, p.scene, p.seed.toString(36), (p.shift + 12).toString(36), ...STEPS.map((s) => tail(p.picks[s]!)), toB64(new TextEncoder().encode(clip(p.title)))].join('.');
  // the check comes last: an address that ends in a dot or a dash loses it in some chats
  return `p=${body}.${hash(body + heard(p))}`;
}
function openShort(code: string): Opened {
  const f = code.split('.');
  if (/^\d+$/.test(f[0]) && Number(f[0]) > Number(LINK_VERSION)) return { ok: false, why: 'newer' };
  const no: Opened = { ok: false, why: 'broken' };
  if (f.length !== 12 || f[0] !== LINK_VERSION || !/^[0-9a-z]{1,7}$/.test(f[2]) || !/^[0-9a-o]$/.test(f[3])) return no;
  const scene = SCENES.find((s) => s === f[1]), seed = parseInt(f[2], 36), shift = parseInt(f[3], 36) - 12;
  if (!scene || seed > 0xffffffff) return no;
  const picks: Picks = {};
  for (const [i, s] of STEPS.entries()) { const id = matBy(scene, s, f[4 + i]); if (!id) return no; picks[s] = id; }
  try {
    const p = again(scene, seed, shift, picks);
    if (!pool(p, 'rhythm').some((m) => m.id === picks.rhythm) || hash(f.slice(0, 11).join('.') + heard(p)) !== f[11]) return no;
    return { ok: true, piece: { ...p, title: clip(new TextDecoder('utf-8', { fatal: true }).decode(fromB64(f[10]))) } };
  } catch { return no; }
}

// ── long: the notes ───────────────────────────────────────────────────────

const pipe = async (b: Uint8Array, by: CompressionStream | DecompressionStream, max = Infinity): Promise<Uint8Array> => {
  const r = new Blob([b as BlobPart]).stream().pipeThrough(by as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>).getReader(), out: Uint8Array[] = [];
  let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { void r.cancel(); throw new Error('too big'); } out.push(value); }
  const all = new Uint8Array(n); let at = 0; for (const x of out) { all.set(x, at); at += x.length; }
  return all;
};
type Cols = [number[], number[], number[], number[], Array<[number, N['c']]>];
/** Verses repeat whole parts, so each different one is written once, column by column. */
export async function longCode(p: Piece): Promise<string> {
  const table: unknown[] = [], known = new Map<string, number>();
  const once = (x: unknown) => { const k = JSON.stringify(x); let i = known.get(k); if (i === undefined) { i = table.length; known.set(k, i); table.push(x); } return i; };
  const cols = (l: N[]): Cols => [l.map((n, i) => n.t - (i ? l[i - 1].t : 0)), l.map((n) => n.d), l.map((n) => n.p), l.map((n) => n.v), l.flatMap((n, i) => (n.c ? [[i, n.c] as [number, N['c']]] : []))];
  const music = p.music!.map((s) => [s.name, s.gain, s.fade ?? null, once(s.chords.map((c) => [c.sym, c.root, c.bass, c.ints, c.start, c.dur])), s.parts.map((x) => [once([x.lane, x.role, x.patch, x.name, x.gain, x.pan]), once(cols(x.notes))]), once([s.drums.map((h) => h.t), s.drums.map((h) => h.s), s.drums.map((h) => h.v)])]);
  const text = JSON.stringify([p.engine, clip(p.title), p.scene, p.seed, p.shift, p.bpm, p.key, STEPS.map((s) => p.picks[s]), table, music]);
  // zlib carries its own check. The last letter keeps a dash from ending the address.
  return `n=${LONG_VERSION}.${toB64(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate')))}.z`;
}
/* eslint-disable @typescript-eslint/no-explicit-any */
async function openLong(code: string): Promise<Opened> {
  const f = code.split('.');
  if (/^\d+$/.test(f[0]) && Number(f[0]) > Number(LONG_VERSION)) return { ok: false, why: 'newer' };
  const no: Opened = { ok: false, why: 'broken' };
  if (f.length !== 3 || f[0] !== LONG_VERSION || f[2] !== 'z') return no;
  try {
    const [engine, title, scene, seed, shift, bpm, key, picks, table, music] = JSON.parse(new TextDecoder().decode(await pipe(fromB64(f[1]), new DecompressionStream('deflate'), MAX_UNPACKED))) as any[];
    const notes = ([t, d, h, v, c]: Cols): N[] => { let at = 0; const bend = new Map(c); return t.map((x, i) => ({ t: (at += x), d: d[i], p: h[i], v: v[i], ...(bend.has(i) ? { c: bend.get(i) } : {}) })); };
    const sections: SectionMusic[] = music.map(([name, gain, fade, ch, parts, dr]: any[]) => ({
      name, gain, ...(fade === null ? {} : { fade }), chords: table[ch].map(([sym, root, bass, ints, start, dur]: any[]) => ({ sym, root, bass, ints, start, dur })),
      parts: parts.map(([m, n]: number[]) => { const [lane, role, patch, nm, g, pan] = table[m]; return { lane, role, patch, name: nm, gain: g, pan, notes: notes(table[n]) }; }),
      drums: table[dr][0].map((t: number, i: number): H => ({ t, s: table[dr][1][i], v: table[dr][2][i] })),
    }));
    const now = Date.now();
    // the same door as a backup file: every value is checked there before it is used
    const r = readLiteBackup(JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, pieces: [{ format: 'claude-lite.piece', schema: 2, engine, id: 'link', title, createdAt: now, updatedAt: now, scene, shift, seed, bpm, key, picks: Object.fromEntries(STEPS.map((s, i) => [s, picks[i]])), decks: {}, music: sections }] }));
    return r.ok ? { ok: true, piece: r.pieces[0] } : no;
  } catch { return no; }
}

// ── the address ───────────────────────────────────────────────────────────

export const isShare = (h: string) => /^#[pn]=/.test(h);
export async function openCode(h: string): Promise<Opened> {
  if (h.length > MAX_LINK) return { ok: false, why: 'broken' };
  return h.startsWith('#p=') ? openShort(h.slice(3)) : openLong(h.slice(3));
}
/** Each place has its own page (scripts/places.mjs), because chats show the picture of the page and never see the #. */
export const siteOf = (href: string) => { const u = new URL('.', href); u.search = u.hash = ''; return u.href.replace(new RegExp(`/(${SCENES.join('|')})/$`), '/'); };
export async function linkOf(p: Piece, href: string): Promise<string> { return `${siteOf(href)}${p.scene}/#${shortCode(p) ?? (await longCode(p))}`; }
