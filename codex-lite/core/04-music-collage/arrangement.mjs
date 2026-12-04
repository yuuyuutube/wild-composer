import {clone,uid,sliceNote,presets} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
import {allGrooves as grooves} from '../src/groove.mjs?v=1.3.2-6114aaafbe80';
import {newProject as harmonyProject,compose as composeHarmony,candidates as harmonyCandidates} from '../02-chord-palette/harmony.mjs?v=1.3.2-6114aaafbe80';
import {BAR,sections,length,makeBlock,addSection,addBlock,sculpt,candidate,resizeSection,blockSlice,roles,renderPlan,flatten,fitExpression} from './model.mjs?v=1.3.2-6114aaafbe80';

export const layouts=[
 {id:'journey',name:'小小旅程',order:[0,1,2,0],hint:'走過兩次變化，再回到最初。'},
 {id:'awakening',name:'逐漸甦醒',order:[0,0,1,2],hint:'先熟悉主題，讓樂手慢慢加入。'},
 {id:'memory',name:'捨不得結束',order:[1,0,2,1],hint:'從一個變體出發，帶著餘韻回來。'},
 {id:'dialogue',name:'一問一答',order:[0,1,0,2],hint:'主題兩度出現，每次得到不同回答。'},
 {id:'spiral',name:'螺旋',order:[0,1,0,2],hint:'熟悉的主題回來，力度與留白繼續變化。'},
 {id:'monologue',name:'獨白',order:[0,0,0,0],hint:'一段喜歡的音樂，靠樂手進出慢慢說完。'},
 {id:'wave',name:'海浪',order:[0,1,2,1,0,2,1,0],hint:'兩次靠近、退後，最後回到岸邊。'},
 {id:'film',name:'電影旅程',order:[0,1,0,2,2,1,0,0],hint:'主題、轉折、綻放與安靜的歸途。'},
 {id:'dream',name:'未完成的夢',order:[0,2,1,2],hint:'不用急著回答，讓結尾停在想像裡。'},
 {id:'disappear',name:'逐漸消失',order:[2,1,0,0],hint:'從繁盛出發，一位一位告別。'},
 {id:'pop-form',name:'主歌與副歌',order:[0,0,1,2,0,1,2,0],titles:['前奏','主歌','預備','副歌','再出發','轉折','最後副歌','尾聲']},
 {id:'theme-improv',name:'主題・即興・回歸',order:[0,1,2,1,0],titles:['主題','第一次出走','遠行','回答','回歸']},
 {id:'unfinished',name:'未完成的故事',order:[0,1,2,1],titles:['起點','疑問','遠方','門仍開著']}
];
export function layoutProject(p,ids,layoutId='journey'){
 if(!ids.length)throw Error('先留下至少一塊喜歡的音樂');const layout=layouts.find(l=>l.id===layoutId);if(!layout)throw Error('找不到這個構圖');
 const next=clone(p);if(p.sections.length){if(p.arrangements.length>=12)throw Error('已留十二個編排版本，請先下載備份並整理版本表');const snapshot=clone(p);snapshot.arrangements=[];next.arrangements=[...p.arrangements,{id:uid('version'),name:'構圖前・'+p.title,snapshot}];}next.sections=[];next.clips=[];next.transitions=[];
 let out=next;for(let i=0;i<layout.order.length;i++){const a=out.assets.find(a=>a.id===ids[layout.order[i]%ids.length]);if(!a)throw Error('素材已不在作品內');out=addSection(out,{title:layout.titles?.[i]??(i===0?'開場':i===layout.order.length-1?'歸途':i===layout.order.length-2?'綻放':'發展'),lengthTicks:a.sourceSnapshot.lengthTicks,color:a.color});out=addBlock(out,a.id,out.sections.at(-1).id);}
 if(['awakening','monologue','disappear','film'].includes(layoutId))out=subtractive(out,'awakening');
 if(layoutId==='spiral')out.sections.forEach((s,i)=>{s.gain=[.68,.88,.78,1][i%4];for(const c of out.clips.filter(c=>c.sectionId===s.id))if(i%2===0&&out.tracks.find(t=>t.id===c.trackId).role==='melody')c.gates.push({start:Math.round(c.lengthTicks*.65),end:c.lengthTicks});});
 if(layoutId==='memory')out.sections.at(-1).gain=.72;
 if(layoutId==='disappear')out.sections.forEach((s,i)=>s.gain=Math.max(.25,1-i*.22));
 if(layoutId==='dream')out.sections.at(-1).gain=.68;
 if(layoutId==='pop-form')out.sections.forEach((s,i)=>{s.gain=[.6,.75,.85,1,.72,.88,1,.55][i];});if(layoutId==='theme-improv')for(const [i,s]of out.sections.entries())for(const c of out.clips.filter(c=>c.sectionId===s.id))if(i>0&&i<4&&out.tracks.find(t=>t.id===c.trackId).role==='melody'){c.gain=i===2?.6:.85;c.gates.push({start:Math.round(c.lengthTicks*(i===2?.35:.7)),end:c.lengthTicks});}if(layoutId==='unfinished')out.sections.at(-1).gain=.65;
 out.provenance.push({kind:'layout',layout:layoutId,revisionIds:clone(ids),createdAt:Date.now()});return fitExpression(out);
}
export function layoutChoices(p,ids,offset=0){
 if(p.tracks.some(t=>t.locked)&&p.sections.length)return [candidate(p,p,'保留目前編排（先解鎖再重排）','layout')];
 if(p.sections.length&&p.arrangements.length>=12)return [candidate(p,p,'保留目前編排（請先到作品版本整理）','layout')];
 return Array.from({length:3},(_,i)=>layouts[(offset+i)%layouts.length]).map(l=>candidate(p,layoutProject(p,ids,l.id),l.name,'layout'));
}
export function subtractive(p,kind='awakening',sectionIds=p.sections.map(s=>s.id)){
 let next=clone(p);const selected=next.sections.filter(s=>sectionIds.includes(s.id));
 selected.forEach((s,i)=>{
  const audible=next.tracks.filter(t=>next.clips.some(c=>c.sectionId===s.id&&c.trackId===t.id&&(c.sourceTrackId==='@drums'||next.assets.find(a=>a.id===c.revisionId).sourceSnapshot.notes.some(n=>n.trackId===c.sourceTrackId))));
  const known=audible.some(t=>t.role!=='unknown'),unknown=audible.filter(t=>t.role==='unknown');
  const ids=next.tracks.filter(t=>{
   if(t.locked)return false;if(kind==='all')return true;
   if(!known&&unknown.length>1){const index=unknown.indexOf(t);if(index<0)return false;if(kind==='room')return index>0;if(kind==='air')return index%2===1;if(kind==='awakening')return i===0||i===selected.length-1?index>0:i===1?index>1:false;}
   if(kind==='room')return !['melody','harmony','unknown'].includes(t.role);
   if(kind==='air')return ['rhythm','response','decoration'].includes(t.role);
   if(kind==='awakening')return i===0?['rhythm','bass','response','melody'].includes(t.role):i===selected.length-1?['rhythm','bass','response'].includes(t.role):i===1?['response','decoration'].includes(t.role):false;
   return false;
  }).map(t=>t.id);
  next=sculpt(next,[s.id],ids,kind==='all'?'restore':'mute');
  // An actual single track stays one track. Make space within it; never invent stems.
  if(!known&&unknown.length===1&&kind!=='all')for(const c of next.clips.filter(c=>c.sectionId===s.id&&c.trackId===unknown[0].id&&!unknown[0].locked)){
   if(kind==='room')c.gain=.72;
   if(kind==='air')c.gates.push({start:Math.floor(c.lengthTicks*.3),end:Math.ceil(c.lengthTicks*.6)});
   if(kind==='awakening'){c.gain=[.6,.82,1,.62][i%4];if(i===0||i===selected.length-1)c.gates.push({start:Math.floor(c.lengthTicks*.65),end:c.lengthTicks});}
  }
 });return next;
}
export function arrangementChoices(p,sectionIds=p.sections.map(s=>s.id)){
 const seen=new Set();return [['room','一個人的房間'],['awakening','逐漸甦醒'],['all','整支樂團'],['air','故意留白']].flatMap(([kind,name])=>{const next=subtractive(p,kind,sectionIds),signature=JSON.stringify(renderPlan(next));if(seen.has(signature))return[];seen.add(signature);return[candidate(p,next,name,'arrangement')];});
}
export const growNames=[['repeat','原樣再說一次'],['ending','換個結尾'],['less','少說一點'],['slow','慢慢說'],['higher','飛得更高'],['lower','飛得更低'],['rhythm','換一種說話方式'],['response','回應一句'],['mirror','鏡中倒影']];
export function deriveBlock(block,sourceTrackId,operation,{variant=0,start=0,end=block.sourceSnapshot.lengthTicks}={}){
 const role=block.roles[sourceTrackId];if(!['melody','response','decoration'].includes(role))throw Error('先把這個實際聲部指定為旋律／回應／點綴；和聲不會被當成單音旋律');
 const a=clone(block.sourceSnapshot),chosen=a.notes.filter(n=>n.trackId===sourceTrackId&&n.startTick>=start&&n.startTick+n.durationTicks<=end).sort((a,b)=>a.startTick-b.startTick);if(!chosen.length)throw Error('所選範圍沒有完整的旋律音符；跨界長音保持原樣');
 const ids=new Set(chosen.map(n=>n.id)),last=Math.max(start+(end-start)*.65,chosen.at(-2)?.startTick??start),before=clone(a.notes),amount=variant===0?-2:2;
 if(operation==='repeat'){const len=a.lengthTicks;a.notes.push(...a.notes.map(n=>({...clone(n),id:uid('repeat'),startTick:n.startTick+len})));a.lengthTicks*=2;}
 else if(operation==='slow'){const factor=2;a.lengthTicks*=factor;a.notes=a.notes.map(n=>{if(n.trackId!==sourceTrackId)return n;const out=clone(n);out.startTick*=factor;out.durationTicks*=factor;if(out.pitchCurve)out.pitchCurve.forEach(p=>p.tickOffset*=factor);return out;});}
 else if(operation==='response'){const phrase=chosen.filter((_,i)=>i%2===0);a.notes.push(...phrase.map(n=>({...clone(n),id:uid('response'),startTick:n.startTick+a.lengthTicks,velocity:n.velocity*.75})));a.lengthTicks*=2;}
 else a.notes=a.notes.flatMap(n=>{if(!ids.has(n.id))return[n];const i=chosen.findIndex(x=>x.id===n.id),out=clone(n);if(operation==='ending'&&n.startTick>=last)out.pitch+=amount;else if(operation==='less'&&i%3===1)return[];else if(operation==='higher')out.pitch+=12;else if(operation==='lower')out.pitch-=12;else if(operation==='rhythm'){out.durationTicks=Math.max(1,Math.round(n.durationTicks*(i%2?.55:.8)));if(out.pitchCurve)out.pitchCurve=sliceNote(n,n.startTick,n.startTick+out.durationTicks).pitchCurve;out.velocity=Math.max(.01,Math.min(1,n.velocity*(i%2?.82:1.1)));}else if(operation==='mirror'){out.pitch=chosen[0].pitch*2-n.pitch;if(out.pitchCurve)out.pitchCurve.forEach(p=>p.semitones=-p.semitones);}else if(!['ending','less','higher','lower','rhythm','mirror'].includes(operation))throw Error('未知生長方式');return[out];});
 for(const n of a.notes)if(n.pitch<0||n.pitch>127||n.pitchCurve?.some(p=>n.pitch+p.semitones<0||n.pitch+p.semitones>127))throw Error('變奏超出可播放音域，請換方向');
 // Keep every unrelated track exact; duplication only adds selected melody events.
 if(['repeat','slow','response'].includes(operation))a.notes=a.notes.filter(n=>n.trackId===sourceTrackId).concat(before.filter(n=>n.trackId!==sourceTrackId));
 a.strokes=[];a.notes.forEach(n=>delete n.sourceStrokeId);a.id=uid('grown');a.title=(block.name+'・'+(growNames.find(x=>x[0]===operation)?.[1]??operation)).slice(0,200);
 const out=makeBlock(a,{sourceTool:'04 Grow',parentRevisionIds:[block.id],roleMap:clone(block.roles),transformRecipe:{operation,variant,sourceTrackId,start,end}});out.color=block.color;out.drumEvents=clone(block.drumEvents);return out;
}
export function growChoice(p,clipId,operation,variant=0){const c=p.clips.find(c=>c.id===clipId),block=p.assets.find(a=>a.id===c?.revisionId);if(!c||!block||p.tracks.find(t=>t.id===c.trackId).locked)throw Error('請選可修改的旋律片段');const scope={...clone(block),sourceSnapshot:blockSlice(block.sourceSnapshot,c.sourceOffsetTick,c.sourceOffsetTick+c.sourceLengthTicks)};const grown=deriveBlock(scope,c.sourceTrackId,operation,{variant});let next=clone(p);next.assets.push(grown);const s=next.sections.find(s=>s.id===c.sectionId),wanted=grown.sourceSnapshot.lengthTicks;if(wanted>s.lengthTicks)next=resizeSection(next,s.id,wanted,{extension:'silence'});const dest=next.clips.find(x=>x.id===clipId);dest.revisionId=grown.id;dest.sourceOffsetTick=0;dest.sourceLengthTicks=wanted;dest.lengthTicks=Math.min(wanted,next.sections.find(s=>s.id===c.sectionId).lengthTicks-dest.startTick);dest.timeScale=1;dest.repeat=false;dest.gates=[];return candidate(p,next,grown.name,'grow');}
export const transitionNames=[['direct','直接相遇'],['breath','留一口氣'],['fade-in','漸漸浮現'],['fade-out','帶著尾韻退場'],['hush','突然安靜'],['fill','鼓手過門'],['preview','下一幕預告'],['bridge','和聲橋梁'],['false-ending','假結局'],['reunion','重逢']];
export function harmonyBridgeChoices(p,rightId,durationTicks=960){
 const ss=sections(p),index=ss.findIndex(s=>s.id===rightId),left=ss[index-1],right=ss[index];if(!left||!right)throw Error('先選兩幕交會的地方');const duration=Math.min(durationTicks,left.lengthTicks,right.lengthTicks),source=flatten(p,{start:left.startTick,end:right.endTick}),hp=harmonyProject(source);hp.mode='wild';hp.magnet=true;
 const from=left.lengthTicks-duration;return harmonyCandidates(hp,from,duration*2,731).slice(0,2).map(h=>{
  const working=clone(hp);working.regions=[h.region];const full=composeHarmony(working,{harmonyOnly:true}),upper=full.tracks.filter(t=>t.extensions?.['codex.harmony']?.role==='upper').map(t=>t.id),a=blockSlice(full,from,from+duration,upper),block=makeBlock(a,{sourceTool:'02 和聲橋梁建議',roleMap:Object.fromEntries(upper.map(id=>[id,'harmony'])),transformRecipe:{kind:'harmony-bridge',rightId,seed:h.seed,label:h.label}});block.name='橋梁・'+h.label;
  let next=transitionChoice(p,rightId,'direct',duration).next;const before=new Set(next.clips.map(c=>c.id));next.assets.push(block);next=addBlock(next,block.id,left.id,{offset:left.lengthTicks-duration});const tr=next.transitions.at(-1);tr.operation='bridge';tr.createdClipIds=next.clips.filter(c=>!before.has(c.id)).map(c=>c.id);tr.trackIds=p.tracks.filter(t=>t.role==='harmony'&&!t.locked).map(t=>t.id);return candidate(p,next,block.name,'transition');
 });
}
export function transitionChoice(p,rightId,operation,durationTicks=960,trackIds=p.tracks.filter(t=>!t.locked).map(t=>t.id)){
 if(operation==='bridge')return harmonyBridgeChoices(p,rightId,durationTicks)[0];
 let base=clone(p);for(const old of base.transitions.filter(t=>t.rightId===rightId)){if(old.gapId)base.sections=base.sections.filter(s=>s.id!==old.gapId);if(old.createdClipIds)base.clips=base.clips.filter(c=>!old.createdClipIds.includes(c.id));}const index=base.sections.findIndex(s=>s.id===rightId);if(index<1)throw Error('請選第二段之後的接縫');if(!Number.isInteger(durationTicks)||durationTicks<1||durationTicks>8*BAR)throw Error('轉場長度無效');const affected=trackIds.filter(id=>!p.tracks.find(t=>t.id===id)?.locked);let next=clone(base);next.transitions=next.transitions.filter(t=>t.rightId!==rightId);const priorIds=new Set(next.clips.map(c=>c.id));let gapId=null;const right=next.sections.find(s=>s.id===rightId),left=next.sections[index-1];
 if(operation==='breath'||operation==='false-ending'){next=addSection(next,{title:operation==='breath'?'一口氣':'像是結束',lengthTicks:durationTicks,at:index,color:'#dfd8c9'});next.sections[index].silence=true;gapId=next.sections[index].id;}
 else if(operation==='hush'){ /* Materialized range gate, separate from the user's eraser. */ }
 else if(operation==='fill'){next=addGroove(next,left.id,grooves[2],{lastTicks:Math.min(durationTicks,left.lengthTicks)});}
 else if(operation==='preview'||operation==='reunion'){const fromId=operation==='preview'?rightId:p.sections[0].id,source=next.clips.find(c=>c.sectionId===fromId&&['melody','response'].includes(next.tracks.find(t=>t.id===c.trackId).role));if(!source)throw Error('沒有可引用的實際旋律；先選其他接法或帶到 01 畫一句');if(!affected.includes(source.trackId))throw Error('這位樂手已鎖定');const copy=clone(source);copy.id=uid('teaser');copy.sectionId=left.id;copy.startTick=Math.max(0,left.lengthTicks-durationTicks);copy.lengthTicks=Math.min(durationTicks,source.lengthTicks,left.lengthTicks);copy.gain*=.6;copy.gates=[];next.clips.push(copy);}
 else if(!['direct','fade-in','fade-out'].includes(operation))throw Error('未知轉場');
 next.transitions.push({id:uid('transition'),rightId,operation,durationTicks,trackIds:affected,gapId,createdClipIds:next.clips.filter(c=>!priorIds.has(c.id)).map(c=>c.id)});return candidate(p,next,transitionNames.find(t=>t[0]===operation)[1],'transition');
}
export function addGroove(p,sectionId,groove,{lastTicks=null}={}){const s=p.sections.find(s=>s.id===sectionId);if(!s)throw Error('請選段落');const a=blockSlice({ ...blankDrum(),lengthTicks:s.lengthTicks},0,s.lengthTicks);a.extensions={'codex.groove':{...clone(groove),version:1,enabled:true,volume:.24,swing:0}};const b=makeBlock(a,{sourceTool:'既有律動夥伴'});b.name='律動・'+groove.name;let next=clone(p);next.assets.push(b);next=addBlock(next,b.id,sectionId,{sourceTrackIds:[]}); // Add actual drum clip explicitly; the silent pitched track is omitted.
 let t=next.tracks.find(t=>t.role==='rhythm');if(t?.locked)throw Error('鼓手已鎖定');if(!t){t={id:uid('drummer'),name:'鼓',role:'rhythm',gain:1,mute:false,solo:false,locked:false};next.tracks.push(t);}next.clips.push({id:uid('drum-clip'),revisionId:b.id,sectionId,sourceTrackId:'@drums',trackId:t.id,startTick:0,sourceOffsetTick:0,sourceLengthTicks:s.lengthTicks,lengthTicks:s.lengthTicks,timeScale:1,repeat:false,gain:1,muted:false,gates:lastTicks&&lastTicks<s.lengthTicks?[{start:0,end:s.lengthTicks-lastTicks}]:[]});return next;}
function blankDrum(){return {format:'wild-music',version:'0.1.0',kind:'melody',id:uid('drums'),title:'既有鼓點',tempoBpm:100,ppq:960,meter:[4,4],lengthTicks:4*BAR,tracks:[{id:'empty',name:'留白',patchId:presets[0].id,gain:0}],patches:[clone(presets[0])],notes:[],strokes:[],assistance:{mode:'zero-gravity',pitchSnap:'off',timeSnapTicks:0,rootPitchClass:0,scaleIntervals:[0]}};}
export function emotionalChoice(p,values){let next=clone(p);for(const [i,s]of next.sections.entries()){const value=values[i]??.5;s.energy=value;for(const c of next.clips.filter(c=>c.sectionId===s.id&&!next.tracks.find(t=>t.id===c.trackId).locked))c.gain=.5+value*.5;const ids=next.tracks.filter(t=>!t.locked&&['rhythm','response','decoration','bass'].includes(t.role)).filter(t=>value<.3||value<.6&&t.role==='decoration').map(t=>t.id);next=sculpt(next,[s.id],ids,'mute');}return candidate(p,next,'照這條起伏試試','emotion');}
