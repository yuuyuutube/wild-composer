// A story scene without any screen: one character, their own way of playing, and four notes from you.
// Run: node ../kit/scripts/node.mjs scripts/story-demo.ts
import { MAJOR, progression, BAR, chordAt, degreeOf } from '@kit/theory';
import { line, spell } from '@kit/line';
import { readProfile } from '@kit/profile';
import type { Ground, Note } from '@kit/types';
import { PLAYERS } from '../src/model/players';
import { Session, type Answered } from '../src/model/session';

const chords = 'C | Am7 | F | G7 | C | Am7 | Dm7 G7 | C', key = { root: 0, scale: MAJOR };
const ground: Ground = { id: 'after-school', title: '放學後的音樂教室', bpm: 88, len: 8 * BAR, feel: 'straight', key, chords: progression(chords), chordsFrom: 'written', drums: [], melody: null, backing: [], bass: null, from: { kind: 'song' } };
const read = (ns: Note[]) => (ns.length ? spell(ns, (t) => { const c = chordAt(ground.chords, t); return { sym: c.sym, deg: (p) => degreeOf(c, p) }; }).split('\n').join('  ') : '（沒有聲音）');
const show = (title: string, z: Answered) => { console.log(`\n${title}`); if (z.note) console.log(`  ${z.note}`); z.takes.forEach((t, i) => { console.log(`  ${i + 1}. ${t.name}：${t.why}`); console.log(`     ${read(t.notes)}`); if (z.proof?.[i]) { const p = z.proof[i]; console.log(`     ${p.what} ${p.before} → ${p.after} ${p.unit}`); } }); };

// The story owns the character; 08 only needs the numbers of how they play.
const friend = readProfile({ ...PLAYERS.find((p) => p.id === 'storyteller')!, id: 'classmate', name: '同班同學', about: '話不多，但會把你說的話記住。', silence: 0.35, density: [2, 5], sounds: ['snd-nylon'], seed: 41 });
if (!friend.ok) throw new Error(friend.error);

let tick = 0; const session = Session.create({ ground, id: 'scene-1', title: '放學後', players: [friend.profile], clock: () => ++tick, voices: [{ id: 'you', name: '你', role: 'melody', player: null }, { id: 'friend', name: '同班同學', role: 'answer', player: 'classmate' }] });
const mine = line('G4:1 A4:1 C5:1 B4:1', { id: 'you' }); session.say(mine, { name: '你的四個音' });
console.log(`你彈了四個音\n  ${read(session.voice('you')!.notes)}`);

const heard = session.analyse(), p = heard.voices[0].phrases[0]; console.log(`\n${friend.profile.name}聽到的：${p.notes.length} 個音，${p.ending === 'open' ? '話還沒說完' : p.ending === 'closed' ? '說完了' : '不確定說完了沒'}（${p.why}）`);

const first = session.ask({ who: 'friend', range: { a: BAR, b: 4 * BAR }, n: 2 }); show(`${friend.profile.name}的回答`, first); session.accept(first.takes[0].id);
const fewer = session.order('less', { who: 'friend', range: { a: BAR, b: 4 * BAR } }); show('你說「少彈一點」', fewer); session.accept(fewer.takes[0].id);

const motif = session.recall({ kind: 'yours' }).items.at(-1)!, quoted = session.quote(motif.id, 'vary', { who: 'friend', range: { a: 4 * BAR, b: 8 * BAR } }); show(`${friend.profile.name}想起你的動機`, quoted); console.log(`     來源：${quoted.takes[0].from!.memory}「${motif.name}」`); session.accept(quoted.takes[0].id);

const kept = session.saveRound('文化祭要演的版本'), all = (x: Session) => JSON.stringify(x.project.voices.map((v) => [v.id, v.notes])), before = all(session);
session.accept(session.ask({ who: 'friend', range: { a: BAR, b: 4 * BAR }, reply: 'contrast', n: 1 }).takes[0].id); console.log('\n又試了另一種，改掉了原本的回答。');
const file = session.save(), later = Session.open(file, () => ++tick); if (!later.ok) throw new Error(later.error);
const back = later.session.restoreRound(kept.id); console.log(`存成檔案、重新打開、還原「${kept.name}」：${all(later.session) === before ? '每一個音都一樣' : '不一樣了'}${back.note ? `。${back.note}` : ''}`);
console.log(`檔案 ${(file.length / 1024).toFixed(0)} KB，記憶 ${later.session.project.memory.length} 筆，排練紀錄 ${later.session.project.rounds.length} 份，修復 ${later.fixed.length} 項`);
const empty = Session.create({ ground, clock: () => 0, voices: [{ id: 'friend', name: '同班同學', player: 'classmate' }], players: [friend.profile] }); console.log(`\n還沒有人說話就請同學回答：${empty.ask({ who: 'friend' }).note}`); console.log(`還沒有記憶就請同學引用：${empty.recall().note}`);
