/** The dialogue library (§20): hand-written pieces for several voices, as data. Ids are public (projects may point at them): never rename or remove one. */
import { grooveHits } from '@kit/ground';
import { line } from '@kit/line';
import { BAR, progression } from '@kit/theory';
import type { Ground, Lane } from '@kit/types';
import { soundById } from '@sound/library';
import type { ExchangeKind } from '../model/types';
import { ALONG } from './along';
import { CHASE } from './chase';
import type { Piece } from './check';
import { compNotes } from './comp';
import { FOUR_NOTES } from './four';
import { LOW } from './low';
import { TALK } from './talk';

export { FOUR_NOTES, type FourNotes, type Stage } from './four';
export { proves, type As, type Comp, type Link, type Piece } from './check';

export const KINDS: Array<{ id: ExchangeKind; name: string; about: string }> = [
  { id: 'answer', name: '問答', about: '一個人說完，另一個人才開口。回答可以把話說完，也可以讓它懸著。' },
  { id: 'imitate', name: '模仿', about: '把聽到的形狀或節奏再說一次，可以換高度、換方向，或只學長短。' },
  { id: 'contrary', name: '反向', about: '一個往上，另一個就往下。同時出聲，也分得出是兩個人。' },
  { id: 'parallel', name: '平行', about: '保持固定的距離一起走，像同一條旋律變寬了。' },
  { id: 'delay', name: '延遲', about: '同樣的音晚一點點再出現，和還沒說完的原句疊在一起。' },
  { id: 'canon', name: '輪唱', about: '後面的人照著前面的旋律唱，從頭到尾晚固定的時間。' },
  { id: 'counter', name: '主旋律與副旋律', about: '兩條不同的旋律同時走。主角停住的時候，另一條常常正在動。' },
  { id: 'bass', name: '和低音對話', about: '低音不只踩根音，也會接話、讓位，甚至自己唱主旋律。' },
  { id: 'rhythm', name: '和節奏對話', about: '用長短來回應：敲在同一點、敲在縫裡，或把節奏重說一次。' },
  { id: 'fill', name: '填空', about: '主角換氣的時候補幾個音，說完就讓開。' },
  { id: 'riff', name: 'Riff 與旋律', about: '一個短句一直重複，旋律想辦法和它相處。' },
  { id: 'solos', name: '輪流獨奏', about: '主角的位置傳來傳去，接手的人從前一位停下的地方開始。' },
  { id: 'drone', name: '長音與活動', about: '一個聲部留在原地，另一個聲部走遠了也有地方可以回去。' },
  { id: 'ending', name: '一起結尾', about: '所有人在同一刻停下。可以回到家，也可以停在門口。' },
];
const all: Piece[] = [...TALK, ...ALONG, ...CHASE, ...LOW];
/** Shown in the order of KINDS. */
export const EXCHANGES: Piece[] = KINDS.flatMap((k) => all.filter((x) => x.kind === k.id));
const byId = new Map([...EXCHANGES, FOUR_NOTES.piece].map((x) => [x.id, x]));
/** Also finds the piece of the opening tour ('four-notes'). */
export const exchangeById = (id: string): Piece | undefined => byId.get(id);

const inst = (id: string): Lane['inst'] => { const i = soundById(id); if (!i) throw new Error(`no sound ${id}`); return i; };
const SEAT: Record<string, number> = { melody: 0, answer: 0.28, harmony: -0.22, bass: 0 };
/**
 * A piece ready to play or to put on the canvas. `bed: false` leaves out the quiet chords; `only` keeps some voices (the tour's stages).
 * The chords go to ground.backing, so generators see them as surroundings, not as somebody speaking. Instruments are the library's own objects: copy before changing.
 */
export function voicesOf(x: Piece, o: { bed?: boolean; only?: string[] } = {}): { ground: Ground; voices: Lane[] } {
  const chords = progression(x.chords), len = chords.length ? chords[chords.length - 1].start + chords[chords.length - 1].dur : BAR;
  const voices = x.voices.filter((v) => !o.only || o.only.includes(v.id)).map((v): Lane => ({ id: v.id, name: v.name, role: v.role, inst: inst(v.sound), gain: v.gain ?? 1, pan: SEAT[v.role], notes: line(v.text, { feel: x.feel, id: `${x.id}-${v.id}-` }) }));
  const notes = o.bed === false ? [] : compNotes(x, chords, Math.max(...voices.flatMap((v) => v.notes.map((n) => n.t + n.d)), BAR)), used = x.voices.map((v) => v.sound), bed = (x.comp === 'hold' ? ['snd-warm-pad', 'snd-ensemble'] : x.comp === 'bossa' ? ['snd-tine-ep', 'snd-felt-piano'] : ['snd-felt-piano', 'snd-tine-ep']).find((s) => !used.includes(s))!;
  return {
    voices,
    ground: {
      id: `exchange-${x.id}`, title: x.name, bpm: x.bpm, len, feel: x.feel, key: { root: x.key.root, scale: [...x.key.scale] }, chords, chordsFrom: 'written', drums: x.groove ? grooveHits(x.groove, len) : [], melody: null, bass: null,
      backing: notes.length ? [{ id: 'bed', name: '和弦', role: 'harmony', inst: inst(bed), gain: bed === 'snd-warm-pad' || bed === 'snd-ensemble' ? 0.22 : 0.45, pan: -0.12, notes }] : [], from: { kind: 'song', key: x.id },
    },
  };
}
/** The four notes as they sound at one stage of the tour (0…4). */
export const fourAt = (stage: number) => voicesOf(FOUR_NOTES.piece, { only: FOUR_NOTES.stages[Math.min(Math.max(0, stage), FOUR_NOTES.stages.length - 1)].voices });
