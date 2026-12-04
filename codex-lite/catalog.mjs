import {rockCatalog} from './rock-materials.mjs?v=1.3.2-6114aaafbe80';
import {rockHarmony} from './rock.mjs?v=1.3.2-6114aaafbe80';
// Vol.02: authored compositional vocabulary. No recordings or song melodies.
import {parseChord,connectVoices,connectBass,bake,templateProject} from './core/02-chord-palette/blueprints.mjs?v=1.3.2-6114aaafbe80';
import {allPresets,clone} from './core/src/domain.mjs?v=1.3.2-6114aaafbe80';
export const CATALOG_VERSION=2;
const BAR=3840;
const harmonicPlans={
 jazz:['Dm9 G13 Cmaj9 Am7','Cmaj7 Am7 Dm7 G7','Em7 A7 Dm7 G7','Dm7 Db7 Cmaj7:2','Am7 Dm7 E7 Am6','Fmaj7 Fm6 Cmaj7 G7','Cmaj9 E7 Am7 Dm7:.5 G7:.5','Dm7 G7 Em7 A7','Cmaj7:2 Fmaj9 G13'],
 'city-pop':['Fmaj7 E7 Am7 C7','Cmaj7 Bm7b5:.5 E7:.5 Am7 Dm7:.5 G7:.5','Am7 D7 Gmaj7 Cmaj7','Cmaj9 A7 Dm9 G13','Fmaj9 G13 Em7 Am9','Cmaj7 Em7 Fmaj7 Fm7','Am9 D9 Dm9 G13','Fmaj7 Fm6 C/E A7','Dm9 G13 Cmaj9 G/B'],
 anime:['F G Em Am','Fmaj7 G7 E7 Am7','Am F G C','C G/B Am7 Fadd9','Dm7 G7 Cmaj7 A7','C Em Am F','Am G F E7','F G C/E Am7','Cadd9 Gsus4 Am7 Fmaj7']
};
const harmonyNames={jazz:['暖燈','雨後','小巷轉角','回到座位','夜色微甜','告別之前','窗邊對話','還想再坐一下','安靜的歸途'],'city-pop':['夜車','沿海彎道','霓虹倒影','微風迎面','晚霞','舊街景','海平面','不想說再見','回程的燈'],anime:['冒險開始','追著光','遠方來信','一起出發','打開門','晴空','雨中的決心','再往前一步','新的早晨']};
// Beats are zero-based. K/S/H are independent voices; no random humanization.
const grooveRows={
 jazz:[
  ['二拍散步',4,'0 2','1 3','0 1 1.667 2 3 3.667','ride',true,'two'],
  ['一路走著',4,'0 1 2 3','1 3','0 .667 1 1.667 2 2.667 3 3.667','ride',true,'walk'],
  ['刷過桌邊',4,'0 2.5','1 2.667 3','0 .667 1 2 2.667 3','brush',true,'two'],
  ['一長一短',4,'0 2','1 3','0 .667 1 1.667 2 2.667 3 3.667','hat',true,'shuffle'],
  ['海風輕搖',8,'0 1.5 2 3.5 4 5.5 6 7.5','.5 2 3 4.5 6 7','0 .5 1 1.5 2 2.5 3 3.5 4 4.5 5 5.5 6 6.5 7 7.5','wood',false,'bossa'],
  ['輕快小舞步',4,'0 1.5 2 3.5','1 2.5 3.5','0 .5 1 1.5 2 2.5 3 3.5','hat',false,'samba'],
  ['兩段的影子',8,'0 2 4 6','0 1.5 3 5 6','0 .5 1 1.5 2 2.5 3 3.5 4 4.5 5 5.5 6 6.5 7 7.5','wood',false,'clave'],
  ['低聲點頭',4,'0 2.75','1 3','0 .5 1 1.5 2 2.5 3 3.5','wood',false,'two'],
  ['小小彈跳',4,'0 .75 1.75 2.5','1 2.75 3','0 .5 .75 1.5 2 2.5 3 3.75','hat',false,'sync']
 ],
 'city-pop':[
  ['海岸巡航',4,'0 1.75 2 3.25','1 3','0 .5 1 1.5 2 2.5 3 3.5','hat',false,'sync'],
  ['霓虹腳步',4,'0 1 2 3','1 3','.5 1.5 2.5 3.5','hat',false,'disco'],
  ['轉個彎',4,'0 .75 1.75 2.5 3.25','1 2.75 3','0 .25 .75 1.5 2 2.25 2.75 3.5','hat',false,'sync'],
  ['慢慢開',4,'0 2.5','2','0 .5 1 1.5 2 2.5 3 3.5','hat',false,'half'],
  ['晚一點回家',4,'0 1.75 2.5','1.06 3.06','0 .5 1 1.5 2 2.5 3 3.5','wood',false,'late'],
  ['窗外的海',8,'0 1.5 2 3.5 4 5.5 6 7.5','.5 2 3 4.5 6 7','0 .5 1 1.5 2 2.5 3 3.5 4 4.5 5 5.5 6 6.5 7 7.5','wood',false,'bossa'],
  ['街燈閃動',4,'0 1.25 2 2.75','1 3','0 .25 .5 1 1.5 1.75 2 2.5 3 3.25 3.5','hat',false,'sync'],
  ['空著的街',4,'0','1 3','.5 1.5 2.5','wood',false,'pedal'],
  ['往前一點',4,'0 .5 2 2.5 3.5','1 3','0 .5 1 1.5 2 2.5 3 3.5 3.75','ride',false,'drive']
 ],
 anime:[
  ['向前跑',4,'0 .5 2 2.5','1 3','0 .5 1 1.5 2 2.5 3 3.5','hat',false,'drive'],
  ['天空打開',4,'0 1 2 3','1 3','0 .5 1 1.5 2 2.5 3 3.5','ride',false,'disco'],
  ['深呼吸',4,'0 2.5','2','0 1 1.5 2 3 3.5','hat',false,'half'],
  ['越過轉角',4,'0 .75 1.5 2.75','1 3','0 .5 1 1.5 2 2.5 3 3.75','hat',false,'sync'],
  ['輕輕出發',4,'0 2','1 3','.5 1.5 2.5 3.5','wood',false,'two'],
  ['準備躍起',4,'0 .5 1.75 2.5','1 2.75 3 3.5','0 .25 .5 .75 1 1.5 2 2.25 2.5 3 3.5','hat',false,'drive'],
  ['並肩前進',4,'0 1.5 2 3.5','1 3','0 .5 1 1.5 2 2.5 3 3.5 3.75','ride',false,'walk'],
  ['悄悄潛行',4,'0 2.75','1 3.5','0 .75 1.5 2.25 3','wood',false,'pedal'],
  ['最後的衝刺',8,'0 .5 2 2.5 4 5.5 6 7.5','1 3 5 6.5 7 7.5','0 .5 1 1.5 2 2.5 3 3.5 4 4.5 5 5.5 6 6.5 7 7.25 7.5 7.75','ride',false,'drive']
 ]
};
const melodyRows={
 jazz:[['幾個字就好',[0,1],[0,2]],['輕輕回答',[0,2,1,0],[0,.5,2,2.5]],['晚半步開口',[0,1,3,2],[.5,1,1.5,3]],['長句與短句',[0,2,1],[0,1.5,3]],['跳過一個空格',[0,1,0,2],[0,1,2.5,3.5]],['坐在後面',[0,2,1],[.5,1.5,2.5]],['拐個小彎',[0,1,3,2,0],[0,.5,1,2,3]],['讓空氣進來',[0,2,0],[0,1,3.5]],['慢慢落下',[3,2,1,0],[0,1,1.5,2.5]]],
 'city-pop':[['短短招呼',[0,0,2,1],[0,.75,2,3.5]],['沿著海岸',[0,1,2,1,0],[0,.5,1.75,2.5,3.5]],['先走半步',[0,2,1,3],[.5,1.5,2.75,3.5]],['回頭看你',[2,1,0],[0,1.5,3]],['小小跳躍',[0,3,1,2,0],[0,.75,1.5,2.25,3.25]],['霓虹連線',[0,1,1,2,3,1],[0,.5,1,1.75,2.5,3.5]],['放慢一句',[0,2,1],[0,2,3.25]],['切開的光',[0,0,2,2,1],[.25,1,1.75,2.5,3.75]],['帶著笑回來',[0,2,3,2,1,0],[0,.75,1.25,2,2.75,3.5]]],
 anime:[['記住這一句',[0,2,1,0],[0,1,2,3]],['一步步升起',[0,1,2,3,4],[0,.5,1.5,2,3]],['向著光跳躍',[0,3,1,4,2],[0,.75,1.5,2.5,3.5]],['先停一下',[0,2,0],[0,1.5,3.5]],['把話說下去',[0,1,0,2,1,3],[.5,1,1.5,2,2.5,3.5]],['像星星閃動',[0,0,2,1,3,2,0],[0,.5,.75,1.5,2,2.75,3.5]],['安靜的決心',[0,1,3],[0,2,3]],['走過再回來',[3,2,1,0,2],[0,.5,1.25,2.25,3.5]],['一起奔跑',[0,1,2,1,3,4,2,0],[0,.5,1,1.5,2,2.5,3,3.5]]]
};
const developments=[['熟悉地再說一次','restate'],['像有人回答','answer'],['轉向另一邊','turn'],['把一句拉長','augment'],['輕快地縮短','diminish'],['倒著走回來','retrograde'],['高低交換','invert'],['再上一階','sequence'],['留下幾個片段','fragment']];
const arrangementRows=[
 ['慢慢長大',[0,1,0,2,2,1,0,0],[.55,.75,.88,.8,.7,.88,1,.6]],
 ['來來回回',[0,1,2,1,0,2,1,0],[.65,.85,.65,.9,.75,.7,1,.6]],
 ['出發再重逢',[0,0,1,2,0,1,2,0],[.55,.75,.88,1,.7,.88,1,.6]],
 ['一問一答',[0,1,0,1,2,1,0,0],[.6,.8,.72,.88,.65,.85,1,.6]],
 ['一個個醒來',[2,2,0,0,1,1,0,0],[.4,.55,.7,.82,.85,.92,1,.55]],
 ['回憶慢慢清楚',[2,0,1,0,2,1,0,0],[.5,.68,.82,.9,.6,.8,1,.55]],
 ['繞一圈更靠近',[0,2,0,1,0,2,1,0],[.6,.55,.75,.85,.78,.62,1,.6]],
 ['讓音樂呼吸',[0,2,0,2,1,2,0,0],[.5,.4,.7,.45,.85,.55,1,.5]],
 ['最後才盛開',[2,0,2,1,0,1,0,2],[.4,.55,.5,.7,.8,.88,1,.45]]
];
const endings=[['輕輕落定','land'],['慢慢退去','fade'],['一起停下','stop'],['留三次回聲','echo'],['把尾音拉長','hold'],['剩下一個聲音','solo'],['回到第一句','reprise'],['留白後再落定','breath'],['多說幾個字','tag']];
export const CATALOG=Object.fromEntries(Object.keys(harmonicPlans).map(genre=>[genre,{
 harmonies:harmonicPlans[genre].map((plan,i)=>({id:`lite-${genre}-h${i+1}`,name:harmonyNames[genre][i],plan})),
 grooves:grooveRows[genre].map(([name,beats,k,s,h,voice,swing,bassFeel],i)=>({id:`lite-${genre}-g${i+1}`,name,lengthTicks:beats*960,meter:[4,4],swingFeel:swing,bassFeel,hits:[...[k,s,h].flatMap((row,j)=>row.split(' ').map((b,n)=>({offsetTick:Math.round(+b*960),voiceId:['kick',['bossa','samba','clave'].includes(bassFeel)?'wood':genre==='jazz'?(swing?'brush':'wood'):'snare',['bossa','samba','clave'].includes(bassFeel)&&voice==='wood'?'hat':voice][j],velocity:j===0?.65:j===1?.43:n%2?.22:.35})))].sort((a,b)=>a.offsetTick-b.offsetTick)})),
 melodies:melodyRows[genre].map(([name,pitches,times],i)=>({id:`lite-${genre}-m${i+1}`,name,pitches,times:times.map(t=>Math.round(t*960)),lengthTicks:BAR,role:'主角'})),
 developments:developments.map(([name,operation],i)=>({id:`lite-${genre}-d${i+1}`,name,operation})),
 arrangements:arrangementRows.map(([name,order,gains],i)=>({id:`lite-${genre}-a${i+1}`,name,order,gains})),
 endings:endings.map(([name,operation],i)=>({id:`lite-${genre}-e${i+1}`,name,operation}))
}]));
CATALOG.rock=rockCatalog;
export function materialAt(p,step,slot){const key=['harmonies','grooves','melodies','developments','arrangements','endings'][step];return CATALOG[p.genre]?.[key][((p.rounds[step]??0)*3+slot)%9]??null;}
export function catalogHarmony(entry,g,{tempo,performance,seed,prefix}){
 if(g.id==='rock')return rockHarmony(entry,g,{tempo,performance,seed,prefix});
 const project=templateProject('P19',{tempo,performance,seed,prefix});let at=0;
 const chords=entry.plan.split(' ').map(s=>{const [symbol,d='1']=s.split(':'),durationTicks=Math.round(+d*BAR),c={...parseChord(symbol),startTick:at,durationTicks};at+=durationTicks;return c;});if(at!==4*BAR)throw Error('素材需完整四小節');
 const voices=connectVoices(chords),bass=connectBass(chords);project.title=entry.name;project.source.lengthTicks=at;project.blueprint.template={id:entry.id,version:CATALOG_VERSION};
 project.regions=chords.map((c,i)=>bake({id:prefix+'-'+i,name:entry.name,color:g.color,startTick:c.startTick,durationTicks:c.durationTicks,pitches:voices[i],settings:{performance,spread:'close',density:'original',inversion:0,bassOn:true,bassPitch:bass[i],patchId:g.upper,gain:.24,bassGain:.2,velocity:.52},patchSnapshot:{upper:clone(allPresets.find(p=>p.id===g.upper)),bass:clone(allPresets.find(p=>p.id===g.bass))},seed,theory:c,template:{id:entry.id,version:CATALOG_VERSION}}));
 return project;
}
export function developPhrase(asset,operation){
 const a=clone(asset),length=a.lengthTicks,notes=[...a.notes].sort((x,y)=>x.startTick-y.startTick);if(!notes.length)return a;
 if(operation==='augment')a.notes=notes.filter(n=>n.startTick<length/2).map(n=>({...n,startTick:n.startTick*2,durationTicks:Math.min(n.durationTicks*2,length-n.startTick*2)}));
 if(operation==='diminish')a.notes=notes.map(n=>({...n,startTick:480+Math.round(n.startTick*.55),durationTicks:Math.max(120,Math.round(n.durationTicks*.55))}));
 if(operation==='retrograde')a.notes=notes.map(n=>({...n,startTick:length-n.startTick-n.durationTicks}));
 if(operation==='invert')a.notes=notes.map(n=>({...n,pitch:2*notes[0].pitch-n.pitch}));
 if(operation==='sequence')a.notes=notes.map((n,i)=>({...n,pitch:n.pitch+2+Math.floor(i/3),startTick:Math.min(length-120,n.startTick+240),durationTicks:Math.min(n.durationTicks,length-Math.min(length-120,n.startTick+240))}));
 if(operation==='fragment'){const motif=notes.filter(n=>n.startTick<BAR);a.notes=Array.from({length:4},(_,bar)=>motif.filter(n=>n.startTick<2880).map(n=>({...n,id:n.id+'-fragment-'+bar,startTick:n.startTick+bar*BAR,durationTicks:Math.min(n.durationTicks,2880-n.startTick),pitch:n.pitch+(bar%2?2:0)}))).flat();}
 a.notes.sort((x,y)=>x.startTick-y.startTick);return a;
}
export function applyBassFeel(asset,rhythm){
 const feel=rhythm?.extensions?.['codex.liteMaterial']?.bassFeel;if(!feel)return asset;const a=clone(asset),tracks=a.tracks.filter(t=>t.extensions?.['codex.harmony']?.role==='bass');
 for(const t of tracks){const source=a.notes.filter(n=>n.trackId===t.id);if(!source.length)continue;const region=a.extensions?.['codex.harmonyContext']?.regions.find(r=>r.sourceTrackIds.includes(t.id));if(!region)continue;
  const root=source[0].pitch,nextRegion=a.extensions['codex.harmonyContext'].regions.find(r=>r.startTick===region.endTick)??a.extensions['codex.harmonyContext'].regions[0],nextBass=asset.notes.find(n=>nextRegion.sourceTrackIds.includes(n.trackId)&&asset.tracks.find(t=>t.id===n.trackId)?.extensions?.['codex.harmony']?.role==='bass')?.pitch??root,tones=(region.corePitchClasses??[]),step=['walk','drive','disco'].includes(feel)?960:1920;
  let times=[];for(let tick=region.startTick;tick<region.endTick;tick+=step)times.push(tick);
  if(['sync','late','bossa','samba'].includes(feel))times=[];if(['sync','late','bossa','samba'].includes(feel))for(let base=Math.floor(region.startTick/BAR)*BAR;base<region.endTick;base+=BAR)for(const beat of (feel==='bossa'||feel==='samba'?[0,1.5,2,3.5]:[0,1.75,2.5,3.5])){const tick=Math.round(base+beat*960);if(tick>=region.startTick&&tick<region.endTick)times.push(tick);}
  if(feel==='pedal')times=[region.startTick];
  a.notes=a.notes.filter(n=>n.trackId!==t.id);times.forEach((tick,i)=>{let pitch=root;if((i%2||feel==='walk'&&i%4===2)&&feel!=='pedal'){const candidates=Array.from({length:20},(_,k)=>32+k).filter(p=>tones.includes(p%12)&&p!==root);if(candidates.length)pitch=candidates.sort((x,y)=>Math.abs(x-(feel==='walk'?(i%4===3?nextBass:root+([0,3,7,5][i%4])):root+7))-Math.abs(y-(feel==='walk'?(i%4===3?nextBass:root+([0,3,7,5][i%4])):root+7)))[0];}a.notes.push({id:t.id+'-groove-'+i,trackId:t.id,startTick:tick,durationTicks:Math.max(1,Math.min(feel==='pedal'?region.endTick-tick:step*(feel==='two'?.9:.75),(times[i+1]??region.endTick)-tick)),pitch,velocity:.45});});
 }
 // Comping follows the same subdivision as the selected rhythm, independently of bass and lead.
 const swing=rhythm.extensions['codex.liteMaterial'].swing;
 for(const t of a.tracks.filter(t=>t.extensions?.['codex.harmony']?.role==='upper')){
  const source=a.notes.filter(n=>n.trackId===t.id);if(!source.length)continue;
  const region=a.extensions?.['codex.harmonyContext']?.regions.find(r=>r.sourceTrackIds.includes(t.id));if(!region)continue;
  const pitches=[...new Set(source.map(n=>n.pitch))],pattern=feel==='clave'?[0,1440,2880,4800,5760]:feel==='bossa'||feel==='samba'?[0,960,3360,3840,5760,6720]:swing?[640,1920,2880,4480,5760,6720]:feel==='sync'||feel==='late'?[480,1200,1920,3360,4320,5040,5760,7200]:[0,1920,3840,5760];
  a.notes=a.notes.filter(n=>n.trackId!==t.id);let serial=0;
  for(let base=Math.floor(region.startTick/(2*BAR))*2*BAR;base<region.endTick;base+=2*BAR)for(const offset of pattern){const tick=base+offset;if(tick<region.startTick||tick>=region.endTick)continue;for(const pitch of pitches)a.notes.push({id:t.id+'-comp-'+serial++,trackId:t.id,startTick:tick,durationTicks:Math.min(swing?480:feel==='drive'?720:360,region.endTick-tick),pitch,velocity:source[0].velocity*.9});}
 }
 return a;
}
