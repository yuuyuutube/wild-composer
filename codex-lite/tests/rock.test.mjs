import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import * as S from '../state.mjs';import {preview,BAR,musicalKey,generate} from '../composer.mjs';import {scene} from '../art.mjs';import {CATALOG} from '../catalog.mjs';import {DESTINATIONS,genreById} from '../genres.mjs';
function material(p,step,index){let q=S.back(p,step);for(let i=0;i<Math.floor(index/3);i++)q=S.reroll(q);return S.adopt(q,q.batch[index%3]);}
test('festival retains coastal wave geometry with an orange sunset; hidden coastal works stay valid',()=>{
 const festival=scene({genre:'rock',seed:429,hero:true}),coast=scene({genre:'city-pop',seed:429,hero:true});
 const waves=s=>[...s.matchAll(/class="wave-layer"[^>]+/g)].map(m=>m[0]);assert.deepEqual(waves(festival),waves(coast));assert.ok(festival.includes('scene-sunset')&&festival.includes('#e99455'));assert.ok(!coast.includes('scene-sunset'));
 assert.deepEqual(DESTINATIONS.map(g=>g.id),['jazz','rock','anime']);assert.ok(genreById('city-pop'));assert.equal(S.quick(713,'city-pop').genre,'city-pop');
});
test('new festival materials do not change any of the original 162 musical results',()=>{
 const values={};for(const id of ['jazz','city-pop','anime']){const p=S.quick(713,id);for(let step=0;step<6;step++){let q=S.back(p,step);for(let r=0;r<3;r++){for(const c of q.batch)values[c.materialId]=createHash('sha256').update(musicalKey(c)).digest('hex');if(r<2)q=S.reroll(q);}}}
 assert.equal(createHash('sha256').update(JSON.stringify(Object.entries(values).sort())).digest('hex'),'0105cd46dc2755f203466c62e0f97b628c355936ca911eec58be15a90b62e911');
});
test('rock backbeats, half-time, double-time and tom fill are concrete independent voices',()=>{
 const p=S.quick(713,'rock');for(const [i,expected]of [[0,[960,2880]],[2,[1920]],[5,[480,1440,2400,3360]]]){const r=material(p,1,i).choices[1].data.rhythm,voice=r.voices.find(v=>v.role==='snare').id;assert.deepEqual(r.hits.filter(h=>h.voiceId===voice&&h.tick<BAR).map(h=>h.tick),expected);assert.equal(r.extensions['codex.liteMaterial'].swing,false);}
 const fill=material(p,1,8).choices[1].data.rhythm,ids=fill.voices.filter(v=>['low-tom','high-tom'].includes(v.role)).map(v=>v.id);assert.ok(fill.hits.filter(h=>ids.includes(h.voiceId)).every(h=>h.tick%(2*BAR)>=6*960));
});
test('bass locks to every kick and short power attacks contrast with complete chord accents',()=>{
 const p=S.quick(713,'rock');for(let i=0;i<9;i++){const q=material(p,1,i),r=q.choices[1].data.rhythm,a=preview(q,q.batch[0]).assets[0].sourceSnapshot,bass=a.tracks.filter(t=>t.extensions?.['codex.harmony']?.role==='bass').map(t=>t.id),kick=r.voices.find(v=>v.role==='kick').id;
  for(const h of r.hits.filter(h=>h.voiceId===kick))assert.ok(a.notes.some(n=>bass.includes(n.trackId)&&n.startTick===h.tick),'kick/bass unison');
  assert.ok(a.notes.filter(n=>bass.includes(n.trackId)).every(n=>n.pitch>=28&&n.pitch<=55));
 }
 const a=p.choices[0].data.asset,upper=a.tracks.filter(t=>t.extensions?.['codex.harmony']?.role==='upper').map(t=>t.id),notes=a.notes.filter(n=>upper.includes(n.trackId));assert.equal(notes.filter(n=>n.startTick>=480&&n.startTick<500).length,2);assert.equal(notes.filter(n=>n.startTick>=0&&n.startTick<25).length,3);
});
test('all nine themes on every harmony stay monophonic, chord-aware and above the guitar',()=>{
 const p=S.quick(713,'rock');for(let h=0;h<9;h++){const q=material(p,0,h);let withBeat=S.adopt(q,q.batch[0]);const regions=withBeat.choices[0].data.project.regions;
  for(let r=0;r<3;r++)for(const c of generate(withBeat,2,r)){const asset=c.data.asset,root=regions[0].theory.root;assert.equal(asset.assistance.rootPitchClass,root);assert.ok(asset.notes.every(n=>asset.assistance.scaleIntervals.includes((n.pitch-root+120)%12)));const notes=asset.notes.toSorted((a,b)=>a.startTick-b.startTick);for(let i=0;i<notes.length;i++){const n=notes[i],chord=regions.find(r=>n.startTick>=r.startTick&&n.startTick<r.startTick+r.durationTicks);assert.ok(chord.pitches.map(p=>p%12).includes(n.pitch%12));assert.ok(n.pitch>Math.max(...chord.pitches));assert.ok(Number.isInteger(n.pitch)&&Number.isInteger(n.durationTicks));assert.ok(n.startTick+n.durationTicks<=(notes[i+1]?.startTick??4*BAR));}}
 }
});
test('a held-chord ending sustains the guitar and adds a single final crash',()=>{
 const p=material(S.quick(713,'rock'),5,4),project=p.choices[5].data.project,last=project.sections.at(-1),id=project.clips.find(c=>c.sectionId===last.id).revisionId,block=project.assets.find(b=>b.id===id),a=block.sourceSnapshot;
 assert.ok(a.notes.some(n=>block.roles[n.trackId]==='harmony'&&n.startTick===3*BAR&&n.durationTicks>3000));assert.equal(block.drumEvents.filter(h=>h.tick>=3*BAR).length,1);assert.equal(block.drumEvents.at(-1).voiceId,'crash');
 assert.deepEqual(Object.values(CATALOG.rock).map(v=>v.length),[9,9,9,9,9,9]);
});
