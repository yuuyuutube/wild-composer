import { it } from 'vitest';
import { GENRES } from '/Users/yoyohuang/dev/yuuyuutube/wild-composer/claude/archive/lite/src/music/genres';
import { makeHarmony, makeMelodyA, makeMelodyB } from '/Users/yoyohuang/dev/yuuyuutube/wild-composer/claude/archive/lite/src/music/song';
import { chordAt, chordSymbol, noteName } from '/Users/yoyohuang/dev/yuuyuutube/wild-composer/claude/archive/lite/src/music/theory';
it.runIf(process.env.ONE)('one', () => {
  const [gid, hid, aid, bid, seed] = process.env.ONE!.split(',');
  const g = (GENRES as any)[gid]; const s = Number(seed);
  const h = makeHarmony(g, g.harmony.find((m: any) => m.id === hid), g.keys[s % g.keys.length], s);
  const a = makeMelodyA(g, g.melodyA.find((m: any) => m.id === aid), h, s);
  const show = (ns: any[]) => ns.map((n) => `${(n.t / 960).toFixed(2)}:${noteName(n.p)}(${n.p})/${n.d}[${chordSymbol(chordAt(h.chords, n.t), h.key)}]`).join(' ');
  console.log('A', show(a.notes));
  if (bid) console.log('B', show(makeMelodyB(g, g.melodyB.find((m: any) => m.id === bid), h, a, s).notes));
});
