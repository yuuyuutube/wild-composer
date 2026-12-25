/** A MIDI keyboard, when the browser has one to offer. Asked for only when you press the button. */
import { store } from './store';
type Input = { onmidimessage: ((e: { data: Uint8Array | null }) => void) | null; name?: string | null };
type Access = { inputs: Map<string, Input>; onstatechange: (() => void) | null };
export const midi = { can: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator, on: false, names: [] as string[] };
const down = new Set<number>(), late = new Set<number>(); let pedal = false;
const up = (p: number) => { if (pedal) late.add(p); else store.release(p); };
export function message(d: ArrayLike<number>) { const k = d[0] & 0xf0, p = d[1], v = d[2] ?? 0; if (k === 0x90 && v > 0) { late.delete(p); down.add(p); store.press(p, Math.max(0.08, v / 127)); } else if (k === 0x80 || k === 0x90) { if (down.delete(p)) up(p); } else if (k === 0xb0 && p === 64) { pedal = v >= 64; if (!pedal) { late.forEach((x) => { if (!down.has(x)) store.release(x); }); late.clear(); } } else if (k === 0xb0 && (p === 120 || p === 123)) { down.clear(); late.clear(); store.letGo(); } }
export async function connect() {
  try { const a = await (navigator as unknown as { requestMIDIAccess(): Promise<Access> }).requestMIDIAccess(), wire = () => { midi.names = [...a.inputs.values()].map((x) => { x.onmidimessage = (e) => { if (e.data) message(e.data); }; return x.name ?? 'MIDI'; }); store.emit(); }; wire(); a.onstatechange = wire; midi.on = true; await store.band.wake(); store.say(midi.names.length ? `接上${midi.names[0]}了` : '準備好了，插上 MIDI 鍵盤就能彈'); } catch { store.say('這次沒有接上 MIDI，畫面上的琴鍵和電腦鍵盤一樣能彈'); } store.emit();
}
