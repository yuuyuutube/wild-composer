import {ev, chordEvents, layerEvents, seedEvents} from './music.mjs';

export const beat=60/84, bar=beat*4;
const harmony={C:[60,64,67],Cm:[60,63,67],Am:[57,60,64],F:[57,60,65],G:[59,62,67]};
const bass={C:36,Cm:36,Am:33,F:41,G:43};
// Onsets and held lengths are in beats. Bars 1–4 recur verbatim in 5–8.
const theme=[
 [[0,79,.85],[1,72,.4],[1.5,79,.95],[3,72,.72]],
 [[0,76,1.23],[1.5,74,.4],[2,72,.72],[3,69,.82]],
 [[.5,72,.42],[1,77,.84],[2,76,.4],[2.5,72,1.12]],
 [[0,71,.85],[1,74,.46],[1.5,79,1.6]],
 [[0,79,.68],[1,72,2.5]]
];
const ending=[[[0,77,.82],[1,76,.38],[1.5,72,1.86]],[[0,74,.68],[1,71,.42],[1.5,74,1.88]],[[0,72,1.3],[1.5,79,.45],[2,72,1.52]],[[0,72,3.4]]];
export function chart(mask='000',coda=false){
 const at=i=>mask[i]==='1'?'Cm':'C';
 return coda?['F','G',at(0),at(1)]:[at(0),'Am','F','G',at(1),'Am','F','G',at(2)];
}
export function song(mask='000',{from=0,to,part='all',coda=false}={}){
 const changes=chart(mask,coda),notes=[];
 for(let i=from;i<(to??changes.length);i++){
  const name=changes[i],offset=(i-from)*4,last=i===changes.length-1;
  function note(track,tone,pitch,t,d,gain){
   notes.push({...ev(pitch,(offset+t)*beat,d*beat,gain),tone,track,measure:i});
  }
  for(const [t,p,d] of (coda?ending[i]:theme[last?4:i%4]))note('lead','amber',p,t,d,.56);
  harmony[name].forEach((p,k)=>note('keys','felt',p,0,last?3.6:3.27,k===1?.58:.43));
  note('bass','roundbass',bass[name],0,last?3.45:1.52,.43);
  if(!last){
   note('bass','roundbass',bass[name]+12,2.5,.73,.27);
   for(const [t,drum,gain] of [[0,'kick',.26],[1,'rim',.115],[2.5,'kick',.19],[3,'rim',.105],[.5,'hat',.065],[1.5,'hat',.04],[2,'hat',.055],[3.5,'hat',.055]])
    note('drums',drum,0,t,.22,gain);
  }
 }
 return part==='all'?notes:notes.filter(n=>n.track===part);
}
export function pulse(variant){
 const offsets=variant==='rhythm'?[0,.75,2,2.75]:[0,1,2,3];
 return offsets.flatMap(t=>chordEvents('minor',t*beat,.38).map(n=>({...n,tone:variant==='tone'?'wood':'felt'})));
}
export function examples(s){
 const pair=(a,b)=>[ev(a,0,.65),ev(b,.85,.8)];
 const line=v=>song(v,{from:3,to:6,part:'keys'}).filter((n,i)=>i%3===1);
 const focus=(v)=>song(v,{from:3,to:6,part:s.part});
 return {
  imagine:()=>song('000',{from:3,to:6}).filter(n=>!(n.measure===4&&n.track==='keys'&&n.pitch===64)),
  lineA:()=>line('000'),lineB:()=>line('010'),
  editCut:()=>song(s.mask,{from:3,to:6}),editEnd:()=>song(s.mask,{from:7}),
  keep:()=>song('011',{from:7}),return:()=>song('010',{from:7}),
  top:()=>song('000',{to:1,part:'lead'}),bed:()=>song('000',{to:1,part:'keys'}),mix:()=>song('000',{to:1}),
  quality:()=>chordEvents(s.quality),
  fullA:()=>song(),fullB:()=>song('010'),cutA:()=>song('000',{from:3,to:6}),cutB:()=>song('010',{from:3,to:6}),
  layers:()=>layerEvents(s.layer),interval:()=>pair(60,s.interval),key:()=>[ev(s.interval,0,.65)],
  e:()=>pair(64,63),wide:()=>pair(60,64),narrow:()=>pair(60,63),
  structure:()=>chordEvents().slice(0,s.count),major:()=>chordEvents(),minor:()=>chordEvents('minor'),
  frame:()=>[ev(60),ev(67)],inner:()=>[ev(64,0,1),ev(63,1.45,1),ev(64,2.9,1)],
  turn:()=>['major','minor','major'].flatMap((q,i)=>chordEvents(q,1.45*i,1)),
  bassC:()=>[ev(48),...chordEvents()],bassE:()=>[ev(52),...chordEvents()],
  focusA:()=>focus('000'),focusB:()=>focus('010'),
  plain:()=>pulse('plain'),rhythm:()=>pulse('rhythm'),tone:()=>pulse('tone'),
  songEdit:()=>song(s.mask),before:()=>song(s.before==='B'?'010':'000'),after:()=>song(s.mask),
  codaOriginal:()=>song('00',{coda:true}),codaEdit:()=>song(s.coda,{coda:true}),
  seed:()=>seedEvents(s.seed), 'seed-original':()=>seedEvents()
 };
}
export function snapshot(s){
 return {format:'wild-composer-academy',version:2,title:'再一次',bpm:84,meter:[4,4],timeUnit:'seconds',
  before:{choice:s.before,note:s.first},after:{chords:chart(s.mask),note:s.reason,events:song(s.mask)},
  ending:{chords:chart(s.coda,true),note:s.transfer,events:song(s.coda,{coda:true})},baseline:song(),prediction:s.prediction};
}
