import {drum} from '../groove.mjs?v=1.3.2-6114aaafbe80';
import {random} from '../domain.mjs?v=1.3.2-6114aaafbe80';
export const kits=[{id:'paper',name:'紙與木',description:'溫暖、乾淨，讓手指靠近'},{id:'velvet',name:'絨布夜色',description:'低沉、柔軟，留出呼吸'},{id:'glass',name:'玻璃花園',description:'清亮、金屬，共振短尾'}];
export function rhythmDrum(role,rate=44100,velocity=1,kit='paper'){
 if(!kits.some(k=>k.id===kit))kit='paper';
 const legacy={kick:'kick',snare:'snare','closed-hat':'hat',ride:'ride',woodblock:'wood'};
 if(legacy[role]&&kit==='paper')return drum(legacy[role],rate,velocity);
 const durations={kick:.48,snare:.24,'closed-hat':.085,'open-hat':.5,clap:.23,rim:.075,'low-tom':.5,'high-tom':.34,crash:1.1,ride:.55,shaker:.12,tambourine:.3,cowbell:.22,woodblock:.1,'hand-drum':.38,fx:.65};
 const out=new Float32Array(Math.ceil((durations[role]??.2)*rate)),rnd=random(514+Object.keys(durations).indexOf(role)),warm=kit==='velvet',bright=kit==='glass',tune=warm?.82:bright?1.22:1;let phase=0,previous=0,low=0;
 for(let i=0;i<out.length;i++){const t=i/rate,n=rnd()*2-1,high=n-previous;previous=n;low+=.12*(n-low);let v=0;
 if(role==='kick'){phase+=2*Math.PI*(45+110*Math.exp(-t*36))*tune/rate;v=(Math.sin(phase)+high*.12*Math.exp(-t*130))*Math.exp(-t*12);}
 else if(role==='snare')v=(low*.9+high*.22+Math.sin(t*2*Math.PI*182*tune)*.35)*Math.exp(-t*25);
 else if(role==='clap'){const bursts=[0,.011,.023].reduce((v,start)=>v+(t>=start?n*Math.exp(-(t-start)*65):0),0);v=bursts*.45+high*.22*Math.exp(-t*22);}
 else if(['low-tom','high-tom','hand-drum'].includes(role)){const f=role==='low-tom'?92:role==='high-tom'?148:205;phase+=2*Math.PI*f*tune*(1+.55*Math.exp(-t*40))/rate;v=(Math.sin(phase)+.28*Math.sin(phase*1.59)+n*.09*Math.exp(-t*80))*Math.exp(-t*(role==='hand-drum'?14:10));}
 else if(role==='rim'||role==='woodblock')v=(Math.sin(t*2*Math.PI*(role==='rim'?1760:740)*tune)+.4*Math.sin(t*2*Math.PI*1180*tune))*Math.exp(-t*(role==='rim'?85:65));
 else if(role==='cowbell')v=(Math.sin(t*2*Math.PI*540*tune)+.65*Math.sin(t*2*Math.PI*802*tune)+.2*Math.sin(t*2*Math.PI*1591))*Math.exp(-t*22);
 else if(role==='fx')v=(Math.sin(t*2*Math.PI*(900*tune+t*1200))*Math.exp(-t*12)+high*.2*Math.exp(-t*7));
 else {const metal=[1,1.342,1.731,2.219,2.791,3.423].reduce((v,f)=>v+Math.sin(t*2*Math.PI*(role==='ride'?820:1450)*f*tune),0)/8;const decay=role==='closed-hat'?80:role==='open-hat'?10:role==='crash'?5:role==='shaker'?40:role==='tambourine'?18:9;v=(high*.32+metal*.35)*Math.exp(-t*decay);if(role==='shaker')v=high*.65*Math.sin(Math.min(1,t/.045)*Math.PI*.5)*Math.exp(-t*35);if(role==='tambourine')v*=.7+.3*Math.sin(t*2*Math.PI*37);}
 out[i]=v*velocity*(warm?.21:.24)*Math.min(1,t/.0015);
 }return out;
}
