import {sameLead} from './lead-tone.mjs?v=1.3.2-6114aaafbe80';
import {genreById,generationFor} from './genres.mjs?v=1.3.2-6114aaafbe80';
import {fitMelody,repairArrangement,FIT_VERSION,sameNotes} from './harmony-fit.mjs?v=1.3.2-6114aaafbe80';
import {clone,uid,random} from './core/src/domain.mjs?v=1.3.2-6114aaafbe80';
import {validateAsset} from './core/src/validation.mjs?v=1.3.2-6114aaafbe80';
import {validateRhythm} from './core/src/rhythm/contract.mjs?v=1.3.2-6114aaafbe80';
import {validateProject as validateHarmony} from './core/02-chord-palette/harmony.mjs?v=1.3.2-6114aaafbe80';
import {generate,musicalKey,C} from './composer.mjs?v=1.3.2-6114aaafbe80';
export const FORMAT='wild-composer-codex-lite';
export function create(seed=Math.floor(Math.random()*4294967296),genre=null) {
  if(genre!==null&&!genreById(genre))throw Error('找不到這種曲風');
  return {format:FORMAT,version:1,id:uid('lite'),title:'還沒命名的海',...(genre?{genre}:{}),seed:seed>>>0,step:0,choices:Array(6).fill(null),rounds:Array(6).fill(0),pins:Array.from({length:6},()=>[]),batch:[],batchStep:0,createdAt:Date.now(),updatedAt:Date.now(),finished:false};
}
export function prepare(p) {
  const out=clone(p);
  if(out.step<6&&(out.batchStep!==out.step||!out.batch.length||out.batch.some(c=>c.generationVersion!==generationFor(out)))){out.batch=generate(out);out.batchStep=out.step;}
  return out;
}
export function adopt(p,c) {
  if(c.step!==p.step||![...p.batch,...p.pins[p.step],p.choices[p.step]].some(x=>x?.id===c.id))throw Error('這張卡已經換過，請重新選一張');
  const out=clone(p),changed=out.choices[p.step]?.id!==c.id;
  if(changed&&out.choices.slice(p.step+1).some(Boolean)){
    out.parentId=p.id;out.id=uid('lite-branch');out.title=(p.title+'・新方向').slice(0,80);out.createdAt=Date.now();out.finished=false;
    for(let step=p.step+1;step<6;step++){out.choices[step]=null;out.pins[step]=[];out.rounds[step]=0;}
  }
  out.choices[p.step]=clone(c);out.step=Math.min(6,p.step+1);if(out.step===6)out.finished=true;out.batch=[];out.updatedAt=Date.now();
  return prepare(out);
}
export function reroll(p) {
  if(p.step>=6)throw Error('請先選想更換的步驟');
  const out=clone(p),old=p.batch.map(musicalKey).join('|');for(let attempt=0;attempt<8;attempt++){out.rounds[p.step]++;out.batch=generate(out);if(out.batch.map(musicalKey).join('|')!==old){out.batchStep=p.step;return out;}}throw Error('這一輪沒有新的接法，請先保留喜歡的版本。');
}
export function pin(p,c) {
  const out=clone(p),pins=out.pins[p.step],index=pins.findIndex(x=>x.id===c.id);
  if(index>=0)pins.splice(index,1);else {if(pins.length>=2)throw Error('已留兩張喜歡的卡，先取消一張再收藏。');pins.push(clone(c));}
  return out;
}
export function back(p,step=Math.max(0,p.step-1)) {
  const max=p.choices.findIndex(c=>!c),limit=max<0?6:max;
  if(!Number.isInteger(step)||step<0||step>limit)throw Error('先完成前面的一小步');
  const out=clone(p);out.step=step;out.batch=[];return prepare(out);
}
export function quick(seed,genre=null) {
  let p=create(seed,genre);const rng=random(seed^0x58d893a1);
  for(let i=0;i<6;i++){p=prepare(p);p=adopt(p,p.batch[Math.floor(rng()*p.batch.length)]);}
  p.finished=true;return p;
}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const text=(x,n)=>typeof x==='string'&&x.length<=n;
export function validate(p,schema) {
  if(!object(p)||p.format!==FORMAT||p.version!==1||!text(p.id,160)||!p.id||!text(p.title,120)||!Number.isInteger(p.seed)||p.seed<0||p.seed>4294967295||!Number.isInteger(p.step)||p.step<0||p.step>6||typeof p.finished!=='boolean'||!Number.isFinite(p.createdAt)||!Number.isFinite(p.updatedAt))throw Error('這不是可用的 Lite 作品備份');
  if(!Array.isArray(p.choices)||p.choices.length!==6||!Array.isArray(p.rounds)||p.rounds.length!==6||p.rounds.some(n=>!Number.isInteger(n)||n<0||n>1000000)||!Array.isArray(p.pins)||p.pins.length!==6||p.pins.some(xs=>!Array.isArray(xs)||xs.length>2)||!Array.isArray(p.batch)||p.batch.length>3||!Number.isInteger(p.batchStep)||p.batchStep<0||p.batchStep>6)throw Error('作品進度或候選資料無效');
  if(p.genre!==undefined&&!genreById(p.genre))throw Error('作品曲風無效');
  if(p.genre&&[...p.choices.filter(Boolean),...p.pins.flat(),...p.batch].some(c=>c.genreId!==p.genre))throw Error('素材曲風與作品不同');
  let gap=false;for(let i=0;i<6;i++){if(!p.choices[i])gap=true;else {if(gap)throw Error('作品有缺少的步驟');checkChoice(p.choices[i],i,schema);}for(const c of p.pins[i])checkChoice(c,i,schema);}
  const count=p.choices.filter(Boolean).length;if(p.step>count||p.finished&&count!==6||p.batch.length&&p.batchStep!==p.step)throw Error('作品進度不一致');
  for(const c of p.batch)checkChoice(c,p.batchStep,schema);
  if(new TextEncoder().encode(JSON.stringify(p)).length>32*1024*1024)throw Error('作品超過 32 MB，請分開保存');return p;
}
function checkChoice(c,step,schema) {
  if(!object(c)||c.step!==step||!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295||!text(c.id,200)||!text(c.label,100)||!text(c.hint,300)||!['disc','square','tri'].includes(c.shape)||!/^#[a-f\d]{6}$/i.test(c.color)||!object(c.data))throw Error('選項資料不完整');
  if(step===0){validateHarmony(c.data.project,schema);validateAsset(c.data.asset,schema);if(!['sun','night','cloud'].includes(c.data.mood)||c.data.asset.lengthTicks!==15360||c.data.project.source.lengthTicks!==15360)throw Error('氣氛長度無效');}
  if(step===1){validateRhythm(c.data.rhythm);if(c.data.rhythm.lengthTicks!==15360)throw Error('節奏長度無效');}
  if(step===2||step===3){validateAsset(c.data.asset,schema);if(c.data.asset.lengthTicks!==15360||!c.data.asset.notes.length)throw Error('旋律長度無效');}
  if(step===4||step===5)C.validateProject(c.data.project,schema);
}
export function parse(raw,schema) {
  if(new TextEncoder().encode(raw).length>32*1024*1024)throw Error('備份超過 32 MB');
  const p=clone(validate(JSON.parse(raw),schema));p.parentId=p.id;p.id=uid('lite-restored');p.title=(p.title+'・副本').slice(0,80);p.createdAt=Date.now();return p;
}

export function repair(p){
 const out=clone(p),h=out.choices[0]?.data.project;if(!h)throw Error('先選一種喜歡的氣氛。');let changed=false;
 for(const i of [2,3])if(out.choices[i]){const old=out.choices[i].data.asset,next=fitMelody(old,h,{previousPitch:i===3?[...out.choices[2].data.asset.notes].sort((a,b)=>a.startTick-b.startTick).at(-1)?.pitch??null:null});if(!sameLead(old,next))changed=true;out.choices[i].data.asset=next;}
 const firstResponse=p.choices[3]?.data.asset.notes.toSorted((a,b)=>a.startTick-b.startTick)[0]?.id,previousByNoteId=firstResponse?{[firstResponse]:out.choices[2].data.asset.notes.toSorted((a,b)=>a.startTick-b.startTick).at(-1)?.pitch}:{};
 for(const i of [4,5])if(out.choices[i]){const old=out.choices[i].data.project,next=repairArrangement(old,h,{previousByNoteId});if(old.assets.some((a,j)=>!sameLead(a.sourceSnapshot,next.assets[j].sourceSnapshot)))changed=true;out.choices[i].data.project=next;}
 if(!changed)return clone(p);out.parentId=p.id;out.id=uid('lite-tuned');out.title=(p.title+'・合拍版').slice(0,80);out.createdAt=out.updatedAt=Date.now();out.repairedWith=FIT_VERSION;out.batch=[];return prepare(out);
}
