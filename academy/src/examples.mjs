import {song,beat,bar} from './song.mjs';
import {ev} from './music.mjs';
const opening=(to,part='all')=>song('000',{to,part});
const lead=opening(1,'lead');
const firstTwo=opening(2);
function rhythm(early){
 const notes=[];
 for(let i=0;i<4;i++){
  notes.push({...ev(0,i*beat,.22*beat,.29),tone:'kick',track:'drums',measure:0});
  notes.push({...ev(72,(i-(early&&i%2?.25:0))*beat,.38*beat,.48),tone:'felt',track:'keys',measure:0});
 }
 return notes;
}
export const versions={all:'保留全部',space:'讓琴退場',quiet:'讓低音與鼓退場'};
export function ending(choice){
 return song('00',{coda:true}).filter(n=>n.measure<2||choice==='all'||(choice==='space'?n.track!=='keys':['keys','lead'].includes(n.track)));
}
export const performances={
 voice:lead,wood:lead.map(n=>({...n,tone:'wood'})),
 up:lead.map(n=>({...n,pitch:n.pitch+3})),square:lead.map((n,i)=>({...n,at:i*beat,hold:.72*beat})),
 even:rhythm(false),early:rhythm(true),
 mix:firstTwo,low:opening(2,'bass'),mel:opening(2,'lead'),pair:firstTwo.filter(n=>['bass','drums'].includes(n.track)),
 build:song().filter(n=>n.measure>=4||['keys','lead'].includes(n.track)),
 ...Object.fromEntries(Object.keys(versions).map(k=>[k,ending(k)]))
};
export {beat,bar};
