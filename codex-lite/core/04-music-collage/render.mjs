import {rhythmDrum} from '../src/rhythm/sound.mjs?v=1.3.2-6114aaafbe80';
import {ROLES} from '../src/rhythm/contract.mjs?v=1.3.2-6114aaafbe80';
import {curveValue} from './advanced.mjs?v=1.3.2-6114aaafbe80';
import {renderNote,wavBytes} from '../src/audio.mjs?v=1.3.2-6114aaafbe80';
import {drum} from '../src/groove.mjs?v=1.3.2-6114aaafbe80';
import {ticksToSeconds,sliceNote} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
import {renderPlan,MAX_SECONDS,cutNote} from './model.mjs?v=1.3.2-6114aaafbe80';
export {wavBytes};
function renderMono(project,{rate=44100,startTick=0,endTick=null,exact=false,stem=null}={}){
 const plan=renderPlan(project),end=endTick??plan.lengthTicks,bpm=plan.tempoBpm;
 if(!Number.isInteger(startTick)||!Number.isInteger(end)||end<=startTick||startTick<0||end>plan.lengthTicks)throw Error('播放範圍無效');
 const seconds=ticksToSeconds(end-startTick,bpm);if(seconds>MAX_SECONDS||![11025,22050,44100,48000].includes(rate))throw Error('超過本版渲染上限');
 const events=plan.notes.filter(e=>!stem||e.note.trackId===stem).map(e=>({...e,n:cutNote(e.note,startTick,end)})).filter(e=>e.n);
 let duration=seconds;if(!exact)for(const e of events)duration=Math.max(duration,ticksToSeconds(e.n.startTick+e.n.durationTicks-startTick,bpm)+Math.max(.004,e.patch.portable.releaseSec));
 const hits=plan.drums.filter(h=>h.tick>=startTick&&h.tick<end&&(!stem||h.trackId===stem));if(!exact)for(const h of hits)duration=Math.max(duration,ticksToSeconds(h.tick-startTick,bpm)+(ROLES.includes(h.voiceId)?rhythmDrum(h.voiceId,rate,1,h.kit).length/rate:.42));
 const work=events.reduce((n,e)=>n+(ticksToSeconds(e.n.durationTicks,bpm)+e.patch.portable.releaseSec)*rate,0);if(work>350000000)throw Error('這個編排渲染量過大，請輸出選段或減少同時聲部');const samples=new Float32Array(Math.ceil(duration*rate)),perTick=60/bpm/960;
 const fadeAt=(tick,track,clip)=>{let gain=1;for(const f of plan.fades)if(f.trackIds.includes(track)&&f.clipIds.includes(clip)){const progress=Math.max(0,Math.min(1,(tick-f.start)/(f.end-f.start)));gain*=f.direction==='in'?progress:1-progress;}return gain;};
 const add=(data,tick,gain,track,clip)=>{const offset=Math.round(ticksToSeconds(tick-startTick,bpm)*rate);for(let i=0;i<data.length&&i+offset<samples.length;i++){const target=i+offset;if(target<0)continue;const absolute=startTick+target/rate/perTick;const safeEdge=exact?Math.min(1,(samples.length-target)/(rate*.008)):1;samples[target]+=data[i]*gain*fadeAt(absolute,track,clip)*(project.expression?.trackIds.includes(track)?(.35+.65*curveValue(project.expression.curves.energy,absolute,1)):1)*safeEdge;}};
 for(const {n,patch,gain,clipId}of events)add(renderNote(n,patch,bpm,rate),n.startTick,gain*plan.masterGain,n.trackId,clipId);
 // Existing drum synthesizer and materialized hits; no fake pitched percussion.
 for(const h of hits){let data=ROLES.includes(h.voiceId)&&h.kit!==undefined?rhythmDrum(h.voiceId,rate,h.velocity,h.kit):drum(h.voiceId,rate,h.velocity);if(h.voiceId==='open-hat'){const close=hits.filter(x=>x.tick>=h.tick&&x.voiceId==='closed-hat'&&x.trackId===h.trackId&&x.velocity>0).sort((a,b)=>a.tick-b.tick)[0];if(close)data=data.subarray(0,Math.round(ticksToSeconds(close.tick-h.tick,bpm)*rate));}add(data,h.tick,h.gain*plan.masterGain/.28,h.trackId,h.clipId);}
 let peak=0,rms=0,limited=0;for(let i=0;i<samples.length;i++){const x=samples[i];if(!Number.isFinite(x))throw Error('音訊出現無效數值，原作保留');if(!stem&&Math.abs(x)>.85){samples[i]=Math.sign(x)*(.85+.14*Math.tanh((Math.abs(x)-.85)/.14));limited++;}peak=Math.max(peak,Math.abs(samples[i]));rms+=samples[i]*samples[i];}
 if(stem&&peak>=1)throw Error('此分軌超過數位滿幅，請先降低該樂手音量再輸出');return {samples,rate,peak,rms:Math.sqrt(rms/samples.length),limited,duration:samples.length/rate,musicDuration:seconds};
}
export function renderAsync(project,options={},signal){return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./render-worker.mjs?v=1.3.2-6114aaafbe80',import.meta.url),{type:'module'});const abort=()=>{worker.terminate();reject(new DOMException('已取消渲染','AbortError'));};const clean=()=>{worker.terminate();signal?.removeEventListener('abort',abort);};if(signal?.aborted){abort();return;}signal?.addEventListener('abort',abort,{once:true});worker.onmessage=({data})=>{clean();data.error?reject(Error(data.error)):resolve(data);};worker.onerror=e=>{clean();reject(Error(e.message||'無法準備聲音'));};worker.postMessage({project,options});});}

export function renderCollage(project,options={}){
 const spatial=(project.space??0)>0||project.tracks.some(t=>(t.pan??0)!==0||(t.send??0)>0)||project.expression?.curves.pan?.length;
 if(!spatial)return renderMono(project,options);
 const base=renderMono(project,options),rate=base.rate,exact=options.exact??false,tail=exact?0:Math.ceil(rate*.45),frames=base.samples.length+tail,left=new Float32Array(frames),right=new Float32Array(frames),start=options.startTick??0,perTick=60/project.tempoBpm/960;
 for(const t of project.tracks){if(options.stem&&t.id!==options.stem)continue;const mono=renderMono(project,{...options,stem:t.id}),L=new Float32Array(frames),R=new Float32Array(frames),wet=Math.max(0,Math.min(.4,t.send??project.space??0));for(let i=0;i<mono.samples.length;i++){const tick=start+i/rate/perTick,pan=Math.max(-1,Math.min(1,(t.pan??0)+(project.expression?.trackIds.includes(t.id)?(curveValue(project.expression.curves.pan,tick,.5)-.5)*2:0))),angle=(pan+1)*Math.PI/4;L[i]=mono.samples[i]*Math.cos(angle)*Math.SQRT2;R[i]=mono.samples[i]*Math.sin(angle)*Math.SQRT2;}
  for(let i=0;i<frames;i++){left[i]+=L[i];right[i]+=R[i];if(wet)for(const [delay,gain,cross]of [[.031,.35,true],[.073,.27,false],[.127,.19,true],[.211,.12,false],[.337,.07,true]]){const at=i-Math.round(delay*rate);if(at>=0){left[i]+=(cross?R[at]:L[at])*wet*gain;right[i]+=(cross?L[at]:R[at])*wet*gain;}}}
 }
 let peak=0,power=0,limited=0;const samples=new Float32Array(frames);for(let i=0;i<frames;i++){const edge=exact?Math.min(1,(frames-i)/(rate*.008)):1;for(const ch of [left,right]){ch[i]*=edge;const x=ch[i];if(!Number.isFinite(x))throw Error('空間音訊出現無效值');if(!options.stem&&Math.abs(x)>.85){ch[i]=Math.sign(x)*(.85+.14*Math.tanh((Math.abs(x)-.85)/.14));limited++;}peak=Math.max(peak,Math.abs(ch[i]));power+=ch[i]*ch[i];}samples[i]=(left[i]+right[i])/2;}
 if(options.stem&&peak>=1)throw Error('空間分軌過大，請降低音量');return {...base,samples,channelData:[left,right],channels:2,peak,rms:Math.sqrt(power/(frames*2)),limited,duration:frames/rate};
}
