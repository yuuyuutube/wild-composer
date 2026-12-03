import {renderAsset} from './audio.mjs?v=1.0.3-80efc6f1f7f1';
self.onmessage=({data})=>{try{const r=renderAsset(data.asset,data.options);self.postMessage(r,[r.samples.buffer]);}catch(e){self.postMessage({error:e.message});}};
