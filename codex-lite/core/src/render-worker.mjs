import {renderAsset} from './audio.mjs?v=1.0.4-f975533780c4';
self.onmessage=({data})=>{try{const r=renderAsset(data.asset,data.options);self.postMessage(r,[r.samples.buffer]);}catch(e){self.postMessage({error:e.message});}};
