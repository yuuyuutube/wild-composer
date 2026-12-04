import {renderAsset} from './audio.mjs?v=1.1.0-0617b6332b65';
self.onmessage=({data})=>{try{const r=renderAsset(data.asset,data.options);self.postMessage(r,[r.samples.buffer]);}catch(e){self.postMessage({error:e.message});}};
