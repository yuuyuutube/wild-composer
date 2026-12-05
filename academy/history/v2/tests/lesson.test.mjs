import test from 'node:test';
import assert from 'node:assert/strict';
import {chordEvents,contextEvents,seedEvents,seedSnapshot,hz,wavBytes} from '../src/music.mjs';
import {lesson,sources,glossary,experiments} from '../src/course.mjs';
import {LessonAudio} from '../src/audio.mjs';
test('A/B only changes E to E-flat; timing, dynamics and register otherwise identical',()=>{
 const a=chordEvents(),b=chordEvents('minor');assert.deepEqual(a.map(n=>({...n,pitch:0})),b.map(n=>({...n,pitch:0})));assert.deepEqual(a.map((n,i)=>b[i].pitch-n.pitch),[0,-1,0]);
});
test('context comparisons preserve every melody event, with one changed accompaniment pitch',()=>{
 const solo=contextEvents('solo'),a=contextEvents('major'),b=contextEvents('minor');assert.deepEqual(a.slice(3),solo);assert.deepEqual(b.slice(3),solo);assert.equal(a.filter((n,i)=>JSON.stringify(n)!==JSON.stringify(b[i])).length,1);assert.deepEqual(a[1],{...b[1],pitch:52});
});
test('seed changes exactly one pitch in bar one; remaining three bars are preserved',()=>{
 const a=seedEvents(),b=seedEvents('minor');assert.deepEqual(a.slice(3),b.slice(3));assert.equal(a.filter((n,i)=>JSON.stringify(n)!==JSON.stringify(b[i])).length,1);assert.equal(a.length,12);assert.equal(a[9].at,10);const s=JSON.parse(JSON.stringify(seedSnapshot('minor','保留陰影')));assert.deepEqual(s.events,b);assert.deepEqual(s.baseline,a);assert.equal(s.note,'保留陰影');assert.equal(s.lengthBeats,16);
});
test('twelve equal semitones double frequency; E and E-flat differ by one equal-temperament step',()=>{
 assert.equal(hz(69),440);assert.equal(hz(81),880);assert.ok(Math.abs(hz(64)/hz(63)-2**(1/12))<1e-12);
});
test('WAV export is valid mono PCM 16-bit, clamps extremes and encodes sample rate/length',()=>{
 const raw=wavBytes({length:5,sampleRate:44100,getChannelData:()=>new Float32Array([-2,-.5,0,.5,2])}),v=new DataView(raw);assert.equal(raw.byteLength,54);assert.equal(new TextDecoder().decode(raw.slice(0,4)),'RIFF');assert.equal(v.getUint32(4,true),46);assert.equal(v.getUint32(24,true),44100);assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(40,true),10);assert.equal(v.getInt16(44,true),-32767);assert.equal(v.getInt16(52,true),32767);
});
test('every page, glossary and experiment links to real lesson content and registered references',()=>{
 assert.equal(new Set(lesson.slides.map(s=>s.id)).size,lesson.slides.length);for(const s of lesson.slides){for(const ref of s.refs)assert.ok(sources.some(r=>r.id===ref));assert.ok(s.body.length>20);}for(const g of glossary)assert.ok(lesson.slides[g[3]]);for(const e of experiments)assert.ok(lesson.slides[e.slide]);
});
test('a stopped pending unlock cannot create voices or mark playback active later',async()=>{
 const a=new LessonAudio();let resolve;a.unlock=()=>new Promise(r=>resolve=r);const pending=a.play('test',chordEvents());a.stop();resolve();await pending;assert.equal(a.id,null);assert.equal(a.voices.length,0);
});
import {song,examples,pulse,chart,snapshot,bar} from '../src/song.mjs';
import {toolbox} from '../src/course.mjs';
import {studio} from '../src/studio.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const state={before:'B',first:'第一遍',reason:'回到原點',transfer:'試試',coda:'10',part:'lead',mask:'010',recipe:'0',prediction:''};
test('Before and After share a prompt and reference performance, independent of the edited result',()=>{
 assert.equal(lesson.slides[0].title,lesson.slides.at(-1).title);
 const e=examples({...state,mask:'101'});assert.deepEqual(e.before(),e.fullB());assert.deepEqual(e.after(),song('101'));
 const s=snapshot(state);assert.deepEqual(s.after.events,song('010'));assert.deepEqual(s.ending.events,song('10',{coda:true}));assert.equal(s.before.note,state.first);
});
test('identical four-bar repeat, only bar 5 keys E4 falls a semitone, including in three-bar cut',()=>{
 const a=song(),b=song('010');
 const relative=m=>a.filter(n=>n.measure===m).map(n=>({...n,measure:0,at:+(n.at-bar*m).toFixed(5)}));
 for(let i=0;i<4;i++)assert.deepEqual(relative(i),relative(i+4));
 const changed=a.findIndex((n,i)=>n.pitch!==b[i].pitch);
 assert.equal(a[changed].pitch,64);assert.equal(a[changed].track,'keys');assert.equal(a[changed].measure,4);
 a[changed].pitch--;assert.deepEqual(a,b);
 for(const part of ['lead','bass','drums']){const e=examples({...state,part});assert.deepEqual(e.focusA(),e.focusB());}
 assert.deepEqual(examples(state).lineB().map(n=>n.pitch),[62,63,60]);
});
test('all eight arrangements and four endings use only selected third changes',()=>{
 for(const coda of [true,false])for(let x=0;x<(coda?4:8);x++){
  const mask=x.toString(2).padStart(coda?2:3,'0'),a=song('000',{coda});
  for(const n of a)if(n.track==='keys'&&n.pitch===64&&chart(mask,coda)[n.measure]==='Cm')n.pitch--;
  assert.deepEqual(song(mask,{coda}),a);
 }
});
test('rhythm and instrument comparisons do not change each other or the pitches',()=>{
 const a=pulse('plain');assert.deepEqual(pulse('tone'),a.map(n=>({...n,tone:'wood'})));
 assert.deepEqual(pulse('rhythm'),a.map((n,i)=>({...n,at:[0,.75,2,2.75][Math.floor(i/3)]*(60/84)})));
});
test('each studio control and recipe resolves to playable events, private notes escaped',()=>{
 const e=examples(state);
 for(const s of lesson.slides)for(const i of toolbox.keys()){
  const html=studio(s.id,{...state,recipe:i,first:'<script>'},false)||'';
  assert.ok(!html.includes('<script>'));for(const [,id] of html.matchAll(/data-demo="([^"]+)"/g))assert.ok(e[id]().length,id);
 }
});
test('v1 archive is byte-for-byte intact',async()=>{
 const dir=new URL('../history/v1/',import.meta.url);
 for(const [file,hash] of Object.entries(JSON.parse(await readFile(new URL('SHA256.json',dir)))))assert.equal(createHash('sha256').update(await readFile(new URL(file,dir))).digest('hex'),hash,file);
});
test('imagination accompaniment omits only the one note the learner supplies',()=>{
 const e=examples(state),a=e.cutA(),blank=e.imagine();
 assert.equal(a.length-blank.length,1);
 assert.deepEqual(blank,a.filter(n=>!(n.measure===4&&n.track==='keys'&&n.pitch===64)));
});
