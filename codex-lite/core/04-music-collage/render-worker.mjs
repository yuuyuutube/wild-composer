import {renderCollage} from './render.mjs?v=1.3.2-6114aaafbe80';
self.onmessage=({data})=>{try{const out=renderCollage(data.project,data.options);self.postMessage(out,[out.samples.buffer,...(out.channelData??[]).map(c=>c.buffer)]);}catch(e){self.postMessage({error:e.message});}};
