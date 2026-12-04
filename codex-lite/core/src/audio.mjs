import {mixGroove,drum} from './groove.mjs?v=1.3.2-6114aaafbe80';
import {ticksToSeconds,pitchToHz,curveAt,clamp,sliceNote,clone} from './domain.mjs?v=1.3.2-6114aaafbe80';
export const SAMPLE_RATE=44100, MASTER=.28;
export function envelope(t,d,p) {
 const a=Math.max(.002,p.attackSec),de=p.decaySec;
 const held=x=>x<a?x/a:de>0&&x<a+de?1-(1-p.sustain)*(x-a)/de:p.sustain;
 return t<d?held(t):held(d)*Math.max(0,1-(t-d)/Math.max(.004,p.releaseSec));
}
export function renderNote(n,patch,bpm,rate=SAMPLE_RATE) {
 const p=patch.portable,d=ticksToSeconds(n.durationTicks,bpm),release=Math.max(.004,p.releaseSec);
 if(d+release>200)throw Error('單音過長；請縮短至 180 秒內再播放。');
 const out=new Float32Array(Math.ceil((d+release)*rate));
 const phases=p.partials.map(()=>0),curve=n.pitchCurve??[],secPerTick=60/bpm/960;let ci=0;
 for(let i=0;i<out.length;i++) {
  const t=i/rate,tick=Math.min(n.durationTicks,t/secPerTick);
  while(ci+1<curve.length&&curve[ci+1].tickOffset<tick)ci++;
  let bend=0;
  if(curve.length){const a=curve[ci],b=curve[ci+1];bend=b?a.semitones+(b.semitones-a.semitones)*clamp((tick-a.tickOffset)/(b.tickOffset-a.tickOffset),0,1):a.semitones;}
  const hz=pitchToHz(n.pitch+bend);let value=0;
  for(let j=0;j<p.partials.length;j++) {
   const partial=p.partials[j],freq=hz*partial.ratio;
   if(freq<rate/2)value+=Math.sin(phases[j])*partial.amplitude;
   phases[j]=(phases[j]+2*Math.PI*freq/rate)%(2*Math.PI);
  }
  out[i]=value*envelope(t,d,p)*n.velocity*p.gain;
 }
 return out;
}
export function renderAsset(asset,{rate=SAMPLE_RATE,master=MASTER,startTick=0,endTick=asset.lengthTicks,includeGroove=false}={}) {
 const seconds=ticksToSeconds(endTick-startTick,asset.tempoBpm);
 if(seconds>180)throw Error('一次最多渲染 180 秒；請縮短片段或選取區域。');
 const patches=new Map(asset.patches.map(p=>[p.id,p])),tracks=new Map(asset.tracks.map(t=>[t.id,t]));
 const solo=asset.tracks.some(t=>t.extensions?.['codex.mix']?.solo);
 const notes=asset.notes.filter(n=>{const t=tracks.get(n.trackId),mix=t.extensions?.['codex.mix'];return !mix?.mute&&(!solo||mix?.solo);}).map(n=>sliceNote(n,startTick,endTick)).filter(Boolean).map(n=>({...n,startTick:n.startTick-startTick}));
 let duration=seconds;
 for(const n of notes)duration=Math.max(duration,ticksToSeconds(n.startTick+n.durationTicks,asset.tempoBpm)+Math.max(.004,patches.get(tracks.get(n.trackId).patchId).portable.releaseSec));
 const samples=new Float32Array(Math.ceil(duration*rate));let peak=0;
 for(const n of notes) {
  const track=tracks.get(n.trackId),data=renderNote(n,patches.get(track.patchId),asset.tempoBpm,rate),offset=Math.round(ticksToSeconds(n.startTick,asset.tempoBpm)*rate);
  for(let i=0;i<data.length&&i+offset<samples.length;i++)samples[offset+i]+=data[i]*track.gain*master;
 }
 // A documented soft knee limits dense overlapping imports; ordinary quiet notes remain linear.
 for(let i=0;i<samples.length;i++){const x=samples[i],a=Math.abs(x);if(a>.85)samples[i]=Math.sign(x)*(.85+.14*Math.tanh((a-.85)/.14));peak=Math.max(peak,Math.abs(samples[i]));}
 const result={samples,rate,peak,duration:samples.length/rate,musicDuration:seconds};
 return includeGroove?mixGroove(result,asset.extensions?.['codex.groove'],asset.tempoBpm,startTick,endTick):result;
}
export function wavBytes({samples,channelData=null,rate=SAMPLE_RATE}) {
 const channels=channelData??[samples],count=channels.length,frames=channels[0].length;if(![1,2].includes(count)||channels.some(c=>c.length!==frames))throw Error('WAV 聲道長度不符');
 const b=new ArrayBuffer(44+frames*count*2),v=new DataView(b),txt=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
 txt(0,'RIFF');v.setUint32(4,b.byteLength-8,true);txt(8,'WAVE');txt(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,count,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2*count,true);v.setUint16(32,2*count,true);v.setUint16(34,16,true);txt(36,'data');v.setUint32(40,frames*count*2,true);
 for(let i=0;i<frames;i++)for(let c=0;c<count;c++){const s=channels[c][i];v.setInt16(44+(i*count+c)*2,Math.round(clamp(s,-1,1)*(s<0?32768:32767)),true);}return new Uint8Array(b);
}
function renderedBuffer(ctx,out){const channels=out.channelData??[out.samples],b=ctx.createBuffer(channels.length,out.samples.length,out.rate);channels.forEach((c,i)=>b.copyToChannel(c,i));return b;}
export function renderAsync(asset,options={},signal) {
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./render-worker.mjs?v=1.3.2-6114aaafbe80',import.meta.url),{type:'module'});
  const abort=()=>{worker.terminate();reject(new DOMException('已取消渲染','AbortError'));};
  const cleanup=()=>{worker.terminate();signal?.removeEventListener('abort',abort);};
  if(signal?.aborted){abort();return;}signal?.addEventListener('abort',abort,{once:true});
  worker.onmessage=({data})=>{cleanup();data.error?reject(Error(data.error)):resolve(data);};
  worker.onerror=e=>{cleanup();reject(Error(e.message||'音訊渲染失敗'));};worker.postMessage({asset,options});
 });
}
export class AudioEngine {
 constructor(onState=()=>{},renderer=renderAsync){this.renderer=renderer;this.onState=onState;this.sources=new Set();this.auditions=new Set();this.playing=false;this.positionTick=0;this.token=0;this.volume=1;this.loop=false;this.metro=false;this.metroGain=.12;this.scheduled=0;this.maxSources=0;}
 async unlock(){
  if(!this.ctx){const AC=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AC)throw Error('此瀏覽器不支援 Web Audio');this.ctx=new AC();this.master=this.ctx.createGain();this.master.gain.value=this.volume;this.master.connect(this.ctx.destination);this.ctx.onstatechange=()=>{if(this.ctx.state!=='running'&&this.playing){this.pause();this.onState('音訊已暫停，請重新按播放');}};}
  await this.ctx.resume();if(this.ctx.state!=='running')throw Error('請按「啟用聲音」後再試一次');
 }
 setVolume(v){this.volume=v;if(this.master)this.master.gain.setTargetAtTime(v,this.ctx.currentTime,.015);}
 position(){if(!this.playing)return this.positionTick;let elapsed=(this.ctx.currentTime-this.started)*960*this.asset.tempoBpm/60;const len=this.end-this.start;return this.start+(this.loop?((Math.max(0,elapsed)%len)+len)%len:clamp(elapsed,0,len));}
 async play(asset,{from=0,to=asset.lengthTicks,loop=false,grooveOnly=false}={}) {
  this.stop(false);const token=++this.token;await this.unlock();if(token!==this.token)return;
  this.onState('正在準備聲音…');this.renderController=new AbortController();let rendered;
  try{rendered=await this.renderer(grooveOnly?{...asset,notes:[]}:asset,{startTick:from,endTick:to,includeGroove:true},this.renderController.signal);}catch(e){if(e.name==='AbortError')return;throw e;}if(token!==this.token)return;this.renderController=null;
  this.grooveOnly=grooveOnly;this.asset=clone(asset);this.start=from;this.end=to;this.loop=loop;this.positionTick=from;
  this.buffer=renderedBuffer(this.ctx,rendered);
  this.started=this.ctx.currentTime+.04;this.nextCycle=this.started;this.cycleSeconds=ticksToSeconds(to-from,asset.tempoBpm);this.nextBeat=from;
  this.playing=true;this.schedule();this.timer=setInterval(()=>this.schedule(),25);this.onState('播放中');
 }
 async update(asset){
  if(!this.playing)return;const token=this.token,rev=this.updateRevision=(this.updateRevision||0)+1;this.updateController?.abort();this.updateController=new AbortController();let rendered;try{rendered=await this.renderer(this.grooveOnly?{...asset,notes:[]}:asset,{startTick:this.start,endTick:this.end,includeGroove:true},this.updateController.signal);}catch(e){if(e.name==='AbortError')return;throw e;}if(!this.playing||token!==this.token||rev!==this.updateRevision)return;const b=renderedBuffer(this.ctx,rendered);this.buffer=b;this.asset=clone(asset);
 }
 schedule(){
  if(!this.playing)return;const now=this.ctx.currentTime;
  while(this.nextCycle<now+.15){this.source(this.buffer,this.nextCycle);this.nextCycle+=this.cycleSeconds;if(!this.loop){this.nextCycle=Infinity;break;}}
  if(this.metro){
   const elapsed=Math.max(0,now-this.started),until=elapsed+.15,beatSec=60/this.asset.tempoBpm;
   while(ticksToSeconds(this.nextBeat-this.start,this.asset.tempoBpm)<until){const t=this.started+ticksToSeconds(this.nextBeat-this.start,this.asset.tempoBpm);if(t>=now&&(!this.loop?this.nextBeat<this.end:true))this.click(t);this.nextBeat+=960;}
  }
  if(!this.loop&&now>=this.started+this.cycleSeconds+this.buffer.duration-this.cycleSeconds){this.positionTick=0;this.stop();this.onState('播放結束');}
 }
 source(buffer,when,preview=false){
  const pool=preview?this.auditions:this.sources;
  if(pool.size>=32){const oldest=pool.values().next().value;oldest.gain.gain.setTargetAtTime(0,this.ctx.currentTime,.003);oldest.node.stop(this.ctx.currentTime+.02);}
  const node=this.ctx.createBufferSource(),gain=this.ctx.createGain();node.buffer=buffer;node.connect(gain);gain.connect(this.master);const item={node,gain};pool.add(item);this.maxSources=Math.max(this.maxSources,this.sources.size);if(!preview)this.scheduled++;
  node.onended=()=>{node.disconnect();gain.disconnect();pool.delete(item);};node.start(Math.max(this.ctx.currentTime,when));
 }
 click(when){if(this.metroVoice==='visual')return;const samples=drum(this.metroVoice||'electronic',44100,this.metroGain*3);const b=this.ctx.createBuffer(1,samples.length,44100);b.copyToChannel(samples,0);this.source(b,when);}

 pause(){this.positionTick=this.position();this.stop(false);this.onState('已暫停');}
 stop(reset=true){this.updateController?.abort();++this.token;this.renderController?.abort();this.renderController=null;clearInterval(this.timer);this.playing=false;
  if(this.ctx)for(const {node,gain}of this.sources){gain.gain.cancelScheduledValues(this.ctx.currentTime);gain.gain.setTargetAtTime(0,this.ctx.currentTime,.003);try{node.stop(this.ctx.currentTime+.025);}catch{}}
  this.endPreview();if(reset)this.positionTick=0;this.onState('已停止');
 }
 async audition(pitch,patch){const ticket=this.token;await this.unlock();if(ticket!==this.token)return;this.endPreview();
  const samples=renderNote({durationTicks:480,pitch,velocity:.7},patch,96);for(let i=0;i<samples.length;i++)samples[i]*=MASTER*.8;
  const buffer=this.ctx.createBuffer(1,samples.length,SAMPLE_RATE);buffer.copyToChannel(samples,0);this.source(buffer,this.ctx.currentTime,true);
 }
 beginPreview(pitch,patch){
  if(!this.ctx||this.ctx.state!=='running')return;
  this.endPreview();const gain=this.ctx.createGain();gain.gain.setValueAtTime(0,this.ctx.currentTime);gain.gain.linearRampToValueAtTime(MASTER*.55*patch.portable.gain,this.ctx.currentTime+.025);gain.connect(this.master);
  const oscillators=patch.portable.partials.map(p=>{const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.frequency.value=Math.min(this.ctx.sampleRate*.49,pitchToHz(pitch)*p.ratio);g.gain.value=p.amplitude;o.connect(g);g.connect(gain);o.start();return{o,g,ratio:p.ratio};});this.preview={gain,oscillators};
 }
 movePreview(pitch){if(this.preview)for(const x of this.preview.oscillators)x.o.frequency.setTargetAtTime(Math.min(this.ctx.sampleRate*.49,pitchToHz(pitch)*x.ratio),this.ctx.currentTime,.01);}
 endPreview(){if(this.ctx)for(const {node,gain}of this.auditions){gain.gain.setTargetAtTime(0,this.ctx.currentTime,.004);try{node.stop(this.ctx.currentTime+.03);}catch{}}const p=this.preview;if(!p)return;this.preview=null;const t=this.ctx.currentTime;p.gain.gain.setTargetAtTime(0,t,.005);for(const x of p.oscillators){x.o.stop(t+.04);x.o.onended=()=>{x.o.disconnect();x.g.disconnect();};}setTimeout(()=>p.gain.disconnect(),80);}
 dispose(){this.stop();this.ctx?.close();}
}
