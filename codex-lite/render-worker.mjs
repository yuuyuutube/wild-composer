import {renderCollage} from './core/04-music-collage/render.mjs?v=1.3.2-6114aaafbe80';
import {matchPreview} from './core/src/library/preview.mjs?v=1.3.2-6114aaafbe80';
self.onmessage=({data:{project,options={},match=false}})=>{
  try{let out=renderCollage(project,options);if(match)out=matchPreview(out,{maxBoost:2.5,target:.035});self.postMessage(out,[out.samples.buffer,...(out.channelData??[]).map(c=>c.buffer)]);}
  catch(e){self.postMessage({error:e.message});}
};
