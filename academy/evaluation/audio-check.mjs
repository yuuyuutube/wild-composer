import {performances as music,bar} from '../src/examples.mjs';
import {LessonAudio} from '../src/audio.mjs';
const audio=new LessonAudio(),run=document.querySelector('#run'),status=document.querySelector('#status'),dl=document.querySelector('#download');
let report;
run.onclick=async()=>{
 run.disabled=true;dl.disabled=true;
 try{
 const values={},out=[];
 for(const [name,events] of Object.entries(music)){
 status.textContent='渲染中　'+name;
 const b=await audio.render(events),data=b.getChannelData(0);values[name]=data;
 let peak=0,sum=0;
 for(const sample of data){peak=Math.max(peak,Math.abs(sample));sum+=sample*sample;}
 const rms=Math.sqrt(sum/data.length);
 out.push({name,peak,rms,duration:b.duration,pass:Number.isFinite(rms)&&rms>.0001&&peak<.999});
 }
 function delta(a,b,start=0,end=Infinity){
 const x=values[a],y=values[b];let max=0;
 for(let i=Math.ceil(start*44100);i<Math.min(end*44100,x.length,y.length);i++)max=Math.max(max,Math.abs(x[i]-y[i]));
 return max;
 }
 const before=['space','quiet'].map(k=>delta('all',k,0,2*bar-.01)),after=['space','quiet'].map(k=>delta('all',k,2*bar));
 const changes=[delta('voice','wood'),delta('even','early'),delta('voice','up'),delta('voice','square')];
 const pass=out.every(o=>o.pass)&&before.every(d=>d<.00001)&&[...after,...changes].every(d=>d>.001);
 report={out,before,after,changes,pass};
 status.textContent=(pass?'PASS':'FAIL')+' · '+out.length+' 組　'+JSON.stringify({before,after,changes,peak:Math.max(...out.map(x=>x.peak)),minRms:Math.min(...out.map(x=>x.rms))});
 document.querySelector('#results').innerHTML='<table><thead><tr><th>例子</th><th>峰值</th><th>RMS</th><th>秒</th></tr></thead><tbody>'+out.map(x=>`<tr><td>${x.name}</td><td>${x.peak.toFixed(5)}</td><td>${x.rms.toFixed(5)}</td><td>${x.duration.toFixed(3)}</td></tr>`).join('')+'</tbody></table>';
 dl.disabled=false;
 }catch(e){status.textContent='FAIL '+e.message;}finally{run.disabled=false;}
};
dl.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));a.download='academy-v3-audio.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);};
