import {readContext,CONTEXT_KEY} from './harmony-bridge.mjs?v=1.3.2-6114aaafbe80';
import {clone,uid,blank,presets,snapPitch,compileStroke,clamp,sliceNote,curveAt} from './domain.mjs?v=1.3.2-6114aaafbe80';
import {regionFromSwatch,compose,newProject} from '../02-chord-palette/harmony.mjs?v=1.3.2-6114aaafbe80';
export const KEY='codex.harmonyGuide';
const pc=p=>((Math.round(p)%12)+12)%12;
export const backdropCards=[['pop-loop','開窗',[[48,0],[55,0],[57,1],[53,0]]],['nostalgic','舊照片',[[48,0],[57,1],[53,0],[55,0]]],['minor-start','獨行',[[57,1],[53,0],[48,0],[55,0]]],['canon-variant','小小旅程',[[48,0],[55,0],[57,1],[52,1],[53,0],[48,0],[50,1],[55,0]]],['royal','青春的陰影',[[53,2],[55,3],[52,4],[57,4]]],['city-night','深夜散步',[[53,2],[52,3],[57,4],[48,3]]],['return-home','回家的路',[[50,4],[55,3],[48,2],[48,2]]]];
const recipes=[[0,4,7],[0,3,7],[0,4,7,11],[0,4,7,10],[0,3,7,10]];
export function cardAsset(id,performance='held',length){const c=backdropCards.find(c=>c[0]===id);if(!c)throw Error('找不到伴奏');const p=newProject();p.source.lengthTicks=length??c[2].length*3840;p.title=c[1];p.regions=c[2].flatMap(([root,type],i)=>{const start=i*p.source.lengthTicks/c[2].length,a=Math.round(start),b=Math.round((i+1)*p.source.lengthTicks/c[2].length);return [regionFromSwatch({id:c[0],name:c[1]+' '+(i+1),color:['#cbb58e','#9fbcb5','#b6adc8','#b9c8a3'][i%4],intervals:recipes[type]},a,b-a,{performance,gain:.3,bassGain:.18},root)];});return {asset:compose(p,{harmonyOnly:true}),regions:p.regions.map(r=>({startTick:r.startTick,endTick:r.startTick+r.durationTicks,corePitchClasses:[...new Set(r.pitches.map(pc))],label:r.name,color:r.color,source:'preset',confidence:'known',sourceTrackIds:[]}))};}
export function estimateRegions(a,trackIds,windowTicks=3840){const result=[];for(let start=0;start<a.lengthTicks;start+=windowTicks){const end=Math.min(a.lengthTicks,start+windowTicks),ns=a.notes.filter(n=>trackIds.includes(n.trackId)&&n.startTick<end&&n.startTick+n.durationTicks>start);if(!ns.length)continue;const free=ns.some(n=>Math.abs(n.pitch-Math.round(n.pitch))>.03||n.pitchCurve?.some(p=>Math.abs(p.semitones)>.03));result.push({startTick:start,endTick:end,corePitchClasses:free?[]:[...new Set(ns.map(n=>pc(n.pitch)))],label:free?'自由音群（估計）':'音群（估計）',confidence:free?'unknown':'estimated',source:'inferred',sourceTrackIds:clone(trackIds),color:'#adc2b4'});}return result;}
export function contextAt(regions,tick){return regions.find(r=>tick>=r.startTick&&tick<r.endTick)??null;}
export function settings(a){const g=a.extensions?.[KEY];if(!g||g.version!==1||!Array.isArray(g.trackIds)||!g.trackIds.every(id=>a.tracks.some(t=>t.id===id))||!Array.isArray(g.regions)||g.regions.length>4096)return null;let end=0;for(const r of g.regions){if(!Number.isInteger(r.startTick)||!Number.isInteger(r.endTick)||r.startTick<end||r.endTick<=r.startTick||r.endTick>a.lengthTicks||!Array.isArray(r.corePitchClasses)||!r.corePitchClasses.every(p=>Number.isInteger(p)&&p>=0&&p<12))return null;end=r.endTick;}return g;}
export function locked(a,id){return settings(a)?.trackIds.includes(id)??false;}
export function guidePitch(a,pitch,tick,{low=0,high=127}={}){const g=settings(a),fallback=()=>snapPitch(pitch,a.assistance);if(!g?.enabled||g.strength==='free'||a.assistance.mode==='zero-gravity')return fallback();const r=contextAt(g.regions,tick);if(!r?.corePitchClasses.length||r.confidence==='unknown')return fallback();let candidates=[];for(let p=Math.max(0,Math.ceil(low));p<=Math.min(127,high);p++)if(r.corePitchClasses.includes(pc(p)))candidates.push(p);if(!candidates.length)return fallback();const near=candidates.sort((x,y)=>Math.abs(x-pitch)-Math.abs(y-pitch)||x-y)[0];if(g.strength==='strong')return near;if(g.strength==='flow')return tick%960<240||Math.abs(near-pitch)<.7?near:fallback();return Math.abs(near-pitch)<.3?near:pitch;}
export function guidedStroke(stroke,a,options={}){
 const g=settings(a),begin=stroke.startTick+Math.min(...stroke.points.map(p=>p.x))*(stroke.endTick-stroke.startTick),end=stroke.startTick+Math.max(...stroke.points.map(p=>p.x))*(stroke.endTick-stroke.startTick);
 if(!g?.enabled||g.strength==='free'||a.assistance.mode==='zero-gravity'||!g.regions.some(r=>r.confidence!=='unknown'&&r.corePitchClasses.length&&r.startTick<=end&&r.endTick>begin))return compileStroke(stroke,a.assistance,options);
 const ns=compileStroke(stroke,{...a.assistance,pitchSnap:'off'},options),out=[];
 for(const n of ns){const next={...n,pitch:guidePitch(a,n.pitch,n.startTick,{low:stroke.pitchLow,high:stroke.pitchHigh})},last=out.at(-1);
  if(stroke.brushId==='pencil'&&last&&last.pitch===next.pitch&&last.startTick+last.durationTicks===next.startTick)last.durationTicks+=next.durationTicks;else out.push(next);
 }return out;
}
export function melodyOnly(a){const out=clone(a),ids=new Set(settings(a)?.trackIds??[]);if(!ids.size)return out;out.tracks=out.tracks.filter(t=>!ids.has(t.id));out.notes=out.notes.filter(n=>!ids.has(n.trackId));out.strokes=(out.strokes??[]).filter(s=>!ids.has(s.trackId));out.patches=out.patches.filter(p=>out.tracks.some(t=>t.patchId===p.id));delete out.extensions[KEY];delete out.extensions[CONTEXT_KEY];return out;}
export function attachBackdrop(base,source,trackIds,{regions=null,newWork=false,extend=false}={}){if(!trackIds.length||trackIds.some(id=>!source.tracks.some(t=>t.id===id)))throw Error('請指定至少一個伴奏聲部');let out=newWork?clone(source):removeBackdrop(base);if(!newWork){if(source.lengthTicks>out.lengthTicks&&!extend)throw Error('伴奏較長，請明確延長畫布或建立新作品');for(const key of ['tracks','patches','notes','strokes']){const ids=new Set((out[key]??[]).map(x=>x.id));if((source[key]??[]).some(x=>ids.has(x.id)))throw Error('來源 ID 與目前作品碰撞，請建立新作品以保留所有未知引用');out[key]=[...(out[key]??[]),...clone(source[key]??[])];}if(extend)out.lengthTicks=Math.max(out.lengthTicks,source.lengthTicks);}
 if(newWork){out.id=uid('work');out.title=source.title+'・旋律練習';}
 const tid=uid('melody');out.tracks.push({id:tid,name:'新的旋律',patchId:out.patches[0].id,gain:.8});
 const inferred=regions??readContext(source,trackIds)??estimateRegions(source,trackIds);(out.extensions??={})[KEY]={version:1,source:clone(source),trackIds:clone(trackIds),regions:clone(inferred),enabled:true,visible:true,strength:'flow',live:false};return out;}
export function removeBackdrop(a){if(!settings(a))return clone(a);return melodyOnly(a);}
export function recordedNotes(points,a,trackId){
 if(points.length<2)return[];const result=[],length=a.lengthTicks;let chunk=[];
 const flush=()=>{if(chunk.length<2)return;const start=Math.min(length-1,Math.floor(chunk[0].tick)),end=Math.max(start+1,Math.min(length,Math.ceil(chunk.at(-1).tick))),pitch=chunk[0].pitch,map=new Map(chunk.map(p=>[clamp(Math.round(p.tick-start),0,end-start),p.pitch-pitch]));map.set(0,0);result.push({id:uid('take-note'),trackId,startTick:start,durationTicks:end-start,pitch,velocity:.65,pitchCurve:[...map].sort((a,b)=>a[0]-b[0]).map(([tickOffset,semitones])=>({tickOffset,semitones}))});chunk=[];};
 const sorted=points.filter(p=>Number.isFinite(p.tick)&&Number.isFinite(p.pitch)&&p.tick>=0).sort((a,b)=>a.tick-b.tick);if(sorted.length<2)return[];
 chunk=[{...sorted[0],tick:sorted[0].tick%length}];
 for(let i=1;i<sorted.length;i++){const prev=sorted[i-1],p=sorted[i];let boundary=(Math.floor(prev.tick/length)+1)*length;
  while(boundary<=p.tick){if(result.length>=256)throw Error('這個 take 太長，請分段錄製');const pitch=prev.pitch+(p.pitch-prev.pitch)*(boundary-prev.tick)/Math.max(1,p.tick-prev.tick);chunk.push({tick:length,pitch});flush();chunk=[{tick:0,pitch}];boundary+=length;}
  chunk.push({...p,tick:p.tick%length});
 }flush();return result;
}
export function followHarmonyNotes(a,ids,mode='hold'){
 const next=clone(a);if(mode==='hold')return next;const g=settings(next);if(!g)return next;g.enabled=true;g.strength='strong';
 next.notes=next.notes.map(n=>{if(!ids.includes(n.id)||locked(a,n.trackId))return n;const pitch=guidePitch(next,n.pitch,n.startTick),out={...n,pitch};if(mode==='glide'){
  const times=new Set([0,n.durationTicks,...(n.pitchCurve??[]).map(p=>p.tickOffset)]);for(const r of g.regions)if(r.startTick>n.startTick&&r.startTick<n.startTick+n.durationTicks){const at=r.startTick-n.startTick;times.add(Math.max(0,at-120));times.add(at);}
  out.pitchCurve=[...times].sort((a,b)=>a-b).map(t=>{const raw=n.pitch+curveAt(n,t),target=guidePitch(next,raw,n.startTick+Math.min(t,n.durationTicks-1));return {tickOffset:t,semitones:target-pitch};});
 }return out;});next.extensions[KEY]=clone(a.extensions[KEY]);return next;
}
