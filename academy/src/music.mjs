export const CHORDS = {major:[60,64,67], minor:[60,63,67]};
export const noteName = p => ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'][((p%12)+12)%12];
export const pitchLabel = p => `${noteName(p)}${Math.floor(p/12)-1}`;
export const hz = p => 440 * 2 ** ((p-69)/12);
export const ev = (pitch,at=0,hold=1.5,gain=.65) => ({pitch,at,hold,gain,velocity:.55});
export function chordEvents(type='major',at=0,hold=1.5){return CHORDS[type].map(p=>ev(p,at,hold));}
export function layerEvents(mode){return mode==='single'?[ev(60)]:mode==='sequence'?[60,64,67].map((p,i)=>ev(p,i*.6,.48)):chordEvents();}
export function contextEvents(mode){
  const melody=[79,79,84,79].map((p,i)=>ev(p,i*(60/72),.62,.6));
  return mode==='solo'?melody:[...chordEvents(mode,0,3.2).map(n=>({...n,pitch:n.pitch-12,gain:.55})),...melody];
}
export function seedEvents(type='major'){
  return [CHORDS[type].map(p=>p-12),[45,48,52],[53,57,60],[55,59,62]].flatMap((ps,i)=>ps.map(p=>ev(p,i*4*60/72,3.1,.65)));
}
export function seedSnapshot(type,note=''){
  return {format:'wild-composer-academy-seed',version:1,stage:'harmony-01',title:'The Academy Song · 和聲種子',bpm:72,meter:[4,4],lengthBeats:16,firstChord:type==='minor'?'Cm':'C',note,events:seedEvents(type),baseline:seedEvents('major'),notice:'四小節和聲草稿，尚非完整歌曲；非 WMF 交換格式。'};
}
export function wavBytes(buffer){
  const n=buffer.length, bytes=new ArrayBuffer(44+n*2),v=new DataView(bytes),str=(off,s)=>[...s].forEach((c,i)=>v.setUint8(off+i,c.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
  const d=buffer.getChannelData(0);for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,d[i]))*32767),true);return bytes;
}
