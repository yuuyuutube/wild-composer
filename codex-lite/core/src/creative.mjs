import {newStamps,newStrategies,newSketches,strategyPattern} from './library/melodies.mjs?v=1.3.2-6114aaafbe80';
import {guidePitch,settings as harmonySettings,contextAt} from './harmony-context.mjs?v=1.3.2-6114aaafbe80';
import {clone,clamp,snapPitch,random,eraseRange,allPresets as presets} from './domain.mjs?v=1.3.2-6114aaafbe80';
export const VERSION='1.1.0';
export const characters=['小跳步','嘆息','仰望','徘徊','水波','猶豫','奔跑','墜落','呼吸','未完待續'];
const contours=[[0,1,0,2,1,3],[3,2,1,0],[0,1,3,4],[0,1,0,-1,0],[0,2,3,2,0,-1],[0,1,0,2],[0,1,2,1,3,4,3,5],[4,3,0,-2],[0,1,0],[0,2,1,3]];
const rhythms=[[0,480,960,1920,2400,2880],[0,960,1920,2880],[0,720,1440,2400],[0,480,1440,2400,2880],[0,720,1440,2160,2880,3360],[0,480,1920,3000],[0,240,720,960,1440,1920,2400,2880],[0,240,720,1440],[0,1440,2880],[0,720,1920,2880]];
const defs=[
 ['主角','山丘',[0,1,3,1,0],[0,960,1440,2400,2880]],['主角','階梯',[0,1,2,3],[0,960,1920,2880]],['主角','問句',[0,2,1,3],[0,720,1920,2880]],['主角','答句',[3,1,2,0],[0,960,1920,2880]],
 ['背景','地平線',[0],[0]],['背景','心跳',[0,0,0,0],[0,480,1920,2400]],['背景','雨滴',[0,2,1],[480,1920,3120]],['背景','星空',[0,4,2],[240,1680,3000]],
 ['裝飾','閃光',[2,3],[1440,1680]],['裝飾','漣漪',[0,0,0,0],[0,720,1440,2160]],['裝飾','花瓣',[0,1,-1,0],[960,1200,1440,1920]],['裝飾','拖尾',[0,1,2],[1920,2400,2880]],
 ['結構','開場',[0,2,1],[480,1440,2400]],['結構','鋪陳',[0,0,1,1,2,3],[0,960,1920,2400,2880,3120]],['結構','轉折',[0,2,-2,1],[0,720,1920,2640]],['結構','句點',[2,0],[0,960]]
];
export const stamps=defs.map(([role,name,pitches,times],i)=>({id:`stamp-${i}`,role,name,pitches,times,lengthTicks:3840}));
export const sketches=[['一問一答','提出一句','留白','回應','停留'],['小小旅程','出發','探索','轉折','回到動機'],['層層堆疊','單一主角','加入背景','輕放裝飾','一起呼吸'],['無限循環','動機','重複','改一點','接回開頭'],['逐漸甦醒','安靜','短音','加入律動','展開'],['暴風雨','平靜','聚集','密集','再留白'],['捉迷藏','主角','回答','主角','回答'],['留白練習','短句','留白','一個音','留白']];
export const allStamps=[...stamps,...newStamps],allCharacters=[...characters,...newStrategies.map(s=>s.name)],allSketches=[...sketches,...newSketches.map(s=>[s.name,...s.labels])];
export const fingerprint=a=>JSON.stringify(a);
function degree(p,d,a){if(a.pitchSnap!=='scale')return snapPitch(p+d*2,a);const allowed=Array.from({length:128},(_,i)=>i).filter(i=>a.scaleIntervals.includes(((i-a.rootPitchClass)%12+12)%12));const base=snapPitch(p,a);return allowed[clamp(allowed.indexOf(base)+d,0,allowed.length-1)];}
export function candidate(asset,{seed=1,character=0,stamp=null,startTick=0,lengthTicks=3840,anchor=60,trackId=asset.tracks[0].id,magnet=true,role='主角',patchId=null,velocity=1,intent='靈感',reference=[],harmony=true}={}){
 if(!Number.isFinite(lengthTicks)||lengthTicks<240||!Number.isFinite(startTick)||startTick<0||startTick+lengthTicks>asset.lengthTicks)throw Error('這裡放不下完整樂句：請縮短、往前移，或先延長畫布。');
 const rnd=random(seed),template=stamp||(character>=characters.length?strategyPattern(character-characters.length,seed,reference):null)||{id:`dice-${character}`,pitches:contours[character],times:rhythms[character],role,lengthTicks:3840};role=template.role;
 let track=asset.tracks.find(t=>t.id===trackId)||asset.tracks[0],newTrack=null;
 if(role==='背景'||role==='裝飾'){const name=role==='背景'?'背景':'裝飾';track=asset.tracks.find(t=>t.name===name);if(!track){if(asset.tracks.length>=128)throw Error('聲部已滿，請改用既有圖層。');newTrack={id:`creative-${role}-${seed}`,name,patchId:patchId||(role==='背景'?'codex-mist':'codex-glass'),gain:.65};track=newTrack;}}
 const chosenPatch=patchId||track.patchId;
 if(!newTrack&&chosenPatch!==track.patchId){newTrack={...clone(track),id:`creative-patch-${seed}`,patchId:chosenPatch,name:track.name+' · 新音色'};track=newTrack;}
 let base=anchor;if(magnet){if(role==='背景')base=anchor-12;if(role==='裝飾')base=anchor+12;}
 const factor=lengthTicks/(template.lengthTicks||3840),snap=asset.assistance.timeSnapTicks;
 let start=snap?Math.round(startTick/snap)*snap:startTick;if(start+lengthTicks>asset.lengthTicks)start=startTick;
 let notes=template.pitches.map((d,i)=>{
  let pos=Math.round(template.times[i]*factor),dur=Math.round((template.durations?.[i]??Math.min(720,(template.times[i+1]??template.lengthTicks??3840)-template.times[i])*.72)*factor);
  if(template.name==='地平線')dur=Math.round(2880*factor);
  if(template.name==='句點'&&i===1)dur=Math.round(1440*factor);
  if(role==='裝飾')dur=Math.min(dur,Math.round(240*factor));
  if(!stamp&&character<characters.length){if(i===template.pitches.length-1)d+=(seed%3)-1;if(i%2&&seed%2){pos+=120;if(snap)pos=Math.round(pos/snap)*snap;pos=Math.min(pos,lengthTicks-1);}}
  if(snap){pos=Math.min(lengthTicks-1,Math.round(pos/snap)*snap);dur=Math.max(1,Math.round(dur/snap)*snap);}
  let p=degree(base,d,asset.assistance);if(asset.assistance.pitchSnap==='off')p+=.15+(rnd()-.5)*.3;
  return {id:`creative-${seed}-${i}`,trackId:track.id,startTick:start+pos,durationTicks:Math.max(1,Math.min(dur,lengthTicks-pos)),pitch:clamp(p,1,126),velocity:clamp((role==='背景'?.45:role==='裝飾'?.38:.7)*(template.velocities?.[i]??(template.name==='漣漪'?(.8**i):(.85+rnd()*.25)))*velocity,0,1),extensions:{'codex.inspiration':{version:VERSION,seed,template:template.id,intent,...(template.id.startsWith('l01-')?{materialVersion:1}:{} )}}};
 });
 if(intent!=='靈感'){
  if(!reference.length)throw Error('先選取一段旋律，才能接續、回應、裝飾或變奏。');
  const ref=[...reference].sort((a,b)=>a.startTick-b.startTick),first=ref[0].startTick,span=Math.max(...ref.map(n=>n.startTick+n.durationTicks))-first;
  if(intent==='接續')notes.forEach(n=>n.pitch=snapPitch(clamp(ref.at(-1).pitch+(n.pitch-base)*.5,1,126),asset.assistance));
  if(intent==='回應'||intent==='變奏'||intent==='裝飾')notes=ref.filter((_,i)=>intent==='裝飾'?i%2===0:true).map((n,i)=>{const out=clone(n);out.id=`creative-${seed}-context-${i}`;delete out.sourceStrokeId;out.trackId=track.id;out.startTick=start+Math.round((n.startTick-first)/Math.max(1,span)*lengthTicks*.8);out.durationTicks=Math.max(1,Math.min(Math.round(n.durationTicks/span*lengthTicks*.7),start+lengthTicks-out.startTick));out.pitch=snapPitch(clamp(n.pitch+(intent==='回應'?-5:intent==='裝飾'?12:(i===ref.length-1?2:0)),1,126),asset.assistance);if(out.pitchCurve){const ratio=out.durationTicks/n.durationTicks;const points=new Map(out.pitchCurve.map(p=>[Math.round(p.tickOffset*ratio),p.semitones]));out.pitchCurve=[...points].map(([tickOffset,semitones])=>({tickOffset,semitones}));const bends=out.pitchCurve.map(p=>p.semitones);out.pitch=clamp(out.pitch,-Math.min(0,...bends),127-Math.max(0,...bends));}out.velocity*=intent==='裝飾'?.45:.8;out.extensions={...out.extensions,'codex.inspiration':{version:VERSION,seed,intent,source:n.id}};return out;});
 }
 if(asset.assistance.pitchSnap==='off'&&!stamp&&intent==='靈感'){notes.forEach(n=>{n.pitchCurve=[{tickOffset:0,semitones:0},{tickOffset:n.durationTicks,semitones:.35}];});}
 if(magnet&&role==='裝飾')notes=notes.filter((n,i)=>i===0||!asset.notes.some(old=>Math.abs(old.pitch-n.pitch)<5&&old.startTick<n.startTick+n.durationTicks&&old.startTick+old.durationTicks>n.startTick));
 const harmonyContext=harmonySettings(asset);if(harmony&&harmonyContext?.enabled&&harmonyContext.strength!=='free'&&asset.assistance.mode!=='zero-gravity')notes=notes.map(n=>{const r=contextAt(harmonyContext.regions,n.startTick);return r&&r.confidence!=='unknown'&&r.corePitchClasses.length?{...n,pitch:guidePitch(asset,n.pitch,n.startTick)}:n;});
 const patch=asset.patches.find(p=>p.id===chosenPatch)||presets.find(p=>p.id===chosenPatch);if(!patch)throw Error('找不到音色');
 if(newTrack)newTrack.patchId=chosenPatch;
 return {base:fingerprint(asset),seed,notes,newTrack,patch:clone(patch),trackId:track.id,startTick:start,endTick:start+lengthTicks,role,name:template.name||characters[character],version:VERSION};
}
export function acceptCandidate(asset,draft,mode='疊加'){
 if(draft.base!==fingerprint(asset))throw Error('作品或設定已改變，請重新預覽再留下。');
 const a=clone(asset);if(draft.newTrack)a.tracks.push(clone(draft.newTrack));if(!a.patches.some(p=>p.id===draft.patch.id))a.patches.push(clone(draft.patch));a.tracks.find(t=>t.id===draft.trackId).patchId=draft.patch.id;
 if(mode==='取代')a.notes=eraseRange(a.notes,draft.trackId,draft.startTick,draft.endTick);
 a.notes.push(...clone(draft.notes));return a;
}

export const characterShapes=contours;
export const characterRhythms=rhythms;
