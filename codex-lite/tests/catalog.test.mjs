import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {CATALOG,materialAt} from '../catalog.mjs';import {GENRES,profileFor} from '../genres.mjs';import * as S from '../state.mjs';import {musicalKey,preview,generate,BAR,C} from '../composer.mjs';import {renderCollage} from '../../codex/04-music-collage/render.mjs';
const schema=JSON.parse(await readFile(new URL('../../codex/contracts/wmf-melody-v0.1.schema.json',import.meta.url)));
function cardsFor(p,step){let q=S.back(p,step),all=[];for(let round=0;round<3;round++){all.push(...q.batch);if(round<2)q=S.reroll(q);}return all;}
function adoptMaterial(p,step,id){let q=S.back(p,step);for(let round=0;round<3;round++){const c=q.batch.find(c=>c.materialId===id);if(c)return S.adopt(q,c);q=S.reroll(q);}throw Error('Missing material '+id);}
test('all genre catalog entries are authored, identified and reachable in three batches of three',()=>{
 for(const g of GENRES){assert.deepEqual(Object.values(CATALOG[g.id]).map(xs=>xs.length),[9,9,9,9,9,9]);for(const seed of [713,29,210]){const p=S.quick(seed,g.id);for(let step=0;step<6;step++){const cards=cardsFor(p,step);assert.equal(cards.length,9);assert.equal(new Set(cards.map(c=>c.materialId)).size,9);assert.equal(new Set(cards.map(musicalKey)).size,9,'Actual music must differ: '+g.id+' step '+step);for(const c of cards){C.validateProject(preview(p,c),schema);assert.equal(c.genreId,g.id);}}}}
});
test('explicit generation round selects its matching catalog batch without mutating saved work',()=>{
 const p=S.prepare(S.create(713,'jazz')),before=JSON.stringify(p),cards=generate(p,0,2);assert.deepEqual(cards.map(c=>c.materialId),CATALOG.jazz.harmonies.slice(6).map(x=>x.id));assert.equal(JSON.stringify(p),before);
});
test('bossa and clave stay straight while swing remains swung; two-beat and walking bass actually differ',()=>{
 const p=S.quick(713,'jazz');const bossa=adoptMaterial(p,1,'lite-jazz-g5'),clave=adoptMaterial(p,1,'lite-jazz-g7'),swing=adoptMaterial(p,1,'lite-jazz-g1');assert.equal(profileFor(bossa).swing,false);assert.equal(profileFor(clave).swing,false);assert.equal(profileFor(swing).swing,true);assert.ok(bossa.batch[1].data.asset.notes.every(n=>n.startTick%240===0));assert.ok(swing.batch[1].data.asset.notes.some(n=>n.startTick%960===640));
 const r=clave.choices[1].data.rhythm,wood=r.voices.find(v=>v.role==='woodblock').id;assert.deepEqual(r.hits.filter(h=>h.voiceId===wood&&h.tick<2*BAR).map(h=>h.tick),[0,1440,2880,4800,5760]);
 for(const [id,count]of [['lite-jazz-g1',2],['lite-jazz-g2',4]]){const q=adoptMaterial(p,1,id),asset=preview(q,q.batch[0]).assets[0].sourceSnapshot,ids=asset.tracks.filter(t=>t.extensions?.['codex.harmony']?.role==='bass').map(t=>t.id);assert.equal(asset.notes.filter(n=>ids.includes(n.trackId)&&n.startTick<BAR).length,count);}
});
test('all nine endings preserve the previous seven sections, including their clips',()=>{
 for(const g of GENRES){const p=S.quick(713,g.id),story=p.choices[4].data.project,last=story.sections.at(-1);for(const c of cardsFor(p,5)){assert.deepEqual(c.data.project.sections.slice(0,-1),story.sections.slice(0,-1));assert.deepEqual(c.data.project.clips.filter(c=>c.sectionId!==last.id),story.clips.filter(c=>c.sectionId!==last.id));}}
});
test('every catalog audition renders finite, audible and unclipped audio using the actual playback engine',()=>{
 for(const g of GENRES){const p=S.quick(713,g.id);for(let step=0;step<6;step++)for(const c of cardsFor(p,step)){const project=preview(p,c),startTick=step===5?30*BAR:step===4?4*BAR:0,endTick=step===5?32*BAR:step===4?12*BAR:4*BAR,out=renderCollage(project,{rate:11025,startTick,endTick});assert.ok(out.peak>.001&&out.peak<.99,g.id+' '+c.materialId);assert.ok(out.samples.every(Number.isFinite));}}
});
