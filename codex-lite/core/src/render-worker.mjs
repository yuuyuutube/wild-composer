import {renderAsset} from './audio.mjs?v=1.2.1-7474ef950232';
self.onmessage=({data})=>{try{const r=renderAsset(data.asset,data.options);self.postMessage(r,[r.samples.buffer]);}catch(e){self.postMessage({error:e.message});}};
