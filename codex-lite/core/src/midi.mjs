import {clamp} from './domain.mjs?v=1.3.2-6114aaafbe80';
const vlq=n=>{let bytes=[n&127];while(n>>=7)bytes.unshift((n&127)|128);return bytes;};
const str=s=>[...s].flatMap(c=>c.charCodeAt(0));
const uint32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255];
const chunk=(name,data)=>[...str(name),...uint32(data.length),...data];
export function midiBytes(a){
 if(a.lengthTicks>0x0fffffff)throw Error('片段太長，超出普通 MIDI 的時間範圍；請先縮短，或保存 WMF。');
 const tempo=Math.round(60000000/a.tempoBpm),conductor=[0,255,81,3,tempo>>16&255,tempo>>8&255,tempo&255,0,255,88,4,4,2,24,8,...vlq(a.lengthTicks),255,47,0];
 const tracks=a.tracks.map((track,i)=>{
  const channel=i%15>=9?i%15+1:i%15,events=[];
  for(const n of a.notes.filter(n=>n.trackId===track.id&&n.velocity>0)){const pitch=clamp(Math.round(n.pitch),0,127);events.push([n.startTick,1,[144+channel,pitch,Math.max(1,Math.round(n.velocity*127))]]);events.push([n.startTick+n.durationTicks,0,[128+channel,pitch,0]]);}
  events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const name=[...new TextEncoder().encode(track.name)];let bytes=[0,255,3,...vlq(name.length),...name,0,176+channel,7,Math.round(track.gain*127)],time=0;
  for(const [tick,,data]of events){bytes.push(...vlq(tick-time),...data);time=tick;}
  bytes.push(...vlq(a.lengthTicks-time),255,47,0);return chunk('MTrk',bytes);
 });
 const count=tracks.length+1;return new Uint8Array([...str('MThd'),0,0,0,6,0,1,count>>8,count&255,3,192,...chunk('MTrk',conductor),...tracks.flat()]);
}
export const midiLoss=a=>a.notes.some(n=>n.pitch%1!==0||n.pitchCurve?.length>0);
