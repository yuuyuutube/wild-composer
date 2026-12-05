import {createGraph,buildVoice,patchFromTimbre,timbreById} from '../vendor/claude-audio.mjs';
const patch = patchFromTimbre(timbreById('felt'));
// One exclusive session. Async unlocks are guarded so a late resume cannot restart old audio.
export class LessonAudio {
  ctx=null; graph=null; voices=[]; timer=null; token=0; id=null; volume=.5; onstate=()=>{}; started=0; duration=0;
  async unlock(){
    if(!this.ctx){this.ctx=new AudioContext();this.graph=createGraph(this.ctx,.5);this.graph.wet.gain.value=0;this.analyser=this.ctx.createAnalyser();this.analyser.fftSize=2048;this.graph.out.connect(this.analyser);}
    if(this.ctx.state!=='running')await this.ctx.resume();
    if(this.ctx.state!=='running')throw Error('瀏覽器尚未啟動音訊，請再按一次播放。');
  }
  stop(){this.token++;clearTimeout(this.timer);if(this.ctx)for(const v of this.voices)v.kill(this.ctx.currentTime);this.voices=[];this.id=null;this.onstate();}
  async play(id,events,{toggle=false}={}){
    const same=this.id===id;this.stop();if(same&&toggle)return;
    const token=this.token;await this.unlock();if(token!==this.token)return;
    this.graph.master.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.015);
    this.id=id;this.started=this.ctx.currentTime+.025;
    this.voices=events.map(n=>buildVoice(this.graph,patch,{...n,on:this.started+n.at,curve:[]},this.graph.input,false));
    this.duration=Math.max(...this.voices.map(v=>v.end))-this.started;
    this.onstate();this.timer=setTimeout(()=>{if(token===this.token){this.id=null;this.voices=[];this.onstate();}},(this.duration+.04)*1000);
  }
  setVolume(v){this.volume=v;if(this.ctx)this.graph.master.gain.setTargetAtTime(v,this.ctx.currentTime,.02);}
  get position(){return this.id?Math.max(0,this.ctx.currentTime-this.started):0;}
  async render(events){
    const length=Math.max(...events.map(e=>e.at+e.hold))+1.2;
    const ctx=new OfflineAudioContext(1,Math.ceil(length*44100),44100),g=createGraph(ctx,.5);g.wet.gain.value=0;
    for(const n of events)buildVoice(g,patch,{...n,on:n.at,curve:[]},g.input,false);
    return ctx.startRendering();
  }
}
