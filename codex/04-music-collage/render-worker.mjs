import {renderCollage} from './render.mjs';
self.onmessage=({data})=>{try{const out=renderCollage(data.project,data.options);self.postMessage(out,[out.samples.buffer,...(out.channelData??[]).map(c=>c.buffer)]);}catch(e){self.postMessage({error:e.message});}};
