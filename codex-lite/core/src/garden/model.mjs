import {validatePreferences} from '../library/preferences.mjs?v=1.3.2-6114aaafbe80';
import {validateRouteSteps} from './routes.mjs?v=1.3.2-6114aaafbe80';
import {clone,uid,blank} from '../domain.mjs?v=1.3.2-6114aaafbe80';import {validateAsset} from '../validation.mjs?v=1.3.2-6114aaafbe80';import {validateRhythm} from '../rhythm/contract.mjs?v=1.3.2-6114aaafbe80';import {scopeFor} from './workbench.mjs?v=1.3.2-6114aaafbe80';import {ALGORITHM,checkMusic} from './music.mjs?v=1.3.2-6114aaafbe80';
export function createGarden(title='我的旋律花園'){return {format:'codex-melody-garden',version:1,id:uid('garden'),title,revisions:[],selectedId:null,environments:[],environmentId:null,journeys:[],wizard:{step:0,path:null},locks:{range:[0,127],noteIds:[],regions:[]},freedom:'greenhouse',guide:'flow',notes:'',createdAt:Date.now()};}
export function current(p){return p.revisions.find(r=>r.id===p.selectedId)??null;}
export function addRevision(p,asset,{parents=[],operation='import',params={},sourceSnapshot=asset,locks=p.locks,name=asset.title,contextId=p.environmentId,manual=false}={}){checkMusic(asset);if(parents.some(id=>!p.revisions.some(r=>r.id===id)))throw Error('找不到親代，原花園保留');if(p.revisions.length>=256)throw Error('本花園最多256個版本，請另開花園');const next=clone(p),revision={id:uid('revision'),parents:clone(parents),name,asset:{...clone(asset),id:parents.length?uid('garden-asset'):asset.id},sourceSnapshot:clone(sourceSnapshot),operation,params:clone(params),locks:clone(locks),contextId,algorithmVersion:ALGORITHM,manual,createdAt:Date.now(),tags:[],notes:'',collected:false,archived:false};next.revisions.push(revision);next.selectedId=revision.id;return next;}
export function candidate(p,asset,operation,params={},parents=[p.selectedId]){checkMusic(asset);return {id:uid('draft'),base:JSON.stringify(current(p)?.asset),parents,asset:clone(asset),operation,params:clone(params),locks:clone(p.locks),contextId:p.environmentId};}
export function validateCandidate(p,c){if(JSON.stringify(p.locks)!==JSON.stringify(c.locks)||p.environmentId!==c.contextId)throw Error('保護條件或環境已改變，請重新試聽');if(JSON.stringify(p.revisions.find(r=>r.id===c.parents[0])?.asset)!==c.base)throw Error('親代已改變，請重新預覽候選');return c;}
export function adopt(p,c){validateCandidate(p,c);return addRevision(p,c.asset,{parents:c.parents.filter(Boolean),operation:c.operation,params:c.params,locks:c.locks,contextId:c.contextId,manual:c.operation.startsWith('hand')});}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=(v,max=200)=>typeof v==='string'&&v.length<=max;
const id=v=>text(v,240)&&v.length>0;
function validateLocks(lock){
 if(!object(lock)||!Array.isArray(lock.range)||lock.range.length!==2||lock.range.some(x=>!Number.isFinite(x)||x<0||x>127)||lock.range[0]>lock.range[1]||!Array.isArray(lock.noteIds)||lock.noteIds.length>10000||lock.noteIds.some(x=>!id(x))||!Array.isArray(lock.regions)||lock.regions.length>128||lock.regions.some(r=>!object(r)||!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<0||r.end<=r.start||r.end>245760)||lock.maxChanges!==undefined&&(!Number.isInteger(lock.maxChanges)||lock.maxChanges<0||lock.maxChanges>10000)||['pitch','rhythm','duration','rests','expression','contour','intervals'].some(k=>lock[k]!==undefined&&typeof lock[k]!=='boolean'))throw Error('基因保護範圍無效');
}
export function validateGarden(p,schema){
 if(!object(p)||p.format!=='codex-melody-garden'||p.version!==1||!id(p.id)||!text(p.title)||!Array.isArray(p.revisions)||p.revisions.length>256||!Array.isArray(p.environments)||p.environments.length>32||!Array.isArray(p.journeys)||p.journeys.length>32||!object(p.wizard)||!Number.isInteger(p.wizard.step)||p.wizard.step<0||p.wizard.step>7||p.wizard.path!==null&&!['empty','melody','backing','habit'].includes(p.wizard.path))throw Error('不是可用的花園備份');
 if(!['greenhouse','wild','zero-gravity'].includes(p.freedom)||!['strong','flow','light','free'].includes(p.guide))throw Error('自由度或導引無效');validateLocks(p.locks);
 if(p.revisions.some(r=>!object(r)||!id(r.id))||p.environments.some(e=>!object(e)||!id(e.id)))throw Error('版本或環境ID無效');
 const ids=new Set(p.revisions.map(r=>r.id)),envIds=new Set(p.environments.map(e=>e.id));
 if(ids.size!==p.revisions.length||envIds.size!==p.environments.length||p.selectedId!==null&&!ids.has(p.selectedId)||p.environmentId!==null&&!envIds.has(p.environmentId))throw Error('版本ID、環境或目前選擇無效');
 for(const e of p.environments){
  if(!text(e.name)||!['repeat','stop'].includes(e.repeatPolicy)||!['known','estimated','unknown'].includes(e.confidence)||!object(e.preferences)||e.preferences.scale!==undefined&&e.preferences.scale!==null&&(!Array.isArray(e.preferences.scale)||e.preferences.scale.length>128||e.preferences.scale.some(x=>!Number.isInteger(x)||x<0||x>11))||e.preferences.durationScale!==undefined&&(!Number.isFinite(e.preferences.durationScale)||e.preferences.durationScale<=0||e.preferences.durationScale>4))throw Error('環境條件無效');
  if(e.backing)validateAsset(e.backing,schema);if(e.rhythm)validateRhythm(e.rhythm);
  if(!Array.isArray(e.regions)||e.regions.length>4096||e.regions.some(r=>!object(r)||!Number.isInteger(r.startTick)||!Number.isInteger(r.endTick)||r.startTick<0||r.endTick<=r.startTick||r.endTick>(e.backing?.lengthTicks??245760)||!['known','estimated','unknown'].includes(r.confidence)||!Array.isArray(r.corePitchClasses)||r.corePitchClasses.length>128||r.corePitchClasses.some(x=>!Number.isInteger(x)||x<0||x>11)))throw Error('環境區段無效');
 }
 for(const r of p.revisions){
  if(!text(r.name)||!text(r.notes,5000)||!Array.isArray(r.tags)||r.tags.length>20||r.tags.some(t=>!text(t,200))||!Number.isFinite(r.createdAt)||typeof r.manual!=='boolean'||typeof r.collected!=='boolean'||typeof r.archived!=='boolean'||!text(r.operation)||!object(r.params)||!Array.isArray(r.parents)||r.parents.length>8||new Set(r.parents).size!==r.parents.length||r.parents.some(id=>!ids.has(id))||r.contextId!==null&&!envIds.has(r.contextId))throw Error('家族、標本或環境引用無效');
  validateLocks(r.locks);validateAsset(r.asset,schema);validateAsset(r.sourceSnapshot,schema);checkMusic(r.asset);
 }
 const byId=new Map(p.revisions.map(r=>[r.id,r])),heights=new Map(),stack=new Set();function visit(id){if(stack.has(id))throw Error('家族有循環');if(heights.has(id))return heights.get(id);stack.add(id);const height=1+Math.max(0,...byId.get(id).parents.map(visit));if(height>64)throw Error('家族深度超過64，請另開新花園');stack.delete(id);heights.set(id,height);return height;}for(const id of ids)visit(id);
 const journeyIds=new Set();for(const j of p.journeys){
  if(!object(j)||!id(j.id)||journeyIds.has(j.id)||!text(j.name)||!Array.isArray(j.clips)||j.clips.length>128||j.clips.reduce((n,c)=>n+(c?.lengthTicks??Infinity),0)>245760||j.clips.some(c=>!object(c)||!id(c.id)||!Number.isInteger(c.lengthTicks)||c.lengthTicks<1||typeof c.silence!=='boolean'||!c.silence&&(!ids.has(c.revisionId)||!Number.isInteger(c.sourceOffset)||c.sourceOffset<0||c.sourceOffset>=byId.get(c.revisionId).asset.lengthTicks))||new Set(j.clips.map(c=>c.id)).size!==j.clips.length)throw Error('樂句帶引用、裁切或長度無效');journeyIds.add(j.id);
 }
 validateAdditions(p,schema,ids,envIds);
 if(new TextEncoder().encode(JSON.stringify(p)).length>32*1024*1024)throw Error('花園超過32 MiB，請分開備份');return p;
}
export function parseGarden(raw,schema){if(new TextEncoder().encode(raw).length>32*1024*1024)throw Error('備份超過32 MiB');return clone(validateGarden(JSON.parse(raw),schema));}
export const emptySeed=(title='親手種下的三個音',lengthTicks=7680)=>({...blank(title),lengthTicks,notes:[]});

function validateAdditions(p,schema,ids,envIds){
 if(p.curatorOwner!==undefined&&!id(p.curatorOwner))throw Error('策展來源ID無效');if(p.curatorSnapshot!==undefined)validatePreferences(p.curatorSnapshot);
 if(p.routes!==undefined){if(!Array.isArray(p.routes)||p.routes.length>8||new Set(p.routes.map(r=>r?.id)).size!==p.routes.length)throw Error('私人路線無效');for(const route of p.routes){if(!object(route)||!id(route.id)||!text(route.name,160))throw Error('私人路線名稱無效');validateRouteSteps(route.steps);}}

 if(p.visual!==undefined&&(!object(p.visual)||['timeline','animate'].some(k=>p.visual[k]!==undefined&&typeof p.visual[k]!=='boolean')))throw Error('植物顯示設定無效');
 if(p.workbench!==undefined){if(!object(p.workbench)||!ids.has(p.workbench.revisionId))throw Error('工作台來源無效');scopeFor(p.revisions.find(r=>r.id===p.workbench.revisionId).asset,p.workbench.scope);}
 if(p.research!==undefined&&(!object(p.research)||typeof p.research.enabled!=='boolean'||p.research.feeling!==undefined&&!text(p.research.feeling,5000)))throw Error('私人觀察設定無效');
 for(const r of p.revisions)for(const key of ['collectedAt','lastOpenedAt'])if(r[key]!==undefined&&(!Number.isFinite(r[key])||r[key]<0))throw Error('標本時間無效');
 if(p.links!==undefined){if(!Array.isArray(p.links)||p.links.length>256||new Set(p.links.map(l=>l?.id)).size!==p.links.length)throw Error('使用紀錄過多或ID重複');for(const link of p.links)if(!object(link)||!id(link.id)||!ids.has(link.revisionId)||!['01','02','03','04'].includes(link.target)||!text(link.ticket,36)||!/^[a-f0-9-]{36}$/.test(link.ticket)||!Number.isFinite(link.createdAt)||link.createdAt<0||!['sent','confirmed-manually'].includes(link.state)||!text(link.note,2000)||!id(link.sourceAssetId))throw Error('使用紀錄引用或狀態無效');}
 if(p.scratch!==undefined){if(!Array.isArray(p.scratch)||p.scratch.length>12||new Set(p.scratch.map(b=>b?.id)).size!==p.scratch.length)throw Error('草稿批次無效');for(const batch of p.scratch){if(!object(batch)||!id(batch.id)||!text(batch.name)||!Number.isFinite(batch.createdAt)||!Array.isArray(batch.drafts)||!batch.drafts.length||batch.drafts.length>8)throw Error('草稿資料無效');for(const d of batch.drafts){if(!object(d)||!id(d.id)||!Array.isArray(d.parents)||!d.parents.length||d.parents.length>8||d.parents.some(id=>!ids.has(id))||!text(d.base,10*1024*1024)||!text(d.operation)||d.adoptedId!==undefined&&!ids.has(d.adoptedId)||!object(d.params)||d.contextId!==null&&!envIds.has(d.contextId))throw Error('草稿來源或環境無效');validateLocks(d.locks);validateAsset(d.asset,schema);checkMusic(d.asset);}}}
 for(const e of p.environments)if(e.offsetTicks!==undefined&&(!Number.isInteger(e.offsetTicks)||e.offsetTicks<0||!e.backing||e.offsetTicks>=e.backing.lengthTicks))throw Error('背景起點無效');
}

export function restoreGardenCopy(raw,schema){const copy=parseGarden(raw,schema);copy.curatorOwner??=copy.id;copy.id=uid('garden-restored');return copy;}
