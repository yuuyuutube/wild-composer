import {renderNote,wavBytes} from '../src/audio.mjs';
import {drum} from '../src/groove.mjs';
import {ticksToSeconds,sliceNote} from '../src/domain.mjs';
import {renderPlan,MAX_SECONDS,cutNote} from './model.mjs';
export {wavBytes};
export function renderCollage(project,{rate=44100,startTick=0,endTick=null,exact=false,stem=null}={}){
 const plan=renderPlan(project),end=endTick??plan.lengthTicks,bpm=plan.tempoBpm;
 if(!Number.isInteger(startTick)||!Number.isInteger(end)||end<=startTick||startTick<0||end>plan.lengthTicks)throw Error('播放範圍無效');
 const seconds=ticksToSeconds(end-startTick,bpm);if(seconds>MAX_SECONDS||![11025,22050,44100,48000].includes(rate))throw Error('超過本版渲染上限');
 const events=plan.notes.filter(e=>!stem||e.note.trackId===stem).map(e=>({...e,n:cutNote(e.note,startTick,end)})).filter(e=>e.n);
 let duration=seconds;if(!exact)for(const e of events)duration=Math.max(duration,ticksToSeconds(e.n.startTick+e.n.durationTicks-startTick,bpm)+Math.max(.004,e.patch.portable.releaseSec));
 const hits=plan.drums.filter(h=>h.tick>=startTick&&h.tick<end&&(!stem||h.trackId===stem));if(!exact)for(const h of hits)duration=Math.max(duration,ticksToSeconds(h.tick-startTick,bpm)+.42);
 const work=events.reduce((n,e)=>n+(ticksToSeconds(e.n.durationTicks,bpm)+e.patch.portable.releaseSec)*rate,0);if(work>350000000)throw Error('這個編排渲染量過大，請輸出選段或減少同時聲部');const samples=new Float32Array(Math.ceil(duration*rate)),perTick=60/bpm/960;
 const fadeAt=(tick,track,clip)=>{let gain=1;for(const f of plan.fades)if(f.trackIds.includes(track)&&f.clipIds.includes(clip)){const progress=Math.max(0,Math.min(1,(tick-f.start)/(f.end-f.start)));gain*=f.direction==='in'?progress:1-progress;}return gain;};
 const add=(data,tick,gain,track,clip)=>{const offset=Math.round(ticksToSeconds(tick-startTick,bpm)*rate);for(let i=0;i<data.length&&i+offset<samples.length;i++){const target=i+offset;if(target<0)continue;const absolute=startTick+target/rate/perTick;const safeEdge=exact?Math.min(1,(samples.length-target)/(rate*.008)):1;samples[target]+=data[i]*gain*fadeAt(absolute,track,clip)*safeEdge;}};
 for(const {n,patch,gain,clipId}of events)add(renderNote(n,patch,bpm,rate),n.startTick,gain*plan.masterGain,n.trackId,clipId);
 // Existing drum synthesizer and materialized hits; no fake pitched percussion.
 for(const h of hits)add(drum(h.voiceId,rate,h.velocity),h.tick,h.gain*plan.masterGain/.28,h.trackId,h.clipId);
 let peak=0,rms=0,limited=0;for(let i=0;i<samples.length;i++){const x=samples[i];if(!Number.isFinite(x))throw Error('音訊出現無效數值，原作保留');if(!stem&&Math.abs(x)>.85){samples[i]=Math.sign(x)*(.85+.14*Math.tanh((Math.abs(x)-.85)/.14));limited++;}peak=Math.max(peak,Math.abs(samples[i]));rms+=samples[i]*samples[i];}
 if(stem&&peak>=1)throw Error('此分軌超過數位滿幅，請先降低該樂手音量再輸出');return {samples,rate,peak,rms:Math.sqrt(rms/samples.length),limited,duration:samples.length/rate,musicDuration:seconds};
}
export function renderAsync(project,options={},signal){return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./render-worker.mjs',import.meta.url),{type:'module'});const abort=()=>{worker.terminate();reject(new DOMException('已取消渲染','AbortError'));};const clean=()=>{worker.terminate();signal?.removeEventListener('abort',abort);};if(signal?.aborted){abort();return;}signal?.addEventListener('abort',abort,{once:true});worker.onmessage=({data})=>{clean();data.error?reject(Error(data.error)):resolve(data);};worker.onerror=e=>{clean();reject(Error(e.message||'無法準備聲音'));};worker.postMessage({project,options});});}
