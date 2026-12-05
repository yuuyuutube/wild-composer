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
 assert.equal(new Set(lesson.slides.map(s=>s.id)).size,9);for(const s of lesson.slides){for(const ref of s.refs)assert.ok(sources.some(r=>r.id===ref));assert.ok(s.body.length>20);}for(const g of glossary)assert.ok(lesson.slides[g[3]]);for(const e of experiments)assert.ok(lesson.slides[e.slide]);
});
test('a stopped pending unlock cannot create voices or mark playback active later',async()=>{
 const a=new LessonAudio();let resolve;a.unlock=()=>new Promise(r=>resolve=r);const pending=a.play('test',chordEvents());a.stop();resolve();await pending;assert.equal(a.id,null);assert.equal(a.voices.length,0);
});
