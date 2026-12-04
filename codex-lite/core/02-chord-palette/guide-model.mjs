import {clone} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
import {grooves} from '../src/groove.mjs?v=1.3.2-6114aaafbe80';
import {validateAsset} from '../src/validation.mjs?v=1.3.2-6114aaafbe80';
import {newProject,swatches,regionFromSwatch,candidates,materialize,replaceRegions,validateProject} from './harmony.mjs?v=1.3.2-6114aaafbe80';

export const GUIDE_KEY='_guided-session';
export const stepNames=['選起點','找聲音','接成一段','讓它流動','試試節奏','留下作品'];
export const routes={guided:{name:'逐格陪我創作',hint:'從一個聲音出發，親手接出自己的音樂。'},remix:{name:'先聽三段，再帶我修改',hint:'先找到喜歡的故事，再一點點變成自己的。'}};
export function sections(lengthTicks){const count=Math.min(4,lengthTicks);return Array.from({length:count},(_,i)=>{const startTick=Math.floor(i*lengthTicks/count);return {startTick,durationTicks:Math.floor((i+1)*lengthTicks/count)-startTick};});}
export function beginGuide(route,source,{seed=713,title='我的第一段配色'}={}){
 if(!Object.hasOwn(routes,route))throw Error('請選擇一條創作路線');
 const project=newProject(source);project.title=title;project.seed=seed;
 return {format:'codex-harmony-guide',version:1,route,step:1,slot:0,seed,project,options:[],pending:null,performance:'held',grooveId:'off',returnToReview:false,done:false};
}
function fitPerformance(r,g){return r.settings.performance===g.performance?clone(r):materialize({...r,settings:{...r.settings,performance:g.performance}});}
export function slotOptions(g,{first=false}={}){
 const segment=sections(g.project.source.lengthTicks)[g.slot];if(!segment)throw Error('這一段不存在');
 const {startTick,durationTicks}=segment,current=g.project.regions.find(r=>r.startTick===startTick&&r.durationTicks===durationTicks);
 let options;
 if(first&&!current){options=[0,5,10].map((i,n)=>{const w=swatches[(i+(g.seed%3===0?1:0))%swatches.length];return {key:'first-'+n,label:w.name,hint:['像打開一扇窗','光裡有一點距離','不急著找到句點'][n],regions:[fitPerformance(regionFromSwatch(w,startTick,durationTicks),g)]};});}
 else{options=candidates(g.project,startTick,durationTicks,g.seed).map((c,i)=>({key:'direction-'+i,label:['自然地延續','轉個彎','繼續漂浮'][i],hint:c.reason,regions:[fitPerformance(c.region,g)]}));}
 if(current){options=[{key:'current',label:'保留目前這個',hint:'你已留下的聲音，完整保留。',regions:[clone(current)]},...options.filter(o=>JSON.stringify(o.regions[0].pitches)!==JSON.stringify(current.pitches)).slice(0,2)];}
 return options;
}
export function storyOptions(g){
 return ['清澈的窗邊','光裡有些陰影','懸在空氣裡'].map((label,i)=>{
  let p=clone(g.project);p.regions=[];
  for(const segment of sections(p.source.lengthTicks)){const c=candidates(p,segment.startTick,segment.durationTicks,g.seed+i*107)[i];p=replaceRegions(p,[fitPerformance(c.region,g)]);}
  return {key:'story-'+i,label,hint:['聽聽聲音如何相互靠近。','讓對比留下一點重量。','延伸聲音，把句點留給你。'][i],regions:p.regions};
 });
}
export function motionOptions(g){return [['held','一起響起','像一整片顏色，留在空氣裡。'],['flow','像雨落下','聲音一個接著一個浮現。'],['alternate','輪流說話','低處與高處交替，留出呼吸。']].map(([key,label,hint])=>({key,label,hint,regions:g.project.regions.map(r=>r.settings.performance===key?clone(r):materialize({...r,settings:{...r.settings,performance:key}}))}));}
export function rhythmOptions(){return [{key:'off',label:'先保持安靜',hint:'讓旋律與和聲自己呼吸。',groove:null},...[0,2].map((i,n)=>({key:grooves[i].id,label:n?'有一點跳躍':'柔軟的步伐',hint:n?'切分的節奏，往前推一點。':'輕輕擺動，不必填滿所有空間。',groove:{...clone(grooves[i]),version:1,enabled:true,volume:.28,swing:0}}))];}
export function prepare(g){
 const out=clone(g);out.pending=null;
 if(out.step===2)out.options=out.route==='remix'?storyOptions(out):slotOptions(out,{first:true});
 else if(out.step===3)out.options=slotOptions(out);
 else if(out.step===4)out.options=motionOptions(out);
 else if(out.step===5)out.options=rhythmOptions();
 else out.options=[];
 if((out.step===3||out.step===2&&out.route==='guided')&&out.options.some(o=>o.key==='current'))out.pending='current';
 if(out.step===4&&out.project.regions.every(r=>r.settings.performance===out.performance))out.pending=out.performance;
 if(out.step===5)out.pending=out.grooveId;
 return out;
}
export function selectOption(g,key){if(!g.options.some(o=>o.key===key))throw Error('選項已過期，請再試一次');return {...clone(g),pending:key};}
export function restOption(g){const out=clone(g),s=sections(g.project.source.lengthTicks)[g.slot];const option={key:'rest',label:'這裡先留白',hint:'真正的安靜，不加入任何聲音。',regions:[regionFromSwatch(swatches[23],s.startTick,s.durationTicks)]};out.options=out.options.filter(o=>o.key!=='rest');out.options.push(option);out.pending='rest';return out;}
export function projectWithOption(g,key=g.pending){
 const option=g.options.find(o=>o.key===key);if(!option)throw Error('先挑一個喜歡的聲音，或選擇留白');
 if(g.step===5)return {...clone(g.project),groove:clone(option.groove)};
 return replaceRegions(g.project,option.regions);
}
export function acceptOption(g){const out=clone(g);out.project=projectWithOption(out);if(g.step===4)out.performance=out.pending;if(g.step===5)out.grooveId=out.pending;return out;}
export function nextStep(g){
 let out=acceptOption(g);
 if(out.returnToReview){out.step=6;out.returnToReview=false;return prepare(out);}
 if(out.route==='guided'&&out.step===2){out.slot=Math.min(1,sections(out.project.source.lengthTicks).length-1);out.step=sections(out.project.source.lengthTicks).length>1?3:4;}
 else if(out.route==='guided'&&out.step===3&&out.slot<sections(out.project.source.lengthTicks).length-1)out.slot++;
 else{out.step++;if(out.step===3)out.slot=Math.min(1,sections(out.project.source.lengthTicks).length-1);}
 return prepare(out);
}
export function backStep(g){
 let out=clone(g);if(out.returnToReview){out.step=6;out.returnToReview=false;return prepare(out);}
 if(out.route==='guided'&&out.step===3){if(out.slot>1)out.slot--;else{out.step=2;out.slot=0;}}
 else{out.step=Math.max(1,out.step-1);if(out.route==='guided'&&out.step===3)out.slot=sections(out.project.source.lengthTicks).length-1;}
 return prepare(out);
}
export function editSection(g,index,{returnToReview=false}={}){const out=clone(g);if(!sections(out.project.source.lengthTicks)[index])throw Error('請選擇有效的段落');out.slot=index;out.step=out.route==='guided'&&index===0?2:3;out.returnToReview=returnToReview;return prepare(out);}
export function reroll(g){const out=clone(g);out.seed=(out.seed+1)>>>0;return prepare(out);}
export function validateGuide(g,schema){
 if(g?.format!=='codex-harmony-guide'||g.version!==1||!Object.hasOwn(routes,g.route)||!Number.isInteger(g.step)||g.step<1||g.step>6||!Number.isInteger(g.slot)||g.slot<0||g.slot>=Math.min(4,g.project?.source?.lengthTicks??0)||!Number.isSafeInteger(g.seed)||g.seed<0||g.seed>4294967295||typeof g.done!=='boolean'||typeof g.returnToReview!=='boolean'||!['held','flow','alternate'].includes(g.performance)||!['off','groove-0','groove-2'].includes(g.grooveId)||!Array.isArray(g.options)||g.options.length>4)throw Error('引導草稿格式不正確，原作品仍保留');
 if(g.importedSource)validateAsset(g.importedSource,schema);
 validateProject(g.project,schema);const keys=new Set();for(const option of g.options){if(typeof option.key!=='string'||typeof option.label!=='string'||typeof option.hint!=='string'||keys.has(option.key))throw Error('引導選項損毀');keys.add(option.key);if(g.step===5){const known=rhythmOptions().find(o=>o.key===option.key);if(!known||JSON.stringify(known.groove)!==JSON.stringify(option.groove))throw Error('不支援的引導節奏');}else{if(!Array.isArray(option.regions))throw Error('引導聲音損毀');validateProject(replaceRegions(g.project,option.regions),schema);}}
 if(g.pending!==null&&!keys.has(g.pending))throw Error('選取的引導聲音不存在');return g;
}
export function finishedProject(g,title){const p=clone(g.project);p.title=title.trim()||'我的一段音樂';return p;}
