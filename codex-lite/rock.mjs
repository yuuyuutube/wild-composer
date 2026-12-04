import {clone} from './core/src/domain.mjs?v=1.3.2-6114aaafbe80';
import {blankRhythm} from './core/src/rhythm/contract.mjs?v=1.3.2-6114aaafbe80';
import {parseChord,bake,templateProject} from './core/02-chord-palette/blueprints.mjs?v=1.3.2-6114aaafbe80';
const BAR=3840,pc=n=>((n%12)+12)%12;
// Portable additive instruments, reusing the existing renderer. Harmonic partials only;
// this is a guitar-inspired synthesizer, not an amp model or sampled guitar recording.
const instruments={
 guitar:{id:'lite-rock-guitar-v1',name:'舞台節奏吉他',portable:{partials:[.45,.18,.14,.075,.055,.04,.025,.015,.01,.01].map((amplitude,i)=>({ratio:i+1,amplitude})),attackSec:.003,decaySec:.1,sustain:.4,releaseSec:.045,gain:.72}},
 bass:{id:'lite-rock-bass-v1',name:'撥弦電低音',portable:{partials:[.73,.17,.07,.03].map((amplitude,i)=>({ratio:i+1,amplitude})),attackSec:.003,decaySec:.12,sustain:.5,releaseSec:.035,gain:.76}},
 lead:{id:'lite-rock-lead-v1',name:'舞台主奏吉他',portable:{partials:[.5,.17,.13,.075,.05,.035,.025,.015].map((amplitude,i)=>({ratio:i+1,amplitude})),attackSec:.004,decaySec:.18,sustain:.58,releaseSec:.045,gain:.73}}
};
for(const [role,p]of Object.entries(instruments))p.extensions={'codex.liteRock':{version:1,role,origin:'original harmonic additive synthesis; no external recordings'}};
export const rockPatch=role=>clone(instruments[role]);
const pulses={
 eighth:[0,480,960,1440,1920,2400,2880,3360],
 drive:[0,480,960,1680,1920,2400,2880,3360],
 half:[0,1440,1920,3120],sync:[0,720,1440,2640,3360],stops:[0,720,2400]
};
function guitarNotes(pitches,start,end,pulse,prefix,role){
 const times=[];for(let base=Math.floor(start/BAR)*BAR;base<end;base+=BAR)for(const t of pulses[pulse]??pulses.eighth)if(base+t>=start&&base+t<end)times.push(base+t);
 return times.flatMap((tick,i)=>{
  const accent=tick%1920===0,open=pulse==='half'||pulse==='stops'&&i===times.length-1;
  // Root/fifth chugs alternate with complete, open triads at structural accents.
  const played=accent||open?pitches:pitches.slice(0,2),duration=Math.min(open?1080:accent?390:240,(times[i+1]??end)-tick,end-tick);
  return played.map((pitch,j)=>({id:`${prefix}-${i}-${j}`,...(role?{role}:{}),startTick:tick+j*7,durationTicks:Math.max(1,duration-j*7),pitch,velocity:accent?.65:i%2?.45:.53}));
 });
}
export function rockHarmony(entry,g,{tempo,seed,prefix}){
 const p=templateProject('P01',{tempo,performance:'held',seed,prefix});p.title=entry.name;p.source.lengthTicks=4*BAR;p.blueprint.center=entry.plan.split(' ')[0];p.blueprint.template={id:entry.id,version:2};
 p.regions=entry.plan.split(' ').map((symbol,i)=>{
  const c=parseChord(symbol),root=40+pc(c.root-4),pitches=[root,root+7,root+(c.quality==='minor'?15:16)],startTick=i*BAR;
  const r=bake({id:prefix+'-'+i,name:entry.name,color:g.color,startTick,durationTicks:BAR,pitches,settings:{performance:'held',spread:'close',density:'original',inversion:0,bassOn:true,bassPitch:root-12,patchId:instruments.guitar.id,gain:.3,bassGain:.26,velocity:.6},patchSnapshot:{upper:rockPatch('guitar'),bass:rockPatch('bass')},seed,theory:c,template:{id:entry.id,version:2}});
  r.notes=guitarNotes(pitches,startTick,startTick+BAR,'eighth',r.id+'-guitar','upper');
  for(let t=0;t<BAR;t+=480)r.notes.push({id:r.id+'-bass-'+t,role:'bass',startTick:startTick+t,durationTicks:360,pitch:root-12,velocity:t%960?.48:.64});
  return r;
 });return p;
}
export function rockRhythm(entry,tempo){
 const r=blankRhythm(entry.name,4,tempo);r.hits=[];
 for(let base=0;base<r.lengthTicks;base+=entry.lengthTicks)for(const h of entry.hits)r.hits.push({id:`${r.id}-${base}-${r.hits.length}`,voiceId:r.voices.find(v=>v.role===h.voiceId).id,tick:base+h.offsetTick,velocity:h.velocity});
 // One downbeat cymbal per four-bar loop, not a crash on every kick.
 r.hits.push({id:r.id+'-crash',voiceId:r.voices.find(v=>v.role==='crash').id,tick:0,velocity:.46});
 r.hits.sort((a,b)=>a.tick-b.tick);r.extensions['codex.rhythmSource']={grooveId:entry.id,concrete:true};return r;
}
export function rockBacking(asset,rhythm){
 const a=clone(asset),material=rhythm?.extensions?.['codex.liteMaterial'],pulse=material?.rockPulse??'eighth',regions=a.extensions?.['codex.harmonyContext']?.regions??[];
 const kickVoice=rhythm?.voices.find(v=>v.role==='kick')?.id,kicks=rhythm?.hits.filter(h=>h.voiceId===kickVoice).map(h=>h.tick)??[];
 for(const r of regions){
  const upper=a.tracks.find(t=>r.sourceTrackIds.includes(t.id)&&t.extensions?.['codex.harmony']?.role==='upper'),bass=a.tracks.find(t=>r.sourceTrackIds.includes(t.id)&&t.extensions?.['codex.harmony']?.role==='bass');if(!upper||!bass)continue;
  const upperSource=a.notes.filter(n=>n.trackId===upper.id),bassSource=a.notes.filter(n=>n.trackId===bass.id),pitches=[...new Set(upperSource.map(n=>n.pitch))].sort((x,y)=>x-y),root=bassSource[0]?.pitch;if(!pitches.length||root===undefined)continue;
  a.notes=a.notes.filter(n=>n.trackId!==upper.id&&n.trackId!==bass.id);
  a.notes.push(...guitarNotes(pitches,r.startTick,r.endTick,pulse,upper.id+'-pulse').map(n=>({...n,trackId:upper.id})));
  const times=[...new Set([...kicks.filter(t=>t>=r.startTick&&t<r.endTick),...(['eighth','drive'].includes(pulse)?pulses[pulse].map(t=>r.startTick+t):[r.startTick])])].sort((x,y)=>x-y);
  times.forEach((tick,i)=>a.notes.push({id:bass.id+'-pulse-'+i,trackId:bass.id,startTick:tick,durationTicks:Math.min(pulse==='half'?1000:360,(times[i+1]??r.endTick)-tick,r.endTick-tick),pitch:root+(pulse==='drive'&&i===times.length-1?12:0),velocity:kicks.includes(tick)?.67:.49}));
 }return a;
}
export function rockMelody(asset,entry,harmony){
 const a=clone(asset),trackId=a.tracks[0].id,root=harmony.regions[0].theory.root;
 // Export the actual harmonic palette (including modal mixture) instead of C-major hints.
 a.assistance={...a.assistance,rootPitchClass:root,scaleIntervals:[...new Set(harmony.regions.flatMap(r=>r.theory.intervals.map(i=>pc(r.theory.root+i-root))))].sort((x,y)=>x-y)};a.notes=[];
 for(let bar=0;bar<4;bar++){
  const r=harmony.regions[bar],tones=r.theory.intervals.slice(0,3).map(n=>pc(r.theory.root+n)),floor=Math.max(67,Math.min(79,Math.max(...r.pitches)+3));
  const palette=Array.from({length:22},(_,i)=>67+i).filter(n=>n>=floor&&tones.includes(pc(n)));
  const count=bar===3?Math.min(3,entry.pitches.length):entry.pitches.length;
  for(let i=0;i<count;i++){
   const tick=entry.times[i],next=i+1<count?entry.times[i+1]:BAR;
   a.notes.push({id:`${a.id}-rock-${bar}-${i}`,trackId,startTick:bar*BAR+tick,durationTicks:Math.max(120,Math.min(next-tick-90,i===count-1?960:720)),pitch:palette[entry.pitches[i]%palette.length],velocity:tick%960===0?.78:.64});
  }
 }return a;
}
export function rockDevelopment(asset,operation){
 const a=clone(asset),notes=a.notes.toSorted((x,y)=>x.startTick-y.startTick),length=a.lengthTicks;
 const copy=(n,i)=>({...n,id:n.id+'-reply-'+i});a.notes=notes.map(copy);
 if(operation==='rock-answer')a.notes=a.notes.map(n=>n.startTick>=2*BAR?{...n,pitch:n.pitch-3,startTick:n.startTick+120,durationTicks:Math.max(120,Math.min(n.durationTicks*.75,length-n.startTick-120))}:n).filter(n=>n.startTick<length);
 if(operation==='rock-restate')a.notes=a.notes.map((n,i)=>({...n,durationTicks:Math.max(120,n.durationTicks-(i%2?120:0)),velocity:Math.min(.88,n.velocity*(n.startTick>=2*BAR?1.12:1))}));
 if(operation==='rock-lift')a.notes=a.notes.map(n=>({...n,pitch:n.pitch+5,durationTicks:Math.min(960,n.durationTicks+120)}));
 if(operation==='rock-space')a.notes=a.notes.filter((n,i)=>i%2===0).map(n=>({...n,durationTicks:Math.min(1200,n.durationTicks*1.5),velocity:n.velocity*.82}));
 if(operation==='rock-tight')a.notes=notes.filter(n=>n.startTick<2*BAR).flatMap((n,i)=>[0,2*BAR].map(base=>({...copy(n,i+'-'+base),startTick:base+480+Math.round(n.startTick*.7),durationTicks:Math.max(120,Math.round(n.durationTicks*.65))})));
 if(operation==='rock-retrograde')a.notes=a.notes.map(n=>({...n,startTick:length-n.startTick-n.durationTicks}));
 if(operation==='rock-invert')a.notes=a.notes.map(n=>({...n,pitch:2*notes[0].pitch-n.pitch}));
 if(operation==='rock-sequence'||operation==='rock-fragment'){
  const motif=notes.filter(n=>n.startTick<BAR).slice(0,operation==='rock-fragment'?2:99);
  a.notes=Array.from({length:4},(_,bar)=>motif.map((n,i)=>({...copy(n,bar+'-'+i),startTick:bar*BAR+n.startTick+(operation==='rock-fragment'&&bar%2?480:0),pitch:n.pitch+(operation==='rock-sequence'?bar*2:bar%2?3:0),durationTicks:Math.min(n.durationTicks,600)}))).flat();
 }
 a.notes.sort((x,y)=>x.startTick-y.startTick);for(let i=0;i<a.notes.length;i++){const n=a.notes[i];n.durationTicks=Math.max(1,Math.round(Math.min(n.durationTicks,(a.notes[i+1]?.startTick??length)-n.startTick,length-n.startTick)));}return a;
}
export function rockOrchestration(project,entry){
 const tracks=new Map(project.tracks.map(t=>[t.id,t.role]));
 const sparse=entry.orchestration==='chorus'?[]:entry.orchestration==='contrast'?[0,2,4]:entry.orchestration==='breakdown'?[3,4]:entry.orchestration==='encore'?[0,3]:entry.orchestration==='bridge'?[4,5]:[0];
 const instrumental=entry.orchestration==='chorus'?[]:entry.orchestration==='bridge'?[0,4,5]:[0];
 for(const clip of project.clips){const i=project.sections.findIndex(s=>s.id===clip.sectionId),role=tracks.get(clip.trackId);clip.muted=instrumental.includes(i)&&role==='melody';if(sparse.includes(i)){clip.gain=role==='harmony'?.7:role==='rhythm'?.48:role==='bass'?.8:.78;if(role==='rhythm'&&i===0&&entry.orchestration!=='garage')clip.muted=true;}if(entry.orchestration==='lift'&&i<2&&role==='melody')clip.muted=true;}
 project.sections.forEach((s,i)=>s.title=['開場','第一句','一起唱','再往前','換一口氣','重新蓄力','全場亮起','最後一擊'][i]);return project;
}
export function rockEnding(project,operation){
 if(!['hold','echo','land','reprise','tag'].includes(operation))return project;
 const last=project.sections.at(-1),block=project.assets.find(a=>project.clips.some(c=>c.sectionId===last.id&&c.revisionId===a.id));if(!block)return project;
 if(operation==='hold'){
  const asset=block.sourceSnapshot;
  for(const t of asset.tracks.filter(t=>['harmony','bass'].includes(block.roles[t.id]))){
   const ns=asset.notes.filter(n=>n.trackId===t.id&&n.startTick>=3*BAR);if(!ns.length)continue;
   const pitches=[...new Set(ns.map(n=>n.pitch))];asset.notes=asset.notes.filter(n=>n.trackId!==t.id||n.startTick<3*BAR);
   for(const [i,pitch]of pitches.entries())asset.notes.push({id:t.id+'-ring-'+i,trackId:t.id,startTick:3*BAR,durationTicks:BAR-60,pitch,velocity:.58});
  }
  block.drumEvents=block.drumEvents.filter(h=>h.tick<3*BAR);block.drumEvents.push({tick:3*BAR,voiceId:'crash',velocity:.55,gain:.22,kit:'paper'});
 }
 if(operation==='echo')for(const c of project.clips.filter(c=>c.sectionId===last.id&&tracksRole(project,c)!=='melody'))c.gates.push({start:3*BAR+720,end:4*BAR});
 return project;
}
const tracksRole=(p,c)=>p.tracks.find(t=>t.id===c.trackId).role;
