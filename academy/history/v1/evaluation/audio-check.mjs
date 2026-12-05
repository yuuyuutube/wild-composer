import {LessonAudio} from '../src/audio.mjs';
import {chordEvents,layerEvents,contextEvents,seedEvents,ev,wavBytes,hz} from '../src/music.mjs';
const a=new LessonAudio(),runs=[['C',chordEvents()],['Cm',chordEvents('minor')],...['single','sequence','together'].map(x=>['layers-'+x,layerEvents(x)]),...[60,63,64,72].map(p=>['key-'+p,[ev(p)]]),...['major','minor','solo'].map(x=>['context-'+x,contextEvents(x)]),['seed-major',seedEvents()],['seed-minor',seedEvents('minor')]];
let report;
function dl(data,name,type){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data],{type}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);}
document.querySelector('#run').onclick=async()=>{
 document.querySelector('#run').disabled=true;const out=[],buffers=new Map();
 try{
 for(const [name,events] of runs){document.querySelector('#status').textContent='正在渲染 '+name;const b=await a.render(events),d=b.getChannelData(0);let peak=0,sum=0,nonfinite=0,clips=0;for(const v of d){if(!Number.isFinite(v))nonfinite++;peak=Math.max(peak,Math.abs(v));sum+=v*v;if(Math.abs(v)>=.999)clips++;}const rms=Math.sqrt(sum/d.length);out.push({name,peak,rms,clips,nonfinite,seconds:b.duration,pass:peak>.001&&peak<.95&&rms>.0001&&nonfinite===0&&clips===0});buffers.set(name,b);}
 const rmsDelta=20*Math.log10(out.find(r=>r.name==='C').rms/out.find(r=>r.name==='Cm').rms);
 // Frequency estimate of an isolated key, using autocorrelation around the expected fundamental.
 const d=buffers.get('key-64').getChannelData(0),sr=44100,start=Math.floor(.1*sr);let best=-Infinity,lag=0;
 for(let k=Math.floor(sr/hz(64)*.97);k<=Math.ceil(sr/hz(64)*1.03);k++){let c=0;for(let j=0;j<4096;j++)c+=d[start+j]*d[start+j+k];if(c>best){best=c;lag=k;}}
 const frequency=sr/lag,cents=1200*Math.log2(frequency/hz(64));
 report={createdAt:new Date().toISOString(),sampleRate:44100,results:out,abRmsDifferenceDb:rmsDelta,e4EstimatedHz:frequency,e4ErrorCents:cents,pass:out.every(r=>r.pass)&&Math.abs(rmsDelta)<2&&Math.abs(cents)<15,limitations:'數值驗證不代表真人審美判定；未驗證實體 iPad/iPhone 或其他瀏覽器。'};
 document.querySelector('#status').textContent=report.pass?'PASS · 14 組示範皆有有效音訊、無削波；A/B 響度與單音音高通過檢查。':'FAIL · 請檢查報告';
 document.querySelector('#results').innerHTML=`<table><thead><tr><th>示範</th><th>Peak</th><th>RMS</th><th>秒數</th><th>結果</th></tr></thead><tbody>${out.map(r=>`<tr><td>${r.name}</td><td>${r.peak.toFixed(5)}</td><td>${r.rms.toFixed(5)}</td><td>${r.seconds.toFixed(2)}</td><td>${r.pass?'PASS':'FAIL'}</td></tr>`).join('')}</tbody></table><p>A/B RMS 差：${rmsDelta.toFixed(3)} dB；E4 音高估計：${frequency.toFixed(2)} Hz（誤差 ${cents.toFixed(2)} cents）。</p>`;
 document.querySelector('#samples').replaceChildren();
 for(const name of ['C','Cm','seed-major','seed-minor']){const block=document.createElement('div'),title=document.createElement('h2'),audio=document.createElement('audio'),btn=document.createElement('button');title.textContent=name;const data=wavBytes(buffers.get(name));audio.controls=true;audio.src=URL.createObjectURL(new Blob([data],{type:'audio/wav'}));btn.className='btn';btn.textContent='下載 '+name+' WAV';btn.onclick=()=>dl(data,name+'.wav','audio/wav');block.append(title,audio,btn);document.querySelector('#samples').append(block);}
 document.querySelector('#download').disabled=false;
 }catch(e){document.querySelector('#status').textContent='FAIL · '+e.message;}finally{document.querySelector('#run').disabled=false;}
};
document.querySelector('#download').onclick=()=>dl(JSON.stringify(report,null,2),'audio-report.json','application/json');
