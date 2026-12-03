import {renderCollage} from '../codex/04-music-collage/render.mjs';
import {matchPreview} from '../codex/src/library/preview.mjs';
self.onmessage=({data:{project,options={},match=false}})=>{
  try{let out=renderCollage(project,options);if(match)out=matchPreview(out,{maxBoost:2.5,target:.035});self.postMessage(out,[out.samples.buffer,...(out.channelData??[]).map(c=>c.buffer)]);}
  catch(e){self.postMessage({error:e.message});}
};
