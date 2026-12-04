import {clone} from './domain.mjs?v=1.3.2-6114aaafbe80';
// Implements every JSON Schema keyword used by the unmodified Draft 2020-12 WMF contract.
export function validateSchema(v,s,path='$') {
 const fail=m=>{throw Error(`${path}：${m}`);};
 if('const'in s&&JSON.stringify(v)!==JSON.stringify(s.const))fail('不支援的值或版本');
 if(s.enum&&!s.enum.includes(v))fail('不支援的選項');
 if(s.type) {
  const ok=s.type==='object'?v!==null&&typeof v==='object'&&!Array.isArray(v):s.type==='array'?Array.isArray(v):s.type==='integer'?Number.isSafeInteger(v):s.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v===s.type;
  if(!ok)fail(`需要 ${s.type}`);
 }
 if(typeof v==='number'&&((s.minimum!==undefined&&v<s.minimum)||(s.maximum!==undefined&&v>s.maximum)))fail('數值超出範圍');
 if(typeof v==='string'&&((s.minLength!==undefined&&[...v].length<s.minLength)||(s.maxLength!==undefined&&[...v].length>s.maxLength)))fail('文字長度不符');
 if(Array.isArray(v)) {
  if((s.minItems!==undefined&&v.length<s.minItems)||(s.maxItems!==undefined&&v.length>s.maxItems))fail('項目數不符');
  if(s.uniqueItems&&new Set(v.map(x=>JSON.stringify(x))).size!==v.length)fail('項目重複');
  if(s.contains&&!v.some(x=>{try{validateSchema(x,s.contains);return true;}catch{return false;}}))fail('缺少必要選項');
  if(s.items)v.forEach((x,i)=>validateSchema(x,s.items,`${path}[${i}]`));
 }
 if(v!==null&&typeof v==='object'&&!Array.isArray(v)&&s.properties) {
  for(const k of s.required??[])if(!Object.hasOwn(v,k))fail(`缺少 ${k}`);
  for(const [k,x]of Object.entries(v)){if(s.properties[k])validateSchema(x,s.properties[k],`${path}.${k}`);else if(s.additionalProperties===false)fail(`未知欄位 ${k}，請放入 extensions`);}
 }
}
export function validateAsset(a,schema) {
 validateSchema(a,schema);
 const unique=items=>{const ids=items.map(x=>x.id);if(new Set(ids).size!==ids.length)throw Error('ID 重複');return new Set(ids);};
 const tracks=unique(a.tracks),patches=unique(a.patches),strokes=unique(a.strokes??[]);unique(a.notes);
 for(const t of a.tracks)if(!patches.has(t.patchId))throw Error('聲部引用不存在的音色');
 let totalPoints=0;
 for(const s of a.strokes??[]){totalPoints+=s.points.length;if(!tracks.has(s.trackId)||s.startTick>s.endTick||s.endTick>a.lengthTicks||s.pitchLow>=s.pitchHigh)throw Error('筆觸引用或座標範圍無效');}
 if(totalPoints>100000)throw Error('筆觸總點數超過 100,000');
 for(const p of a.patches){const sum=p.portable.partials.reduce((a,b)=>a+b.amplitude,0);if(sum<=0||sum>1+1e-10)throw Error('泛音振幅總和必須大於 0 且不超過 1');}
 for(const n of a.notes){
  if(!tracks.has(n.trackId)||n.startTick+n.durationTicks>a.lengthTicks||(n.sourceStrokeId&&!strokes.has(n.sourceStrokeId)))throw Error('音符引用或時間越界');
  if(n.sourceStrokeId&&(a.strokes??[]).find(s=>s.id===n.sourceStrokeId).trackId!==n.trackId)throw Error('筆觸聲部引用不符');
  let prev=-1;
  for(const [i,p]of(n.pitchCurve??[]).entries()){
   if((i===0&&p.tickOffset!==0)||p.tickOffset<=prev||p.tickOffset>n.durationTicks||n.pitch+p.semitones<0||n.pitch+p.semitones>127)throw Error('滑音曲線順序或音高越界');prev=p.tickOffset;
  }
 }
 return a;
}
export function importWild(text,schema) {
 if(new TextEncoder().encode(text).length>10*1024*1024)throw Error('檔案超過 10 MiB');
 let a;try{a=JSON.parse(text);}catch{throw Error('JSON 損毀，原作未變更');}
 return clone(validateAsset(a,schema));
}
export const exportWild=a=>JSON.stringify(a,null,2)+'\n';
