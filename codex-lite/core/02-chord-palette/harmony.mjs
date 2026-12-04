import {newSwatches} from '../src/library/harmonies.mjs?v=1.3.2-6114aaafbe80';
import {performancePrograms,performProgram} from '../src/library/sound.mjs?v=1.3.2-6114aaafbe80';
import {validateBlueprintState} from './blueprint-validation.mjs?v=1.3.2-6114aaafbe80';
import {writeContext,CONTEXT_KEY} from '../src/harmony-bridge.mjs?v=1.3.2-6114aaafbe80';
import {blank,clone,uid,clamp,random,curveAt,allPresets as presets,sliceNote} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
import {validateAsset} from '../src/validation.mjs?v=1.3.2-6114aaafbe80';

export const groups=['精選','光與空氣','溫柔與記憶','夢境與曖昧','張力與異色','安定與留白','私人收藏'];
const recipes=[
 ['晨光',[0,4,7],1,'#edbd68','乾淨的起點'],['開窗',[0,4,7,14],1,'#efdba0','上方多一束光'],['透明',[0,7,12],1,'#b5d2cd','稀疏而開闊'],['水面',[0,2,7],1,'#82bbb7','輕微的波紋'],['春風',[0,4,7,9],1,'#bfd3a3','柔軟的空隙'],
 ['舊照片',[0,4,7,11],2,'#d89b84','明亮裡的一點距離'],['雨滴',[0,3,7],2,'#aaaec8','沉靜的三個聲音'],['未寄出的信',[0,3,7,10],2,'#c08f9f','含蓄的層次'],['琥珀',[0,3,7,10,14],2,'#c69460','細膩地重疊'],['午後',[0,4,7,9,14],2,'#d4bd86','舒展而溫潤'],
 ['漂浮',[0,4,7,11,14],3,'#a9bdcf','不急著落地'],['霧玻璃',[0,3,7,10,17],3,'#b2b6b4','遠處仍有聲音'],['星體',[0,5,10],3,'#9497b9','彼此保持距離'],['月光邊緣',[0,4,7,11,18],3,'#a4b4d8','光亮裡的異質感'],['薄冰',[0,5,7],3,'#c4d9dc','暫時懸在這裡'],
 ['問號',[0,4,7,10],4,'#d8a15f','聽聽下一格會怎樣'],['未說完',[0,5,7,10],4,'#bda4c6','把句點留給你'],['暗門',[0,3,6,10],4,'#9c9cab','收攏的陰影'],['異世界',[0,4,8],4,'#bca6b8','模糊了方向'],['裂縫',[0,3,6,9],4,'#c88f79','聚集的張力'],['玻璃碎片',[0,1,7],4,'#d291a4','刻意保留摩擦'],
 ['回家',[0,4,7,9],5,'#a7bea0','依旋律尋找落點'],['地平線',[0,12],5,'#b8ab89','只留一條遠方'],['呼吸',[],5,'#e5e0d8','真正的安靜'],['潮汐的縫',[0,7,14,20],3,'#90b9bf','兩層開放的距離']
];
export const swatches=recipes.map(([name,intervals,group,color,hint],i)=>({id:`swatch-${i}`,name,intervals,group:groups[group],color,hint,anchor:48}));
export const featured=[0,5,7,8,10,12,15,20,21,23];
export const performances=[['held','平塗','一起發聲，留下尾韻'],['flow','雨落','低處到高處依序浮現'],['ripple','漣漪','輕重交錯的重複'],['alternate','搖擺','低音與上方交替'],['space','留白','只在幾處留下顏色'],['breath','呼吸','緩慢進入、逐步離開'],['cut','切光','短促與切分的光點']];
export const allSwatches=[...swatches,...newSwatches],allPerformances=[...performances,...performancePrograms.map(p=>[p.id,p.name,p.description])];
export const defaults={spread:'close',density:'original',inversion:0,bassOn:true,bassPitch:36,bassGain:.25,gain:.44,velocity:.59,patchId:'codex-amber',performance:'held'};
export function newProject(source=blank('尚未放入旋律')){
 return {format:'codex-harmony-project',version:1,id:uid('harmony'),title:'未命名的配色',source:clone(source),regions:[],selectedTick:0,mode:source.assistance?.mode==='zero-gravity'?'zero':source.assistance?.mode??'greenhouse',magnet:true,pitchSnap:source.assistance?.pitchSnap==='chromatic'?'chromatic':'off',timeSnapTicks:source.assistance?.timeSnapTicks??240,seed:137,groove:null,versions:[],privateSwatches:[]};
}
export const fingerprint=p=>JSON.stringify(p);
export function voicing(pitches,settings={}){
 const s={...defaults,...settings};let out=[...pitches].sort((a,b)=>a-b);
 if(s.density==='thin'&&out.length>2)out=out.filter((_,i)=>i!==1); // keeps highest characteristic extension
 if(s.density==='thick'&&out.length)out.push(out[0]+12);
 out=out.map((p,i)=>p+(s.spread==='open'&&i%2?12:s.spread==='wide'&&i%2?24:0));
 for(let i=0;i<s.inversion&&out.length;i++){out.sort((a,b)=>a-b);out[0]+=12;}
 return [...new Set(out.map(p=>clamp(p,0,127)))].sort((a,b)=>a-b);
}
export function materialize({startTick=0,durationTicks=3840,pitches=[],settings={},id=uid('region'),name='混合的顏色',color='#adbbc0',seed=1,swatchId=null}){
 const s={...defaults,...clone(settings)},upper=voicing(pitches,s),notes=[];let serial=0;
 const add=(pitch,tick,duration,velocity,role)=>{if(tick>=durationTicks||duration<=0)return;notes.push({id:`${id}-n${serial++}`,role,startTick:startTick+tick,durationTicks:Math.max(1,Math.min(Math.round(duration),durationTicks-tick)),pitch,velocity:clamp(velocity,.01,1)});};
 const v=s.velocity/Math.sqrt(Math.max(1,upper.length)/3),bass=s.bassOn&&upper.length;
 const chord=(t,d,f=1)=>upper.forEach(p=>add(p,t,d,v*f,'upper'));
 if(performProgram(s.performance,upper,s.bassPitch,bass,durationTicks,add,v)){}
 else if(s.performance==='held'||s.performance==='breath'){chord(0,durationTicks*(s.performance==='breath'?.82:.94),s.performance==='breath'?.78:1);if(bass)add(s.bassPitch,0,durationTicks*.9,v*.86,'bass');}
 else if(s.performance==='flow'){for(let t=0;t<durationTicks;t+=480){if(upper.length)add(upper[(t/480)%upper.length],t,Math.min(1100,durationTicks-t),v*(t%960?.9:1),'upper');}if(bass)add(s.bassPitch,0,durationTicks*.85,v*.8,'bass');}
 else if(s.performance==='ripple'){for(let t=0;t<durationTicks;t+=960)chord(t,690,t%1920?.76:1);if(bass)for(let t=0;t<durationTicks;t+=1920)add(s.bassPitch,t,1536,v*.8,'bass');}
 else if(s.performance==='alternate'){for(let t=0;t<durationTicks;t+=1920){if(bass)add(s.bassPitch,t,840,v*.9,'bass');chord(t+960,720,.86);}}
 else if(s.performance==='space'){chord(Math.min(240,durationTicks-1),Math.min(720,durationTicks/2),.85);if(durationTicks>2400)chord(Math.round(durationTicks*.7),480,.66);if(bass)add(s.bassPitch,0,Math.min(720,durationTicks),v*.7,'bass');}
 else {for(let t=240;t<durationTicks;t+=1440)chord(t,240,t%2880?.8:1);if(bass)for(let t=0;t<durationTicks;t+=1920)add(s.bassPitch,t,420,v*.85,'bass');}
 return {id,startTick,durationTicks,name,color,swatchId,seed,pitches:clone(pitches),settings:s,notes};
}
export function regionFromSwatch(w,startTick,durationTicks,settings={},anchor=w.anchor??48){
 return materialize({startTick,durationTicks,pitches:w.fixedPitches??w.intervals.map(n=>anchor+n),name:w.name,color:w.color,swatchId:w.id,settings:{...defaults,bassPitch:anchor-12,...w.settings,...settings}});
}
export function uniqueId(wanted,used){let id=wanted;while(used.has(id))id+='-h';used.add(id);return id;}
export function compose(project,{harmonyOnly=false,listen='ensemble',includeGroove=false}={}){
 if(!project.regions.length&&!harmonyOnly&&listen!=='harmony'&&!includeGroove)return clone(project.source);
 const source=project.source,a=harmonyOnly||listen==='harmony'?{format:'wild-music',version:'0.1.0',kind:'melody',id:`${project.id}-harmony`,title:project.title+'・和聲',ppq:960,tempoBpm:source.tempoBpm,meter:[4,4],lengthTicks:source.lengthTicks,tracks:[],patches:[],notes:[],assistance:{mode:'zero-gravity',pitchSnap:'off',timeSnapTicks:0,rootPitchClass:0,scaleIntervals:[0,1,2,3,4,5,6,7,8,9,10,11]}}:clone(source);
 if(listen!=='melody'){
  const ti=new Set(a.tracks.map(t=>t.id)),pi=new Set(a.patches.map(p=>p.id)),ni=new Set(a.notes.map(n=>n.id));
  for(const r of project.regions){
   const tracks={};
   for(const role of ['upper','bass']){
    const recorded=r.patchSnapshot?.[role==='bass'?'bass':'upper'];const patch=clone(recorded&&(role==='bass'||recorded.id===r.settings.patchId)?recorded:presets.find(p=>p.id===(role==='bass'?'codex-whisper':r.settings.patchId))??presets[2]);
    patch.id=uniqueId(`${r.id}-${role}-patch`,pi);a.patches.push(patch);
    const id=uniqueId(`${r.id}-${role}`,ti);tracks[role]=id;
    a.tracks.push({id,name:r.name+(role==='bass'?'・底色':'・上方'),patchId:patch.id,gain:role==='bass'?r.settings.bassGain:r.settings.gain,extensions:{'codex.harmony':{role,regionId:r.id}}});
   }
   for(const n of r.notes){const {role,...note}=clone(n);note.id=uniqueId(n.id,ni);note.trackId=tracks[role];a.notes.push(note);}
  }
 }
 if(!a.tracks.length){const patch=clone(presets[2]);a.patches.push(patch);a.tracks.push({id:'silence',name:'留白',patchId:patch.id,gain:0});}
 if(project.regions.length||harmonyOnly){a.id=`${project.id}-${listen}`;a.title=project.title;}
 if(includeGroove)a.extensions={...a.extensions,'codex.groove':clone(project.groove??{version:1,enabled:false})};
 if(project.blueprint?.version===1&&project.regions.length&&listen!=='melody')a.extensions={...a.extensions,[CONTEXT_KEY]:writeContext(a,project.regions)};
 return a;
}
export function replaceRegions(p,regions){
 const out=clone(p);
 for(const r of regions){
  if(r.startTick<0||r.durationTicks<1||r.startTick+r.durationTicks>p.source.lengthTicks)throw Error('顏色超出畫布，請縮短或移位');
  out.regions=out.regions.filter(old=>old.id!==r.id&&(old.startTick>=r.startTick+r.durationTicks||old.startTick+old.durationTicks<=r.startTick));out.regions.push(clone(r));
 }
 out.regions.sort((a,b)=>a.startTick-b.startTick);return out;
}
export function moveRegion(r,startTick,durationTicks=r.durationTicks){
 const out=clone(r),delta=startTick-r.startTick,end=startTick+durationTicks;out.startTick=startTick;out.durationTicks=durationTicks;
 out.notes=out.notes.map(n=>sliceNote({...n,startTick:n.startTick+delta},startTick,end)).filter(Boolean);return out;
}
export function blend(a,b,operation){
 const unique=x=>[...new Set(x)].sort((a,b)=>a-b),aa=unique(a),bb=unique(b),common=aa.filter(x=>bb.includes(x)),extra=bb.find(x=>!aa.includes(x));
 if(operation==='common'){if(!common.length)throw Error('這兩色沒有相同高度的聲音，試試加入或交換');return common;}
 if(operation==='add'){if(extra===undefined)throw Error('B 的聲音已全部在 A 裡');return unique([...aa,extra]);}
 if(operation==='swap'){if(extra===undefined||!aa.length)throw Error('目前沒有可交換的不同聲音');return unique([...aa.slice(0,-1),extra]);}
 if(!aa.length)throw Error('已經是留白');return aa.slice(0,-1);
}
export function contextSamples(p,start,duration){
 const end=start+duration,result=[];
 for(const n of p.source.notes){const lo=Math.max(start,n.startTick),hi=Math.min(end,n.startTick+n.durationTicks);if(hi<=lo)continue;
  for(let i=0;i<5;i++){const t=lo+(hi-lo)*(i+.5)/5;result.push({pitch:n.pitch+curveAt(n,t-n.startTick),weight:(hi-lo)/5*n.velocity});}
 }return result;
}
const pcDistance=(a,b)=>Math.min(((a-b)%12+12)%12,((b-a)%12+12)%12);
export function candidates(p,start,duration,seed=p.seed){
 const rng=random(seed),samples=contextSamples(p,start,duration),prev=p.regions.filter(r=>r.startTick+r.durationTicks<=start).at(-1),next=p.regions.find(r=>r.startTick>=start+duration),root=p.source.assistance?.rootPitchClass??0,mode=p.mode;
 const pool=[];
 for(const w of swatches.filter(w=>w.intervals.length&&w.name!=='回家'))for(let trans=0;trans<12;trans++){
  const anchor=48+trans,pitches=w.intervals.map(n=>n+anchor),weight=samples.reduce((s,n)=>s+n.weight,0)||1;
  const melody=samples.reduce((s,n)=>s+Math.min(...pitches.map(x=>pcDistance(n.pitch,x)))*n.weight,0)/weight;
  const connection=([...(prev?.pitches??[]),...(next?.pitches??[])]).reduce((s,n)=>s+Math.min(...pitches.map(x=>Math.abs(x-n))),0)/Math.max(1,(prev?.pitches.length??0)+(next?.pitches.length??0));
  const borrowed=w.intervals.some(n=>!(p.source.assistance?.scaleIntervals??[0,2,4,5,7,9,11]).includes((n+trans-root+12)%12));
  pool.push({w,anchor,pitches,melody,connection,borrowed,noise:rng()*.4});
 }
 const choose=(kind,exclude)=>pool.filter(c=>!exclude.has(JSON.stringify(c.pitches))).sort((a,b)=>score(a,kind)-score(b,kind))[0];
 function score(c,kind){
  const base=(p.magnet&&mode!=='zero'?c.melody*(mode==='wild'?.5:2)+c.connection*.22:0)+c.noise;
  if(kind===0)return base+(c.w.group==='張力與異色'?2:0)+(mode==='greenhouse'&&c.borrowed?.4:0);
  if(kind===1)return base*.5+(c.w.group==='張力與異色'?-2:2)+Math.abs(c.anchor-(prev?.pitches[0]??48))*.04;
  return base*.65+(c.w.group==='夢境與曖昧'?-3:2)+Math.abs(c.anchor-48-root)*.12;
 }
 const used=new Set(),labels=['自然延續','換個方向','保留懸念'];
 return labels.map((label,i)=>{const c=choose(i,used);used.add(JSON.stringify(c.pitches));const region=regionFromSwatch(c.w,start,duration,{},c.anchor);region.seed=seed;return {label,reason:(i===0?'照顧旋律與前後的距離':i===1?'換一種重心，保留對比':'延伸上方的聲音，不急著結束')+(c.borrowed?' · 借色':''),region,sourceRevision:fingerprint(p),seed};});
}
export const sketchNames=['一問一答','繞一圈回家','一直漂浮','日光下的陰影','慢慢下沉','只有兩種顏色','突然轉身','不說完'];
const plans=[[[16,0],[7,5],[15,7],[21,0]],[[0,0],[9,5],[16,7],[21,0]],[[10,0],[12,2],[11,0],[14,5]],[[0,0],[7,0],[13,5],[8,2]],[[5,0],[8,0],[11,0],[10,0]],[[9,0],[12,2],[9,0],[12,2]],[[0,0],[9,5],[20,1],[23,0]],[[10,0],[14,5],[16,7],[23,0]]];
export function sketch(p,index,seed=p.seed){
 const rng=random(seed),plan=plans[index],size=Math.ceil(p.source.lengthTicks/4),shift=seed%3===0?Math.floor(rng()*5):0;
 return plan.flatMap(([wi,root],i)=>{const start=i*size;if(start>=p.source.lengthTicks)return[];const w=swatches[wi],r=regionFromSwatch(w,start,Math.min(size,p.source.lengthTicks-start),{},48+(root+shift)%12);r.seed=seed;if(index===4){r.settings.bassPitch=43-i*2;return [materialize({...r})];}return [r];});
}
export function validateProject(p,schema){
 if(p?.format!=='codex-harmony-project'||p.version!==1)throw Error('不是支援的和聲專案版本');
 if(typeof p.id!=='string'||typeof p.title!=='string'||!Array.isArray(p.regions)||p.regions.length>256||!Array.isArray(p.versions)||p.versions.length>3||!Array.isArray(p.privateSwatches)||p.privateSwatches.length>512)throw Error('專案結構或大小不正確');
 validateAsset(p.source,schema);
 function regions(rs){const ids=new Set();let end=0;for(const r of [...rs].sort((a,b)=>a.startTick-b.startTick)){
  if(typeof r.id!=='string'||ids.has(r.id)||!Number.isInteger(r.startTick)||!Number.isInteger(r.durationTicks)||r.durationTicks<1||r.startTick<end||r.startTick+r.durationTicks>p.source.lengthTicks||!Array.isArray(r.notes)||!Array.isArray(r.pitches)||r.pitches.length>24||r.pitches.some(x=>!Number.isFinite(x)||x<0||x>127))throw Error('色格時間、ID 或音群不正確');
  ids.add(r.id);end=r.startTick+r.durationTicks;
  if(!r.settings||![r.settings.gain,r.settings.bassGain,r.settings.velocity].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error('色格音量不正確');
  for(const n of r.notes)if(!['bass','upper'].includes(n.role)||n.startTick<r.startTick||n.startTick+n.durationTicks>end)throw Error('色格音符時間或角色不正確');
 }validateAsset(compose({...p,regions:rs}),schema);}
 regions(p.regions);for(const v of p.versions){if(!Array.isArray(v.regions))throw Error('版本資料損毀');regions(v.regions);}
 validateBlueprintState(p,schema,validateProject);
 return p;
}
