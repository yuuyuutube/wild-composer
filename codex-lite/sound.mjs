import {AudioEngine,wavBytes} from './core/src/audio.mjs?v=1.3.2-6114aaafbe80';
import {duration,C} from './composer.mjs?v=1.3.2-6114aaafbe80';
export function render(project,options={},signal,match=false){return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./render-worker.mjs?v=1.3.2-6114aaafbe80',import.meta.url),{type:'module'});
  const clean=()=>{worker.terminate();signal?.removeEventListener('abort',abort);};
  const abort=()=>{clean();reject(new DOMException('已停止準備聲音','AbortError'));};
  if(signal?.aborted)return abort();signal?.addEventListener('abort',abort,{once:true});
  worker.onmessage=({data})=>{clean();data.error?reject(Error(data.error)):resolve(data);};worker.onerror=e=>{clean();reject(Error(e.message||'聲音準備失敗'));};
  worker.postMessage({project,options,match});
});}
export function player(onState){return new AudioEngine(onState,(a,o,signal)=>render(a.project,o,signal,a.match));}
export const playable=(project,match=true)=>({tempoBpm:project.tempoBpm,lengthTicks:C.length(project),project,match});
export {wavBytes,duration};
