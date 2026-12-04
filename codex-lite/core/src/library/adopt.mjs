import {clone} from '../domain.mjs?v=1.3.2-6114aaafbe80';
import {replaceRegions,regionFromSwatch} from '../../02-chord-palette/harmony.mjs?v=1.3.2-6114aaafbe80';
import {bake} from '../../02-chord-palette/blueprints.mjs?v=1.3.2-6114aaafbe80';
import {placeTemplate,alchemy,worldCandidate,assertLocks,preserveBass} from '../../02-chord-palette/blueprint-model.mjs?v=1.3.2-6114aaafbe80';
export function adoptHarmonyEntry(project,e,{range={start:0,duration:project.source.lengthTicks},seed=713}={}){let p=clone(project);
 if(e.type==='recipe')p=placeTemplate(p,e.id,{mode:'fit',performance:e.material.performance,seed});
 else if(e.type==='swatch')p=replaceRegions(p,[regionFromSwatch(e.material,range.start,range.duration,{gain:.24,bassGain:.17})]);
 else if(e.type==='groove')p.groove={...clone(e.material),version:1,enabled:true,volume:.28,swing:0};
 else if(e.type==='world')p=worldCandidate(p,e.id).next;
 else if(e.type==='alchemy')p=alchemy(p,e.name,{range,seed});
 else if(e.type==='tone'||e.type==='performance'){let applied=0;p.regions=p.regions.map(r=>{if(r.startTick<range.start||r.startTick+r.durationTicks>range.start+range.duration||r.locks?.whole)return r;applied++;return preserveBass(r,bake({...r,...(e.type==='tone'?{patchSnapshot:{...clone(r.patchSnapshot??{}),upper:clone(e.material)}}:{}),settings:{...r.settings,...(e.type==='tone'?{patchId:e.id}:{performance:e.id})}}));});if(!applied)throw Error('選段沒有可改的完整和聲格，先選一格或解除鎖定。');}
 else throw Error('旋律素材請下載給 01，或帶到 04 作積木。');
 assertLocks(project,p);return p;}
