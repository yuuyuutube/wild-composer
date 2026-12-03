import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import * as S from '../state.mjs';import {generate,preview,musicalKey,song,duration,selection,C,BAR} from '../composer.mjs';import {renderCollage} from '../../codex/04-music-collage/render.mjs';import {validateAsset} from '../../codex/src/validation.mjs';import {poster} from '../art.mjs';
const schema=JSON.parse(await readFile(new URL('../../codex/contracts/wmf-melody-v0.1.schema.json',import.meta.url)));
const music=a=>a.notes.map(n=>[n.startTick,n.durationTicks,n.pitch,n.velocity,n.pitchCurve]);
function guided(seed=713,mood=0){let p=S.prepare(S.create(seed));for(let i=0;i<6;i++)p=S.adopt(p,p.batch[i===0?mood:i%3]);return p;}

test('all three moods traverse all six decisions, each candidate is complete playable core data',()=>{
 for(let mood=0;mood<3;mood++){let p=S.prepare(S.create(100+mood));for(let step=0;step<6;step++){
  assert.equal(p.batch.length,3);assert.equal(new Set(p.batch.map(musicalKey)).size,3);
  for(const c of p.batch){const project=preview(p,c);C.validateProject(project,schema);assert.equal(project.tempoBpm,(step===0?c.data.asset:selection(p,0).asset).tempoBpm);}
  p=S.adopt(p,p.batch[step===0?mood:step%3]);S.validate(p,schema);
 }assert.equal(p.finished,true);assert.equal(C.length(song(p)),32*BAR);assert.ok(duration(song(p))>=80&&duration(song(p))<=120);}
});
test('seeded cards reproduce actual musical content; identities do not collapse between rounds',()=>{
 let p=S.prepare(S.create(412));for(let step=0;step<6;step++){const a=generate(p),b=generate(p);assert.deepEqual(a.map(musicalKey),b.map(musicalKey));const rerolled=S.reroll(p);assert.ok(rerolled.batch.every(c=>!p.batch.some(old=>old.id===c.id)));assert.notDeepEqual(rerolled.batch.map(musicalKey),p.batch.map(musicalKey));p=S.adopt(p,p.batch[step%3]);}
});
test('new phrase and harmony-aware variation never change adopted theme or drum source',()=>{
 let p=S.prepare(S.create(99));for(let i=0;i<3;i++)p=S.adopt(p,p.batch[i%3]);const before=structuredClone(p),original=music(selection(p,2).asset),rhythm=structuredClone(selection(p,1).rhythm);
 for(let round=0;round<8;round++){p=S.reroll(p);for(const c of p.batch){const project=preview(p,c),plan=C.renderPlan(project),a=plan.notes.filter(e=>e.note.startTick<4*BAR&&project.tracks.find(t=>t.id===e.note.trackId).role==='melody');assert.equal(a.length,original.length);}}
 assert.deepEqual(selection(p,2).asset,before.choices[2].data.asset);assert.deepEqual(selection(p,1).rhythm,rhythm);
});
test('upstream reselection forks only dependent material and leaves full original intact',()=>{
 const original=guided(),copy=JSON.stringify(original);let p=S.back(original,1),harmony=structuredClone(p.choices[0]);p=S.adopt(p,p.batch.find(c=>c.id!==p.choices[1].id));assert.notEqual(p.id,original.id);assert.equal(p.parentId,original.id);assert.deepEqual(p.choices[0],harmony);assert.ok(p.choices.slice(2).every(c=>c===null));assert.equal(JSON.stringify(original),copy);S.validate(p,schema);
});
test('reconfirming the exact adopted card retains downstream decisions and original identity',()=>{
 const original=guided();const back=S.back(original,0),next=S.adopt(back,back.choices[0]);assert.equal(next.id,original.id);assert.deepEqual(next.choices,original.choices);assert.equal(next.finished,true);
});
test('pinned card survives rerolls and remains adoptable; quotas and stale cards are explicit',()=>{
 let p=S.prepare(S.create(3)),held=p.batch[0],stale=p.batch[1];p=S.pin(p,held);p=S.reroll(p);assert.deepEqual(p.pins[0][0],held);assert.throws(()=>S.adopt(p,stale));p=S.adopt(p,held);assert.equal(p.choices[0].id,held.id);let q=S.prepare(S.create(4));q=S.pin(q,q.batch[0]);q=S.pin(q,q.batch[1]);assert.throws(()=>S.pin(q,q.batch[2]));assert.equal(S.pin(q,q.batch[0]).pins[0].length,1);
});
test('saved concrete music reopens exactly, restored file receives another project identity',()=>{
 const p=guided(54,2),raw=JSON.stringify(p),restored=S.parse(raw,schema);assert.notEqual(restored.id,p.id);assert.equal(restored.parentId,p.id);assert.deepEqual(restored.choices,p.choices);assert.deepEqual(S.prepare(p),p);
});
test('invalid order, huge structures, unsupported contracts and invalid phrase boundaries rejected',()=>{
 const p=guided();for(const mutate of [q=>q.step=9,q=>q.choices[2].seed='invalid',q=>q.choices[0]=null,q=>q.choices[1].data.rhythm.hits[0].tick=-1,q=>q.choices[2].data.asset.notes[0].durationTicks=999999,q=>q.choices[4].data.project.clips[0].revisionId='missing',q=>q.pins[1]=Array(3).fill(q.choices[1]),q=>q.batchStep=200,q=>q.rounds[0]=-1]){const q=structuredClone(p);mutate(q);assert.throws(()=>S.validate(q,schema));}assert.throws(()=>S.back(S.create(),2));assert.throws(()=>S.parse('x'.repeat(32*1024*1024+1),schema));
});
test('32-bar form genuinely develops: clear voices, repeated theme, secondary theme and breathing space',()=>{
 const p=guided(712,1),story=selection(p,4).project,plan=C.renderPlan(story);assert.equal(story.sections.length,8);assert.ok(story.tracks.some(t=>t.role==='melody'));assert.ok(story.tracks.some(t=>t.role==='harmony'));assert.ok(story.tracks.some(t=>t.role==='bass'));assert.ok(story.tracks.some(t=>t.role==='rhythm'));assert.ok(plan.drums.length);assert.equal(plan.notes.filter(e=>e.note.startTick<4*BAR&&story.tracks.find(t=>t.id===e.note.trackId).role==='melody').length,0);assert.ok(story.transitions.some(t=>t.operation==='hush'));const used=story.clips.filter(c=>story.tracks.find(t=>t.id===c.trackId).role==='melody'&&!c.muted).map(c=>c.revisionId);assert.ok(new Set(used).size>=2);
});
test('endings keep all prior seven sections exact; landing and fade are actual notes and envelopes',()=>{
 const p=guided(76,2),back=S.back(p,5),source=selection(p,4).project,choices=generate(back);for(const c of choices){const project=c.data.project;C.validateProject(project,schema);assert.deepEqual(project.sections.slice(0,-1),source.sections.slice(0,-1));assert.deepEqual(project.clips.filter(c=>c.sectionId!==source.sections.at(-1).id),source.clips.filter(c=>c.sectionId!==source.sections.at(-1).id));}
 assert.ok(C.renderPlan(choices[1].data.project).fades.length);assert.ok(choices[0].data.project.assets.length>source.assets.length);
});
test('shared cores produce audible un-clipped sound for full song and all three endings',()=>{
 const p=guided(712,1),project=song(p),audio=renderCollage(project,{rate:11025});assert.ok(audio.peak>.005&&audio.peak<.99);assert.ok(audio.rms>0);assert.ok(audio.samples.every(Number.isFinite));assert.ok(Math.abs(audio.musicDuration-duration(project))<1e-9);assert.ok(audio.duration>=audio.musicDuration);
 const back=S.back(p,5),waveforms=generate(back).map(c=>renderCollage(c.data.project,{rate:11025,startTick:30*BAR,endTick:32*BAR}));assert.equal(new Set(waveforms.map(a=>a.samples.slice(0,4000).reduce((s,v)=>s+v*v,0))).size,3);
});
test('exports are accepted by original WMF, WRF and 04 contracts, cover safely escapes names',()=>{
 const p=guided(714,1);for(const i of [0,2,3])validateAsset(selection(p,i).asset,schema);C.parseBackup(JSON.stringify(song(p)),schema);const cover=poster({...p,title:'<script>alert(1)</script>'},selection(p,2).asset.notes);assert.ok(!cover.includes('<script>'));assert.ok(cover.includes('&lt;script&gt;'));
});
test('a broad seeded sample cannot strand the wizard in a failed generator or duplicate-ID source',()=>{
 for(let seed=0;seed<40;seed++){const p=guided(seed,seed%3);S.validate(p,schema);for(const i of [0,2,3])assert.equal(new Set(selection(p,i).asset.notes.map(n=>n.id)).size,selection(p,i).asset.notes.length);}
});

test('shared homepage has one independent Lite entrance, keeps numbered tools and other track links',async()=>{
 const {groupHomepage}=await import('../../codex/scripts/homepage.mjs');const source='<main><a href="./claude/">01 other</a><a href="./claude/04-music-collage/">04 other</a><a href="./codex-lite/">old lite</a></main>';const once=groupHomepage(source);assert.equal(once.match(/href="\.\/codex-lite\/"/g).length,1);assert.ok(once.includes('project-lite'));for(let i=1;i<=5;i++)assert.ok(once.includes('project-0'+i));assert.ok(once.includes('./claude/04-music-collage/'));assert.equal(groupHomepage(once),once);
});
