import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import * as S from '../state.mjs';import {GENRES} from '../genres.mjs';import {preview,song,C,BAR,musicalKey} from '../composer.mjs';import {renderCollage} from '../../codex/04-music-collage/render.mjs';
const schema=JSON.parse(await readFile(new URL('../../codex/contracts/wmf-melody-v0.1.schema.json',import.meta.url)));
test('every style and mood completes all six decisions with four-bar sources and valid standalone exports',()=>{
 for(const g of GENRES)for(let mood=0;mood<3;mood++){
  let p=S.prepare(S.create(913+mood,g.id));
  for(let step=0;step<6;step++){
   assert.equal(p.batch.length,3);assert.equal(new Set(p.batch.map(musicalKey)).size,3);
   for(const c of p.batch){assert.equal(c.genreId,g.id);const project=preview(p,c);C.validateProject(project,schema);assert.ok(project.assets.every(a=>a.sourceSnapshot.lengthTicks===4*BAR));}
   p=S.adopt(p,p.batch[step===0?mood:step%3]);S.validate(p,schema);
  }
  assert.equal(C.length(song(p)),32*BAR);assert.equal(p.genre,g.id);C.parseBackup(JSON.stringify(song(p)),schema);
  const restored=S.parse(JSON.stringify(p),schema);assert.equal(restored.genre,g.id);assert.deepEqual(restored.choices,p.choices);
 }
});
test('style material actually differs in harmony, timing, instruments and arrangement energy',()=>{
 const works=GENRES.map(g=>S.quick(713,g.id));
 assert.equal(new Set(works.map(p=>p.choices[0].data.asset.patches.map(x=>x.id).join())).size,GENRES.length);
 assert.equal(new Set(works.map(p=>musicalKey(p.choices[2]))).size,GENRES.length);
 assert.equal(new Set(works.map(p=>JSON.stringify(p.choices[4].data.project.sections.map(s=>s.gain)))).size,GENRES.length);
 for(const [i,g]of GENRES.entries()){const p=works[i];assert.ok(g.grooves.includes(p.choices[1].data.rhythm.extensions['codex.rhythmSource'].grooveId));assert.equal(p.choices[2].data.asset.patches[0].extensions['codex.liteLead'].sourceId,g.lead);}
});
test('rerolls and forks stay in their chosen style; a cross-style card or invalid style is rejected',()=>{
 for(const g of GENRES){let p=S.quick(43,g.id),original=JSON.stringify(p);p=S.back(p,1);for(let i=0;i<4;i++){p=S.reroll(p);assert.ok(p.batch.every(c=>c.genreId===g.id));}p=S.adopt(p,p.batch[0]);assert.equal(p.genre,g.id);assert.notEqual(p.id,JSON.parse(original).id);assert.equal(JSON.stringify(S.quick(1,g.id)).includes('undefined'),false);S.validate(p,schema);}
 const p=S.quick(12,'jazz');p.genre='city-pop';assert.throws(()=>S.validate(p,schema));assert.throws(()=>S.create(1,'unknown'));
});
test('saved legacy songs retain exact music and do not silently acquire a style',async()=>{
 const legacy=JSON.parse(await readFile(new URL('../evaluation/ui-guided.lite.json',import.meta.url)));S.validate(legacy,schema);assert.deepEqual(S.prepare(legacy),legacy);assert.equal(S.prepare(legacy).genre,undefined);
});
test('all styled songs render finite, audible, unclipped sound',()=>{
 for(const g of GENRES){const out=renderCollage(song(S.quick(713,g.id)),{rate:11025});assert.ok(out.samples.every(Number.isFinite));assert.ok(out.peak>.005&&out.peak<.99);assert.ok(out.rms>.001);}
});
