import {newStrategies,newSketches,strategyPattern} from './library/melodies.mjs?v=1.3.2-6114aaafbe80';
import {allStamps as stamps,allCharacters as characters,characterShapes,characterRhythms,allSketches as sketches} from './creative.mjs?v=1.3.2-6114aaafbe80';
import {allGrooves as grooves} from './groove.mjs?v=1.3.2-6114aaafbe80';
import {allPresets as presets} from './domain.mjs?v=1.3.2-6114aaafbe80';
const svg=body=>`<svg viewBox="0 0 144 64" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const line=(x,y,w,opacity=1)=>`<path d="M${x.toFixed(2)} ${y.toFixed(2)}h${Math.max(1,w).toFixed(2)}" opacity="${opacity}"/>`;
const grid=()=>[16,32,48].map(y=>`<path class="art-guide" d="M8 ${y}h128"/>`).join('');
function phrase(pitches,times,length=3840,durations=[]){const min=Math.min(...pitches),max=Math.max(...pitches),spread=Math.max(4,max-min);return svg(grid()+pitches.map((p,i)=>{const x=8+times[i]/length*128,y=49-(p-min+1)/(spread+2)*37,w=(durations[i]??Math.min(720,(times[i+1]??length)-times[i])*.72)/length*128;return line(x,y,w)+`<circle cx="${x}" cy="${y}" r="2.3"/>`;}).join(''));}
export const illustratedIds=new Set(['h-card-performance','h-strength','h-performance','stamp-choice','dice-character','sketch-choice','groove-choice','creative-intent','creative-mode','creative-patch','metro-voice','scale','pitch-snap','time-snap','range','density','variation-method']);
export const segmentedIds=new Set(['bars','creative-length','zoom']);
export function optionArt(id,value,index=0){
 if(id==='h-strength'){const core='<path class="art-guide" d="M8 17h128M8 32h128M8 47h128"/>';const paths={strong:'M12 47h26V32h34V17h31V32h30',flow:'M12 47q15-24 30-15t28-15 28 15 35-8',wild:'M12 50q14-40 29-22t28-12 30 29 34-30',free:'M12 50C26 4 39 59 58 26S87 58 105 17L133 37'};return svg(core+'<path d="'+paths[value]+'"/>');}
 if(id==='h-performance'||id==='h-card-performance')return value==='flow'?phrase([0,4,7,11,7,4],[0,480,960,1440,2400,2880]):phrase([0,4,7,11],[0,0,0,0],3840,[3400,3400,3400,3400]);

 if(id==='stamp-choice'){const s=stamps.find(s=>s.id===value);if(s?.durations)return phrase(s.pitches,s.times,s.lengthTicks,s.durations);return s?phrase(s.pitches,s.times,s.lengthTicks,s.pitches.map((_,i)=>s.name==='地平線'?2880:s.name==='句點'&&i===1?1440:s.role==='裝飾'?Math.min(240,Math.min(720,(s.times[i+1]??3840)-s.times[i])*.72):Math.min(720,(s.times[i+1]??3840)-s.times[i])*.72)):svg('<path d="M18 44 42 30 66 40 92 18 125 27"/><circle cx="125" cy="27" r="3"/>');}
 if(id==='dice-character'){const i=Number(value),p=i>=10?strategyPattern(i-10):null;return p?phrase(p.pitches,p.times,p.lengthTicks,p.durations):characterShapes[i]?phrase(characterShapes[i],characterRhythms[i]):'';}
 if(id==='groove-choice'){const p=grooves.find(p=>p.id===value);if(!p)return '';return svg([0,1,2].map(i=>`<path class="art-guide" d="M8 ${16+i*17}h128"/>`).join('')+p.hits.map(h=>{const row=h.voiceId==='kick'?2:['snare','brush','wood'].includes(h.voiceId)?1:0;const x=9+h.offsetTick/p.lengthTicks*126,y=16+row*17;return `<circle cx="${x}" cy="${y}" r="${1.7+h.velocity*2.3}" opacity="${.35+h.velocity*.6}"/>`;}).join(''));}
 if(id==='sketch-choice'){if(value==='')return svg('<path class="art-guide" d="M10 15h124v36H10Z"/><path d="m60 40 24-16"/>');const patterns=Number(value)>=8?newSketches[Number(value)-8].density.map(n=>n*4):[[1,0,2,0],[1,2,3,1],[1,2,3,4],[1,2,1,2],[.4,1,2,4],[.5,2,4,.5],[1,0,1,0],[1,0,.4,0]][+value]||[1,2,3,4];return svg(patterns.map((n,i)=>`<rect class="art-region" x="${9+i*32}" y="10" width="28" height="44" rx="3"/>`+Array.from({length:Math.ceil(n)},(_,j)=>line(13+i*32,22+j*8,19-j*2,n?1:.2)).join('')).join(''));}
 if(id==='creative-patch'){const p=presets.find(p=>p.id===value);if(!p)return svg('<path d="M14 36q12-28 24 0t24 0t24 0t24 0t20 0"/>');const partials=p.portable.partials;const points=Array.from({length:120},(_,i)=>{const v=partials.reduce((a,p)=>a+Math.sin(i/119*Math.PI*6*p.ratio)*p.amplitude,0);return `${8+i*128/119},${32-v*23}`;});return svg(`<path class="art-guide" d="M8 32h128"/><polyline points="${points.join(' ')}"/>`);}
 if(id==='creative-intent'){const bodies={'靈感':'M14 43 34 27 56 37 79 16 111 25','接續':'M9 39 29 24 49 32 M65 32 85 17 105 27 131 20','回應':'M9 19h20m8 7h17 M71 43h20m8-7h27','裝飾':'M10 40h35m10-7h35m10 5h31 M38 15h7m34 2h7m31-4h7','變奏':'M10 18 35 10 60 20 85 12 130 19 M10 50 35 42 60 52 85 37 130 45'};return svg(`<path d="${bodies[value]||bodies['靈感']}"/>`);}
 if(id==='creative-mode')return svg(value==='取代'?'<path class="art-guide" d="M12 36h120"/><path d="M12 36h31m18-15h35m18 15h18"/>':'<path class="art-guide" d="M12 40h120"/><path d="M12 40h43m15-19h39m-11 25h34"/>');
 if(id==='variation-method'){const y=value==='up'?18:value==='down'?48:32;return svg('<path class="art-guide" d="M15 32h27m13-10h27m13 8h30"/>'+ (value==='mirror'?'<path d="M15 32h27m13 10h27m13-8h30"/>':`<g opacity="${value==='soft'?.4:1}">${line(15,y,27)+line(55,y-10,27)+line(95,y-2,30)}</g>`));}
 if(id==='density'||id==='time-snap'){const step=Number(value)||0;if(!step)return svg('<path class="art-guide" d="M8 16h128M8 48h128"/><path d="M10 43Q35 7 60 32T131 20"/>');const count=Math.max(1,id==='density'?Math.round(1440/step):Math.round(960/step));return svg(Array.from({length:Math.min(count,12)},(_,i)=>{const x=12+i*120/Math.max(1,count-1);return `<path class="art-guide" d="M${x} 10v44"/><circle cx="${x}" cy="${26+(i%3)*8}" r="3"/>`;}).join(''));}
 if(id==='range'){const y=[44,32,20,8][index]??32;return svg('<rect class="art-region" x="48" y="5" width="48" height="54" rx="4"/>'+line(53,y+6,38)+line(53,y+12,26));}
 if(id==='pitch-snap'||id==='scale'){const offsets=id==='scale'?[[0,2,4,7,9],[0,2,4,5,7,9,11],[0,2,3,5,7,8,10],[0,2,4,6,8,10],[0,2,3,5,7,9,10],[0,1,2,3,4,5,6,7,8,9,10,11]][+value]:value==='scale'?[0,2,4,7,9]:value==='chromatic'?[0,1,2,3,4,5,6,7,8,9,10,11]:null;if(!offsets)return svg('<path d="M9 44Q33 5 64 34T135 18"/>');return svg(offsets.map((v,i)=>`<path class="art-guide" d="M8 ${52-v*3.5}h128"/><circle cx="${16+i*112/Math.max(1,offsets.length-1)}" cy="${52-v*3.5}" r="3"/>`).join(''));}
 if(id==='metro-voice'){if(value==='visual')return svg('<circle cx="72" cy="32" r="15"/><circle cx="72" cy="32" r="4"/>');return svg(value==='heart'?'<path d="M8 36h24l9-16 9 29 10-13h25l8-16 9 29 10-13h24"/>':value==='wood'?'<path d="M20 45V18h8v27m23 0V24h8v21m23 0V18h8v27m23 0V24h8v21"/>':'<path d="M15 43V18h13v25h17V18h13v25h17V18h13v25h17V18h13v25h16"/>');}
 return '';
}
export function optionDescription(id,value){
 if(id==='h-strength')return {strong:'新音優先靠近此刻和聲，舊旋律不變',flow:'拍點靠近色帶，途中留給經過音',wild:'只輕輕拉近，保留更多小數與張力',free:'只看導引，依原本音高設定自由畫'}[value]||'';
 if(id==='h-performance'||id==='h-card-performance')return value==='flow'?'把和聲拆成有留白的流動落點':'同時鋪開長音，讓旋律有空間';

 if(id==='stamp-choice'){const s=stamps.find(s=>s.id===value);if(s?.description)return s.description;return s?['往上走，再回到起點','逐步升高的四個落點','高處留一個開放結尾','從高處收回熟悉的聲音','一條持續低音，留出空間','成對重複，起音之間有呼吸','三個分散的落點','稀疏、跨音域的短音','兩個短而輕的高音','重複，逐次放輕','繞著一個音上下擺動','把聲音放在樂句後段','先留一點空間再開始','從疏到密，逐步往上走','在上升中突然往下','回落長音後留下空白'][stamps.indexOf(s)]:'抽一段新的樂句';}
 if(id==='dice-character')return ['步進與輕巧跳躍','下降長音，留一口氣','往上走，再停留','圍繞少數聲音往返','反覆起伏的短句','不等長停頓','密集、向前的重音','落下後留白','長音與空間交替','留下開放的結尾'][+value]||newStrategies[Number(value)-10]?.description||'';
 if(id==='groove-choice')return ['切分低鼓、輕重錯落','三連感的 ride 與柔拍','細密帽聲、跳動低鼓','稍晚進來的鬆弛拍點','規律電子落點','少量敲擊、大量空間'][grooves.findIndex(g=>g.id===value)]||grooves.find(g=>g.id===value)?.description||'';
 if(id==='sketch-choice')return value===''?'關閉構圖提示':sketches[+value]?.slice(1).join(' · ')||'';
 if(id==='creative-intent')return {'靈感':'建立一段可接受或拒絕的短句','接續':'參考選取樂句的尾音，發展下一句','回應':'由選取素材形成另一句','裝飾':'抽取選區中的部分音符作點綴','變奏':'由選區的節奏與輪廓改變尾音'}[value]||'';
 if(id==='creative-patch')return presets.find(p=>p.id===value)?.extensions?.['codex.paint']?.description||'沿用目前圖層的音色';
 if(id==='creative-mode')return value==='取代'?'裁切這段時間內的舊音，可復原':'保留舊音，讓新聲音一起加入';
 return '';
}
