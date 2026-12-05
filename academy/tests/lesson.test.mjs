import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chapters} from '../src/map.mjs';
import {lesson,types,sources,glossary,toolbox,sections} from '../src/course.mjs';
import {performances as music,beat,versions} from '../src/examples.mjs';
import {song} from '../src/song.mjs';
import {figure,esc} from '../src/studio.mjs';
import {LessonAudio} from '../src/audio.mjs';
const pages=lesson.slides,ids=new Set(pages.map(s=>s.id));
test('two teaching archives intact',async()=>{
 for(const v of ['v1','v2']){
 const dir=new URL('../history/'+v+'/',import.meta.url);
 for(const [file,hash] of Object.entries(JSON.parse(await readFile(new URL('SHA256.json',dir)))))assert.equal(createHash('sha256').update(await readFile(new URL(file,dir))).digest('hex'),hash,file);
 }
});
test('prerequisites are real and earlier, each planned unit has a principle, goal and treatment',()=>{
 const seen=new Set();
 for(const c of chapters)for(const u of c.units){
 assert.ok(u.method&&u.idea&&u.goal&&u.name);assert.ok(!seen.has(u.id));
 for(const k of u.needs)assert.ok(seen.has(k),u.id+' needs '+k);seen.add(u.id);
 }
 assert.equal(seen.size,55);
});
test('all page types, terms, recipes, references and graphics resolve',()=>{
 assert.equal(pages.length,ids.size);assert.deepEqual(new Set(pages.map(s=>s.type)),new Set(Object.keys(types)));
 for(const s of pages){
 assert.ok(sections[s.unit]&&s.body&&s.lead);
 s.refs.forEach(r=>assert.ok(sources[r]));
 if(s.fig){const html=figure(s.fig,'all');assert.ok(html.length>20,s.id);assert.doesNotMatch(html,/undefined|NaN|Infinity/);}
 if(s.type==='key')assert.ok(s.fig&&!s.plays);
 if(s.type==='lab')assert.ok(s.listen&&s.body.length>50);
 }
 for(const row of [...glossary,...toolbox])assert.ok(ids.has(row[3]));
 assert.equal(esc('<script>'),'&lt;script&gt;');
});
test('each playable example is reachable and contains finite, positive-duration events',()=>{
 const names=new Set([...pages.flatMap(s=>(s.plays||[]).map(x=>x[0])),...Object.keys(versions)]);
 assert.deepEqual(names,new Set(Object.keys(music)));
 for(const list of Object.values(music)){assert.ok(list.length);for(const n of list)assert.ok(n.hold>0&&n.at>=0&&Number.isFinite(n.pitch)&&n.gain>0);}
});
test('identical onset, hold, gain and pitch when changing instrument',()=>assert.deepEqual(music.wood,music.voice.map(n=>({...n,tone:'wood'}))));
test('melodic transfer keeps intervals, rhythm rewrite keeps pitches',()=>{
 assert.deepEqual(music.up,music.voice.map(n=>({...n,pitch:n.pitch+3})));
 assert.deepEqual(music.square,music.voice.map((n,i)=>({...n,at:i*beat,hold:.72*beat})));
});
test('timing lab keeps every drum and moves only notes 2 and 4',()=>{
 assert.deepEqual(music.early,music.even.map((n,i)=>[3,7].includes(i)?{...n,at:((i-1)/2-.25)*beat}:n));
});
test('teacher and student share the exact same two measures, bass always matches kick',()=>{
 assert.deepEqual(music.mix,song('000',{to:2}));
 assert.deepEqual(music.low.map(n=>n.at),music.mix.filter(n=>n.tone==='kick').map(n=>n.at));
 for(const [k,tracks] of [['mel',['lead']],['low',['bass']],['pair',['bass','drums']]])assert.deepEqual(music[k],music.mix.filter(n=>tracks.includes(n.track)));
});
test('nine-measure arrangement agrees with the diagram and preserves the first two layers',()=>{
 const layer=(m,t)=>music.build.filter(n=>n.measure===m&&n.track===t);
 for(let m=0;m<9;m++){
 assert.equal(!!layer(m,'drums').length,m>=4&&m<8);assert.equal(!!layer(m,'bass').length,m>=4);
 for(const t of ['lead','keys'])if(m<4){
 const rel=i=>layer(i,t).map(n=>({...n,at:+(n.at/beat-i*4).toFixed(4),measure:0}));
 assert.deepEqual(rel(m),rel(m+4));
 }
 }
});
test('application uses new melody, changes only bars three and four and specified layers',()=>{
 for(const k of ['space','quiet'])assert.deepEqual(music[k],music.all.filter(n=>n.measure<2||(k==='space'?n.track!=='keys':['keys','lead'].includes(n.track))));
 assert.notDeepEqual(music.all.filter(n=>n.track==='lead'&&n.measure===0).map(n=>n.pitch),music.voice.map(n=>n.pitch));
});
test('stop cancels pending asynchronous playback',async()=>{
 const a=new LessonAudio();let resolve;a.unlock=()=>new Promise(r=>resolve=r);const job=a.play('voice',music.voice);a.stop();resolve();await job;assert.equal(a.id,null);
});
