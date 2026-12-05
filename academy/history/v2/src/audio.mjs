import {createGraph,buildVoice,patchFromTimbre,timbreById} from '../vendor/claude-audio.mjs';
const patches=Object.fromEntries(['felt','amber','wood','roundbass'].map(k=>[k,patchFromTimbre(timbreById(k))]));
// A fixed synthesized kit keeps A/B attacks identical, including the hat noise.
function drum(g,n,on){
 const ctx=g.ctx,source=ctx.createBufferSource(),length=Math.ceil(ctx.sampleRate*n.hold);
 const buffer=ctx.createBuffer(1,length,ctx.sampleRate),samples=buffer.getChannelData(0);
 let phase=0,seed=117,prev=0;
 for(let i=0;i<length;i++){
  const t=i/ctx.sampleRate;
  phase+=2*Math.PI*(52+90*Math.exp(-t*44))/ctx.sampleRate;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const noise=seed/2147483648-1;
  const value=n.tone==='kick'?Math.sin(phase)*Math.exp(-t*20):
   n.tone==='rim'?(Math.sin(1100*t*2*Math.PI)+.4*noise)*Math.exp(-t*65):(noise-prev)*Math.exp(-t*51);
  samples[i]=value*n.gain*Math.min(1,t*800,(length-i)/100);
  prev=noise;
 }
 const out=ctx.createGain();source.buffer=buffer;source.connect(out).connect(g.input);source.start(on);
 return {end:on+n.hold,kill(t){out.gain.setTargetAtTime(0,t,.003);source.stop(t+.018);}};
}
function schedule(g,events,start){
 return events.map(n=>n.track==='drums'?drum(g,n,start+n.at):
  buildVoice(g,patches[n.tone||'felt'],{...n,on:start+n.at,curve:[]},g.input,false));
}
function graph(ctx,level){
 const g=createGraph(ctx,level);g.wet.gain.value=0;return g;
}
export class LessonAudio {
 ctx=null;voices=[];token=0;id=null;volume=.5;onstate=()=>{};started=0;
 async unlock(){
  if(!this.ctx){this.ctx=new AudioContext();this.graph=graph(this.ctx,this.volume);}
  if(this.ctx.state!=='running')await this.ctx.resume();
  if(this.ctx.state!=='running')throw Error('請再按一次播放，啟動瀏覽器音訊。');
 }
 stop(){
  this.token++;clearTimeout(this.timer);
  if(this.ctx)for(const v of this.voices)if(v.end>this.ctx.currentTime)v.kill(this.ctx.currentTime);
  this.voices=[];this.id=null;this.onstate();
 }
 async play(id,events,{toggle=false}={}){
  const same=this.id===id;this.stop();if(same&&toggle)return;
  const token=this.token;await this.unlock();if(token!==this.token)return;
  this.id=id;this.started=this.ctx.currentTime+.06;
  this.voices=schedule(this.graph,events,this.started);
  this.duration=Math.max(...this.voices.map(v=>v.end))-this.started;
  this.onstate();
  const finish=()=>{
   if(token!==this.token)return;
   const remaining=this.duration-this.position;
   if(remaining>0){this.timer=setTimeout(finish,remaining*1000+15);return;}
   this.id=null;this.voices=[];this.onstate();
  };
  finish();
 }
 setVolume(v){this.volume=v;if(this.ctx)this.graph.master.gain.setTargetAtTime(v,this.ctx.currentTime,.02);}
 get position(){return this.id?Math.max(0,this.ctx.currentTime-this.started):0;}
 async render(events){
  const length=Math.max(...events.map(e=>e.at+e.hold))+1.2;
  const ctx=new OfflineAudioContext(1,Math.ceil(length*44100),44100);
  schedule(graph(ctx,.5),events,0);
  return ctx.startRendering();
 }
}
