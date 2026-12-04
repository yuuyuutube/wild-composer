import {newPresets} from './library/sound.mjs?v=1.3.2-6114aaafbe80';
export const PPQ = 960;
export const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
export const clone = v => structuredClone(v);
let serial=0;
export const uid = (prefix='n') => `${prefix}-${Date.now().toString(36)}-${(++serial).toString(36)}`;
export const ticksToSeconds = (ticks,bpm) => ticks / 960 * 60 / bpm;
export const pitchToHz = pitch => 440 * 2 ** ((pitch-69)/12);
export const scales = [
  ['開闊 · 五聲',[0,2,4,7,9]],['明澈 · 七聲',[0,2,4,5,7,9,11]],
  ['陰影 · 七聲',[0,2,3,5,7,8,10]],['懸浮 · 全音',[0,2,4,6,8,10]],
  ['流動 · Dorian',[0,2,3,5,7,9,10]],['所有半音',Array.from({length:12},(_,i)=>i)]
];
const spec = [
 ['wood','溫木','乾燥、輕巧的敲擊',[1,2,3,4],[.65,.19,.09,.03],.006,.24,.13,.19,.72],
 ['glass','玻璃微光','透明、細碎的共鳴',[1,2.01,3.97,6.1],[.56,.2,.11,.05],.004,.7,.1,.65,.7],
 ['amber','琥珀琴','柔軟、有彈性的琴鍵',[1,2,3,5],[.6,.17,.13,.06],.012,.65,.25,.38,.72],
 ['mist','月霧','緩慢浮現的長音',[1,1.004,2,3],[.37,.34,.17,.06],.32,.7,.72,1.2,.65],
 ['whisper','低語','貼近耳邊的細顫',[1,.998,2.003],[.48,.29,.13],.08,.3,.65,.4,.7],
 ['metal','黑色金屬','不規則泛音、冷冽尾韻',[1,1.414,2.76,5.4],[.48,.25,.14,.08],.003,.42,.12,.6,.67],
 ['rubber','橡皮糖','圓潤、帶鼻音的彈跳',[1,2,3,4,6],[.45,.25,.16,.08,.03],.016,.16,.22,.12,.75],
 ['paper','紙上顆粒','短促、沙沙的摩擦',[1,1.37,2.19,3.51,7.13],[.3,.23,.17,.13,.1],.003,.07,.03,.07,.85],
 ['ocean','深海','厚實低頻與柔和輪廓',[.5,1,2,3],[.27,.48,.14,.07],.05,.4,.6,.55,.7],
 ['orbit','軌道琴','交錯漂浮的金屬弦',[1,1.501,2.003,4.09],[.48,.24,.16,.07],.035,.9,.35,.9,.7]
];
export const presets=spec.map(([id,name,description,ratios,amps,a,d,s,r,g])=>({id:`codex-${id}`,name,portable:{partials:ratios.map((ratio,i)=>({ratio,amplitude:amps[i]})),attackSec:a,decaySec:d,sustain:s,releaseSec:r,gain:g},extensions:{'codex.paint':{description}}}));
export const allPresets=[...presets,...newPresets];
export function blank(title='未命名的旋律') {
 return {format:'wild-music',version:'0.1.0',kind:'melody',id:uid('work'),title,ppq:960,tempoBpm:96,meter:[4,4],lengthTicks:15360,tracks:[{id:'lead',name:'第一層',patchId:presets[0].id,gain:.8}],patches:clone(presets),notes:[],strokes:[],assistance:{mode:'greenhouse',pitchSnap:'scale',timeSnapTicks:240,rootPitchClass:0,scaleIntervals:[0,2,4,7,9]},extensions:{'codex.paint':{version:1}}};
}
export function snapPitch(p,a) {
 if(a.pitchSnap==='off')return clamp(p,0,127);
 if(a.pitchSnap==='chromatic')return clamp(Math.round(p),0,127);
 let best=0,dist=Infinity;
 for(let n=0;n<=127;n++)if(a.scaleIntervals.includes(((n-a.rootPitchClass)%12+12)%12)) {
  const d=Math.abs(n-p); if(d<dist){best=n;dist=d;}
 }
 return best;
}
export function random(seed) {let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function curveAt(note,offset) {
 const c=note.pitchCurve;if(!c?.length)return 0;
 if(offset<=c[0].tickOffset)return c[0].semitones;
 for(let i=1;i<c.length;i++)if(offset<=c[i].tickOffset){const a=c[i-1],b=c[i];return a.semitones+(b.semitones-a.semitones)*(offset-a.tickOffset)/(b.tickOffset-a.tickOffset);}
 return c.at(-1).semitones;
}
export function sliceNote(n,start,end,id=n.id) {
 const a=Math.max(n.startTick,start),b=Math.min(n.startTick+n.durationTicks,end);if(b<=a)return null;
 const out={...clone(n),id,startTick:a,durationTicks:b-a};
 if(n.pitchCurve) {
  const lo=a-n.startTick,hi=b-n.startTick;
  out.pitchCurve=[{tickOffset:0,semitones:curveAt(n,lo)},...n.pitchCurve.filter(p=>p.tickOffset>lo&&p.tickOffset<hi).map(p=>({...p,tickOffset:p.tickOffset-lo})),{tickOffset:b-a,semitones:curveAt(n,hi)}];
 }
 return out;
}
export function eraseRange(notes,trackId,start,end) {
 return notes.flatMap(n=>{
  if(n.trackId!==trackId||n.startTick>=end||n.startTick+n.durationTicks<=start)return[n];
  return [sliceNote(n,0,start,n.id),sliceNote(n,end,Infinity,uid('split'))].filter(Boolean);
 });
}
// Last segment crossing a given x wins. Raw point order is never changed.
function sample(points,x) {
 let result=points[0];
 for(let i=1;i<points.length;i++) {
  const a=points[i-1],b=points[i];
  if(x>=Math.min(a.x,b.x)-1e-9&&x<=Math.max(a.x,b.x)+1e-9){const t=a.x===b.x?1:(x-a.x)/(b.x-a.x);result={x,y:a.y+(b.y-a.y)*t,pressure:(a.pressure??.7)+((b.pressure??.7)-(a.pressure??.7))*t};}
 }
 return result;
}
export function compileStroke(stroke,assistance,{seed=1,density=240,scatter=2,velocity=.7}={}) {
 const {points,startTick,endTick,pitchLow,pitchHigh,brushId,trackId}=stroke;
 const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));
 const tick=x=>Math.round(startTick+x*(endTick-startTick));
 const quant=t=>assistance.timeSnapTicks?Math.round(t/assistance.timeSnapTicks)*assistance.timeSnapTicks:t;
 const lo=clamp(quant(tick(minX)),startTick,endTick-1),hi=clamp(quant(tick(maxX)),lo+1,endTick);
 const pitchAt=x=>snapPitch(pitchHigh-sample(points,clamp(x,minX,maxX)).y*(pitchHigh-pitchLow),assistance);
 const make=(s,d,p,v)=>({id:uid(),trackId,startTick:s,durationTicks:Math.max(1,d),pitch:p,velocity:clamp(v,0,1),sourceStrokeId:stroke.id});
 if(maxX-minX<.002)return [make(lo,Math.min(240,endTick-lo),pitchAt(maxX),velocity)];
 const span=hi-lo;
 if(brushId==='ribbon') {
  const coords=new Set([lo,hi]);
  for(const p of points)coords.add(clamp(tick(p.x),lo,hi));
  // Cap curve size without tying pitch to pointer speed. Include exact turns up to 2048 nodes.
  const ticks=[...coords].sort((a,b)=>a-b).filter((_,i,arr)=>i===0||i===arr.length-1||i%Math.max(1,Math.ceil(arr.length/2048))===0);
  const p=pitchAt(minX),n=make(lo,span,p,velocity);
  n.pitchCurve=ticks.map(t=>({tickOffset:t-lo,semitones:pitchAt((t-startTick)/(endTick-startTick))-p}));
  return[n];
 }
 const rnd=random(seed),step=Math.max(60,density),notes=[];
 for(let t=lo;t<hi&&notes.length<1024;t+=step) {
  const x=clamp((t-startTick)/(endTick-startTick),minX,maxX);
  const p=clamp(pitchAt(x)+(brushId==='spray'?(rnd()-.5)*scatter:0),0,127);
  const v=velocity*(.65+.5*(sample(points,x).pressure??.7));
  const n=make(t,Math.min(brushId==='spray'?Math.round(step*.4):step,hi-t),brushId==='spray'?snapPitch(p,assistance):p,v);
  const last=notes.at(-1);
  if(brushId!=='spray'&&last&&last.pitch===n.pitch&&last.startTick+last.durationTicks===n.startTick)last.durationTicks+=n.durationTicks;else notes.push(n);
 }
 return notes;
}
export class History {
 constructor(limit=100){this.limit=limit;this.past=[];this.future=[];}
 push(value){this.past.push(clone(value));if(this.past.length>this.limit)this.past.shift();this.future=[];}
 undo(value){if(!this.past.length)return value;this.future.push(clone(value));return this.past.pop();}
 redo(value){if(!this.future.length)return value;this.past.push(clone(value));return this.future.pop();}
}
export function transformNotes(notes,ids,operation) {
 const picked=notes.filter(n=>ids.includes(n.id));if(!picked.length)return clone(notes);
 const center=(Math.min(...picked.map(n=>n.pitch))+Math.max(...picked.map(n=>n.pitch)))/2;
 return notes.map(n=>{
  if(!ids.includes(n.id))return clone(n);const o=clone(n);
  if(operation==='up'||operation==='down'){const d=operation==='up'?2:-2;o.pitch+=d;}
  if(operation==='mirror'){o.pitch=2*center-o.pitch;if(o.pitchCurve)o.pitchCurve=o.pitchCurve.map(p=>({...p,semitones:-p.semitones}));}
  if(operation==='soft')o.velocity*=.6;
  const pitches=[o.pitch,...(o.pitchCurve??[]).map(p=>o.pitch+p.semitones)];
  if(Math.min(...pitches)<0||Math.max(...pitches)>127)throw Error('變化會超出可播放音域，請降低範圍。');
  return o;
 });
}
