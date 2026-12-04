// Lite-only, embedded portable lead snapshots. Shared 01–05 presets stay unchanged.
import {clone} from './core/src/domain.mjs?v=1.3.2-6114aaafbe80';
export const LEAD_VERSION=1;
export function clearLeadPatch(patch){
 if(patch.extensions?.['codex.liteLead']?.version===LEAD_VERSION)return clone(patch);
 const out=clone(patch),sourceId=patch.id;out.id=sourceId+'-lite-lead-v'+LEAD_VERSION;
 // A melodic lead uses harmonic partials: a 1.498 partial otherwise adds a loud parallel fifth.
 const amplitudes=new Map();for(const p of out.portable.partials){const ratio=Math.max(1,Math.round(p.ratio));amplitudes.set(ratio,(amplitudes.get(ratio)||0)+p.amplitude);}
 out.portable.partials=[...amplitudes].map(([ratio,amplitude])=>({ratio,amplitude}));
 out.portable.releaseSec=Math.min(.06,out.portable.releaseSec);
 (out.extensions??={})['codex.liteLead']={version:LEAD_VERSION,sourceId,policy:'harmonic spectrum and short monophonic release'};
 return out;
}
export function clearLeadTracks(asset,trackIds=asset.tracks.map(t=>t.id)){
 const out=clone(asset),ids=new Set(trackIds),replacements=new Map();
 for(const track of out.tracks.filter(t=>ids.has(t.id))){const original=out.patches.find(p=>p.id===track.patchId);if(!original)continue;const patch=clearLeadPatch(original);if(!replacements.has(patch.id))replacements.set(patch.id,patch);track.patchId=patch.id;}
 out.patches=out.patches.filter(p=>out.tracks.some(t=>t.patchId===p.id));for(const patch of replacements.values())if(!out.patches.some(p=>p.id===patch.id))out.patches.push(patch);
 return out;
}
export function sameLead(a,b){
 const snapshot=x=>JSON.stringify({notes:x.notes.toSorted((a,b)=>a.id.localeCompare(b.id)),tracks:x.tracks.map(t=>[t.id,t.patchId]).sort(),patches:x.patches.map(p=>[p.id,p.portable]).sort((a,b)=>a[0].localeCompare(b[0]))});return snapshot(a)===snapshot(b);
}
