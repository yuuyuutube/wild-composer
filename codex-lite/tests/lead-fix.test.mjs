import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {GENRES} from '../genres.mjs';import * as S from '../state.mjs';import {harmonyRegions} from '../harmony-fit.mjs';import {clearLeadPatch} from '../lead-tone.mjs';import {allPresets,pitchToHz} from '../../codex/src/domain.mjs';import {renderNote} from '../../codex/src/audio.mjs';
const schema=JSON.parse(await readFile(new URL('../../codex/contracts/wmf-melody-v0.1.schema.json',import.meta.url)));
test('all scene melodies stay above backing voices and avoid close minor seconds/ninths across seeded works',()=>{
 for(const g of GENRES)for(let seed=0;seed<12;seed++){
  const p=S.quick(seed,g.id),rs=harmonyRegions(p.choices[0].data.project);
  for(const i of [2,3]){const a=p.choices[i].data.asset;for(const n of a.notes){const r=rs.find(r=>n.startTick>=r.start&&n.startTick<r.end);assert.ok(n.pitch>Math.max(...r.voiced));assert.ok(!r.voiced.some(v=>[1,13].includes(Math.abs(n.pitch-v))));assert.ok(r.tones.includes(n.pitch%12));}
   for(const patch of a.patches){assert.ok(patch.portable.partials.every(p=>Number.isInteger(p.ratio)));assert.ok(patch.portable.releaseSec<=.06);}
  }
 }
});
test('rendered lead removes the unintended parallel fifth while preserving source preset and a short release',()=>{
 const original=allPresets.find(p=>p.id==='l01-prism-pluck'),snapshot=JSON.stringify(original),patch=clearLeadPatch(original),n={pitch:69,startTick:0,durationTicks:960,velocity:.7};
 const old=renderNote(n,original,120,11025),fixed=renderNote(n,patch,120,11025),f=pitchToHz(69);
 const energy=(data,hz)=>{let a=0,b=0;for(let i=400;i<3700;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-400)/3300);a+=data[i]*w*Math.sin(2*Math.PI*hz*i/11025);b+=data[i]*w*Math.cos(2*Math.PI*hz*i/11025);}return Math.hypot(a,b);};
 assert.ok(energy(old,f*1.498)/energy(old,f)>.3);assert.ok(energy(fixed,f*1.498)/energy(fixed,f)<.02);
 assert.ok(fixed.length<=Math.ceil(.56*11025));assert.equal(JSON.stringify(original),snapshot);assert.deepEqual(clearLeadPatch(patch),patch);
});
test('tone-only corrections are detected and saved as a copy; repeat repair is stable',()=>{
 const old=S.quick(713,'anime'),a=old.choices[2].data.asset,patch=structuredClone(allPresets.find(p=>p.id==='l01-prism-pluck'));a.patches=[patch];a.tracks[0].patchId=patch.id;const snapshot=JSON.stringify(old),notes=structuredClone(a.notes),next=S.repair(old);
 assert.notEqual(next.id,old.id);assert.equal(next.parentId,old.id);assert.equal(JSON.stringify(old),snapshot);assert.deepEqual(next.choices[2].data.asset.notes,notes);assert.equal(S.repair(next).id,next.id);S.validate(next,schema);
});
test('each previous genre sample repairs its notes and tone without altering backing, rhythm, timing or form',async()=>{
 for(const g of GENRES.filter(g=>['jazz','city-pop','anime'].includes(g.id))){const old=JSON.parse(await readFile(new URL('../evaluation/lead-fix/'+g.id+'-before.lite.json',import.meta.url))),next=S.repair(old);S.validate(next,schema);assert.notEqual(next.id,old.id);assert.deepEqual(next.choices[0],old.choices[0]);assert.deepEqual(next.choices[1],old.choices[1]);
  for(const i of [2,3])assert.deepEqual(next.choices[i].data.asset.notes.map(n=>[n.id,n.startTick,n.durationTicks,n.velocity]),old.choices[i].data.asset.notes.map(n=>[n.id,n.startTick,n.durationTicks,n.velocity]));
  for(const i of [4,5]){assert.deepEqual(next.choices[i].data.project.clips,old.choices[i].data.project.clips);assert.deepEqual(next.choices[i].data.project.sections,old.choices[i].data.project.sections);}
  assert.equal(S.repair(next).id,next.id);
 }
});
