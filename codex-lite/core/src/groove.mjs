import {validateRhythm} from './rhythm/contract.mjs?v=1.3.2-6114aaafbe80';
import {rhythmDrum} from './rhythm/sound.mjs?v=1.3.2-6114aaafbe80';
import {newGrooves} from './library/sound.mjs?v=1.3.2-6114aaafbe80';
import {random,ticksToSeconds} from './domain.mjs?v=1.3.2-6114aaafbe80';
const patterns=[
 ['Velvet Groove',[0,1680,2640],[1000,2940],[0,480,960,1560,1920,2400,2880,3480]],
 ['Midnight Jazz',[0,1920],[960,2880],[0,640,960,1600,1920,2560,2880,3520]],
 ['Funky Steps',[0,720,1680,2400,3120],[960,2760,2880],[0,240,480,720,960,1440,1680,1920,2160,2400,2880,3120,3360,3600]],
 ['Lazy Afternoon',[0,2040],[1040,3000],[40,520,1000,1480,1960,2440,2920,3400]],
 ['Arcade',[0,960,1920,2880],[480,2400],[0,480,960,1440,1920,2400,2880,3360]],
 ['Minimal',[0],[1920],[960,2880]]
];
export const grooves=patterns.map(([name,k,s,h],i)=>({id:`groove-${i}`,name,lengthTicks:3840,hits:[...k.map(offsetTick=>({offsetTick,voiceId:'kick',velocity:.8})),...s.map((offsetTick,j)=>({offsetTick,voiceId:i===1?'brush':i===5?'wood':'snare',velocity:j%2?.65:.8})),...h.map((offsetTick,j)=>({offsetTick,voiceId:i===1?'ride':'hat',velocity:j%2?.32:.5}))].sort((a,b)=>a.offsetTick-b.offsetTick)}));
export const allGrooves=[...grooves,...newGrooves];
export function drum(voice,rate=44100,velocity=1){const duration=voice==='kick'?.42:voice==='ride'?.32:voice==='snare'||voice==='brush'?.2:.09;const out=new Float32Array(Math.ceil(rate*duration)),rnd=random(417);let phase=0,previous=0;
 for(let i=0;i<out.length;i++){const t=i/rate,noise=rnd()*2-1;let v;
 if(voice==='kick'){phase+=2*Math.PI*(48+100*Math.exp(-t*38))/rate;v=Math.sin(phase)*Math.exp(-t*13);}
 else if(voice==='snare'||voice==='brush')v=(noise*.72+Math.sin(t*2*Math.PI*185)*.28)*Math.exp(-t*(voice==='brush'?22:32));
 else if(voice==='wood')v=(Math.sin(t*2*Math.PI*740)+.4*Math.sin(t*2*Math.PI*1180))*Math.exp(-t*65);
 else if(voice==='heart')v=Math.sin(t*2*Math.PI*85)*Math.exp(-t*45);
 else if(voice==='electronic')v=Math.sin(t*2*Math.PI*1200)*Math.exp(-t*80);
 else{v=(noise-previous)*.45*Math.exp(-t*(voice==='ride'?18:65));previous=noise;}
 out[i]=v*velocity*.24*Math.min(1,t/.002);
 }return out;}
export function grooveHits(settings,startTick,endTick){if(settings?.wrf){if(!settings.enabled)return[];const a=validateRhythm(settings.wrf),result=[];for(let base=0;base<endTick;base+=a.lengthTicks)for(const h of a.hits)if(h.tick+base>=startTick&&h.tick+base<endTick){const v=a.voices.find(v=>v.id===h.voiceId);result.push({tick:base+h.tick,voiceId:v.role,velocity:h.velocity,voiceGain:v.gain,kit:a.extensions?.['codex.rhythmKit']?.id??'paper'});if(result.length>=50000)throw Error('重複節奏超過 50,000 個事件');}return result;}if(settings?.version!==1||!settings?.enabled||!Array.isArray(settings.hits)||settings.hits.length>256)return[];const length=settings.lengthTicks;if(!Number.isInteger(length)||length<240||length>30720)return[];const result=[];for(let base=startTick;base<endTick;base+=length)for(const h of settings.hits){if(!h||typeof h!=='object'||!Number.isInteger(h.offsetTick)||h.offsetTick<0||h.offsetTick>=length||!['kick','snare','brush','wood','hat','ride','heart','electronic'].includes(h.voiceId)||!Number.isFinite(h.velocity)||h.velocity<0||h.velocity>1)continue;let tick=base+h.offsetTick;if(settings.swing&&h.offsetTick%480===240)tick+=Math.round(Math.max(0,Math.min(.4,settings.swing))*240);if(tick<endTick)result.push({...h,tick});if(result.length>=8192)return result;}return result;}
export function mixGroove(rendered,settings,bpm,startTick=0,endTick=Math.round(rendered.musicDuration*bpm*960/60)){
 const hits=grooveHits(settings,startTick,endTick),volume=Math.max(0,Math.min(.7,Number(settings?.volume)||0));let samples=rendered.samples;
 const tail=hits.length?Math.max(...hits.map(h=>Math.round(ticksToSeconds(h.tick-startTick,bpm)*rendered.rate)+(h.voiceGain!==undefined?rhythmDrum(h.voiceId,rendered.rate):drum(h.voiceId,rendered.rate)).length)):0;
 if(tail>samples.length){const b=new Float32Array(tail);b.set(samples);samples=b;}
 for(const h of hits){let d=h.voiceGain!==undefined?rhythmDrum(h.voiceId,rendered.rate,h.velocity,h.kit):drum(h.voiceId,rendered.rate,h.velocity);if(h.voiceId==='open-hat'){const close=hits.filter(x=>x.tick>=h.tick&&x.voiceId==='closed-hat'&&x.velocity>0).sort((a,b)=>a.tick-b.tick)[0];if(close)d=d.subarray(0,Math.round(ticksToSeconds(close.tick-h.tick,bpm)*rendered.rate));}const offset=Math.round(ticksToSeconds(h.tick-startTick,bpm)*rendered.rate);for(let i=0;i<d.length;i++)samples[offset+i]+=d[i]*volume*(h.voiceGain??1);}
 let peak=0;for(let i=0;i<samples.length;i++){if(Math.abs(samples[i])>.85)samples[i]=Math.sign(samples[i])*(.85+.14*Math.tanh((Math.abs(samples[i])-.85)/.14));peak=Math.max(peak,Math.abs(samples[i]));}
 return {...rendered,samples,peak,duration:samples.length/rendered.rate};
}
