import {clearLeadTracks} from './lead-tone.mjs?v=1.3.2-6114aaafbe80';
// Lite's friendly default: concert-pitch melody, chord-aware landings and one clear voice.
// The original 01–05 engines and stored revisions remain expressive and untouched.
import {clone,sliceNote} from './core/src/domain.mjs?v=1.3.2-6114aaafbe80';
export const FIT_VERSION=3;
const pc=x=>((Math.round(x)%12)+12)%12;
const signature=ns=>JSON.stringify([...ns].sort((a,b)=>a.id.localeCompare(b.id)).map(n=>[n.id,n.trackId,n.startTick,n.durationTicks,n.pitch,n.velocity,n.pitchCurve]));
export function harmonyRegions(source,reference=null){
  if(source.regions?.[0]?.pitches)return source.regions.map(r=>({start:r.startTick,end:r.startTick+r.durationTicks,tones:[...new Set(r.pitches.map(pc))],voiced:r.pitches,stable:r.theory?.intervals?.slice(0,3).map(n=>pc(r.theory.root+n))??[...new Set(r.pitches.map(pc))]}));
  const regions=source.extensions?.['codex.harmonyContext']?.regions??[];
  return regions.filter(r=>r.confidence==='known'&&r.corePitchClasses.length).map(r=>{
    const track=source.tracks.find(t=>r.sourceTrackIds.includes(t.id)),id=track?.extensions?.['codex.harmony']?.regionId;
    const original=reference?.regions.find(r=>r.id===id||r.id+'-landing'===id);
    const tones=[...new Set(r.corePitchClasses)],stable=original?.theory?.intervals?.slice(0,3).map(n=>pc(original.theory.root+n)).filter(n=>tones.includes(n));
    const voiced=source.notes.filter(n=>r.sourceTrackIds.includes(n.trackId)&&source.tracks.find(t=>t.id===n.trackId)?.extensions?.['codex.harmony']?.role==='upper'&&n.startTick<r.endTick&&n.startTick+n.durationTicks>r.startTick).map(n=>n.pitch);
    return {start:r.startTick,end:r.endTick,tones,voiced,stable:stable?.length?stable:tones};
  });
}
export function fitMelody(asset,harmony,{trackIds=asset.tracks.map(t=>t.id),previousPitch=null,reference=null}={}){
  const out=clearLeadTracks(asset,trackIds),regions=harmonyRegions(harmony,reference),selected=new Set(trackIds),result=asset.notes.filter(n=>!selected.has(n.trackId)).map(clone);
  for(const trackId of trackIds){
    const notes=asset.notes.filter(n=>n.trackId===trackId).sort((a,b)=>a.startTick-b.startTick||a.id.localeCompare(b.id));let previous=previousPitch;
    notes.forEach((note,index)=>{
      // A singing voice must not accidentally overlap itself after a time mutation.
      const end=Math.min(note.startTick+note.durationTicks,notes[index+1]?.startTick>note.startTick?notes[index+1].startTick:asset.lengthTicks);
      const cuts=[...new Set([note.startTick,...regions.flatMap(r=>[r.start,r.end]).filter(t=>t>note.startTick&&t<end),end])].sort((a,b)=>a-b);
      for(let j=0;j<cuts.length-1;j++){
        const start=cuts[j],stop=cuts[j+1],n=sliceNote(note,start,stop);if(!n)continue;
        if(cuts.length>2)n.id=note.id+'-fit-'+j;
        const r=regions.find(r=>start>=r.start&&start<r.end);
        if(r){
          const strong=start%960<240||n.durationTicks>=720||index===notes.length-1;
          const tones=strong?r.stable:r.tones;
          let allowed=Array.from({length:34},(_,k)=>55+k).filter(p=>tones.includes(pc(p)));
          const floor=Math.max(67,Math.min(79,Math.max(60,...(r.voiced??[]))+3));
          const above=allowed.filter(p=>p>=floor);if(above.length)allowed=above;
          const clashes=p=>(r.voiced??[]).filter(v=>[1,13].includes(Math.abs(p-v))).length;
          const least=Math.min(...allowed.map(clashes));allowed=allowed.filter(p=>clashes(p)===least);
          if(previous!==null){const nearby=allowed.filter(p=>Math.abs(p-previous)<=7);if(nearby.length)allowed=nearby;}
          if(allowed.length)n.pitch=allowed.sort((a,b)=>(Math.abs(a-(note.pitch<floor?note.pitch+12:note.pitch))+(previous===null?0:.35*Math.abs(a-previous)))-(Math.abs(b-(note.pitch<floor?note.pitch+12:note.pitch))+(previous===null?0:.35*Math.abs(b-previous)))||a-b)[0];
        }else n.pitch=Math.round(note.pitch); // no guessed harmony; only remove accidental fractional pitch
        previous=n.pitch;result.push(n);
      }
    });
  }
  out.notes=result.sort((a,b)=>a.startTick-b.startTick||a.trackId.localeCompare(b.trackId)||a.id.localeCompare(b.id));
  if(signature(out.notes)!==signature(asset.notes)){
    (out.extensions??={})['codex.liteHarmonyFit']={version:FIT_VERSION,sourceId:asset.id,policy:'actual chord tones, stable long notes, maximum nearby melodic leap; unknown regions remain unharmonized'};
  }
  return out;
}
export function repairArrangement(project,harmony,{previousByNoteId={}}={}){
  const out=clone(project);
  for(const block of out.assets){const ids=Object.keys(block.roles).filter(id=>['melody','response','decoration'].includes(block.roles[id]));if(ids.length){const first=block.sourceSnapshot.notes.filter(n=>ids.includes(n.trackId)).sort((a,b)=>a.startTick-b.startTick)[0];block.sourceSnapshot=fitMelody(block.sourceSnapshot,block.sourceSnapshot,{trackIds:ids,reference:harmony,previousPitch:previousByNoteId[first?.id]??null});}}
  return out;
}
export function sameNotes(a,b){return signature(a.notes)===signature(b.notes);}
