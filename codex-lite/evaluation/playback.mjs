import {quick,back} from '../state.mjs?v=1.3.2-6114aaafbe80';import {generate,preview,C} from '../composer.mjs?v=1.3.2-6114aaafbe80';import {player,playable} from '../sound.mjs?v=1.3.2-6114aaafbe80';
const result=document.querySelector('#result'),audio=player(s=>result.textContent=s);let report;
document.querySelector('#begin').onclick=async()=>{
 try{document.querySelector('#begin').disabled=true;const p=back(quick(51371),2),choices=generate(p),projects=choices.map(c=>preview(p,c));await audio.unlock();await Promise.all(projects.map((project,i)=>audio.play({...playable(project),id:'route-'+i},{loop:true})));const start=audio.started,cycle=audio.cycleSeconds;
 const timer=setInterval(()=>{const elapsed=audio.ctx.currentTime-start;result.textContent=JSON.stringify({status:'playing',elapsed,expectedSeconds:cycle*2,activeSources:audio.sources.size},null,2);if(elapsed>=cycle*2+.05){clearInterval(timer);const last=audio.asset.id;audio.stop();setTimeout(()=>{report={status:'complete',expectedSeconds:cycle*2,elapsed,audioState:audio.ctx.state,cycleSeconds:cycle,cycleError:Math.abs(cycle-C.length(projects[2])*60/projects[2].tempoBpm/960),scheduled:audio.scheduled,maxSources:audio.maxSources,remainingSources:audio.sources.size,lastRoute:last};result.textContent=JSON.stringify(report,null,2);document.querySelector('#download').hidden=false;},100);}},100);
 }catch(e){result.textContent=e.message;document.querySelector('#begin').disabled=false;}
};
document.querySelector('#download').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));a.download='lite-playback-result.json';a.click();};
window.addEventListener('pagehide',()=>audio.stop());
