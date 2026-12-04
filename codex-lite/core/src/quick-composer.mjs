import {blank,clone,random,allPresets as presets} from './domain.mjs?v=1.3.2-6114aaafbe80';
import {allLibrary as library,templateProject} from '../02-chord-palette/blueprints.mjs?v=1.3.2-6114aaafbe80';
import {allWorlds as worlds,worldCandidate} from '../02-chord-palette/blueprint-model.mjs?v=1.3.2-6114aaafbe80';
import {compose} from '../02-chord-palette/harmony.mjs?v=1.3.2-6114aaafbe80';
import {attachBackdrop} from './harmony-context.mjs?v=1.3.2-6114aaafbe80';
import {candidate,acceptCandidate} from './creative.mjs?v=1.3.2-6114aaafbe80';
export function quickComposition(seed,{melody=true}={}){
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('骰子種子不正確');
 const rng=random(seed),pick=xs=>xs[Math.floor(rng()*xs.length)],recipe=pick(library),world=pick(worlds);
 let project=templateProject(recipe.id,{tempo:Math.max(64,Math.min(112,recipe.tempo+pick([-4,0,4]))),performance:recipe.performance});
 project=worldCandidate(project,world.id).next;if(rng()<.3)project.groove=null;
 project.title=recipe.name+'・快速靈感';project.blueprint.quick={version:1,seed,recipe:recipe.id,world:world.id};
 let asset=compose(project,{includeGroove:true});
 if(melody){asset=attachBackdrop(blank(),asset,asset.extensions['codex.harmonyContext'].trackIds,{newWork:true});const track=asset.tracks.at(-1),patch=clone(pick(presets.filter(p=>['codex-wood','codex-amber','codex-glass'].includes(p.id))));if(!asset.patches.some(p=>p.id===patch.id))asset.patches.push(patch);track.patchId=patch.id;const character=pick([0,1,2,3,4,8]),anchor=pick([60,62,64]);
 for(let start=0,bar=0;start<asset.lengthTicks;start+=3840,bar++){const length=Math.min(3840,asset.lengthTicks-start),draft=candidate(asset,{seed:(seed+bar*13)>>>0,trackId:track.id,startTick:start,lengthTicks:length,character:bar===Math.ceil(asset.lengthTicks/3840)-1?8:character,anchor:anchor+(bar%2?2:0),velocity:.8});asset=acceptCandidate(asset,draft);}
 asset.tracks=[asset.tracks.find(t=>t.id===track.id),...asset.tracks.filter(t=>t.id!==track.id)];asset.tracks[0].name='骰出的旋律';asset.title=project.title;(asset.extensions??={})['codex.quickComposer']={...project.blueprint.quick,melody:true};}
 return {project,asset,seed,recipe:recipe.name,world:world.name,melody};
}
