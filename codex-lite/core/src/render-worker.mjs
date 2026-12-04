import {renderAsset} from './audio.mjs?v=1.3.2-6114aaafbe80';
self.onmessage=({data})=>{try{const r=renderAsset(data.asset,data.options);self.postMessage(r,[r.samples.buffer]);}catch(e){self.postMessage({error:e.message});}};
