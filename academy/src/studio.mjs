import {performances as music,beat,bar,versions} from './examples.mjs';
import {toolbox} from './course.mjs';
import {icon} from './visuals.mjs';
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function play(id,title){return `<button class="btn" data-play="${id}" aria-pressed="false"><span>${icon('play')}</span>${title}</button>`;}
const colors=['#2f45c9','#e5482f','#11806a','#423c36'];
const cap=t=>`<figcaption>${t}</figcaption>`;
const rows=arr=>`<div class="read-rows">${arr.map(([a,b,c=''],i)=>`<div><strong style="--pigment:${colors[i%3]}">${a}</strong><div>${b}${c?`<small>${c}</small>`:''}</div></div>`).join('')}</div>`;
const blocks=(items,label='')=>`<div class="blocks">${items.map(([a,b,w=1,color=0])=>`<div style="flex:${w};--pigment:${colors[color]}"><b>${a}</b><span>${b}</span></div>`).join('')}</div>${label?cap(label):''}`;
function lane(label,svg,h=60){return `<div class="lane"><b>${label}</b><div><svg viewBox="0 0 640 ${h}" preserveAspectRatio="none" aria-hidden="true">${svg}</svg></div></div>`;}
const rect=(x,y,w,h,color=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(6,h/2)}" fill="${colors[color]}"/>`;
const lines=(n,h)=>Array.from({length:n+1},(_,i)=>`<path d="M${640*i/n} 0v${h}" stroke="#d8d1c5" stroke-width="1.5"/>`).join('');
function strip(label,events,count,track='lead',h=60){
 const settings={lead:[69,82,0],keys:[57,69,1],bass:[32,57,2],drums:[0,4,3]};
 const [min,max,color]=settings[track],height=track==='keys'?6:track==='drums'?5:9;
 return lane(label,lines(count,h)+events.filter(n=>n.track===track).map(n=>{
  const pitch=track==='drums'?{kick:1,hat:3,rim:2}[n.tone]:n.pitch;
  const y=4+(max-pitch)/(max-min)*(h-height-8);
  return rect(n.at/beat/count*640,y,n.hold/beat/count*640,height,color);
 }).join(''),h);
}
const band=e=>['lead','keys','bass','drums'].map((track,i)=>strip(['旋律','琴','低音','鼓'][i],e,8,track,[60,58,45,42][i])).join('');
const clock=(label,n,things,color=0)=>lane(label,lines(n,40)+things.map(([a,d])=>rect(a/n*640,13,d/n*640,14,color)).join(''),40);
const seq=(n,len=.15)=>Array.from({length:n},(_,i)=>[i,len]);
const words=(label,ratios)=>`<div class="lane"><b>${label}</b><div class="syllables">${ratios.map((r,i)=>`<span style="flex:${r}">${'等一下'[i]}</span>`).join('')}</div></div>`;
function stages(events,n){
 return `<div class="stages" style="--n:${n}"><div class="rowlabels"><span>小節</span><span>旋律</span><span>琴</span><span>低音</span><span>鼓</span></div>${Array.from({length:n},(_,m)=>`<div data-measure="${m}"><span>${m+1}</span>${['lead','keys','bass','drums'].map((track,i)=>`<span>${events.some(e=>e.measure===m&&e.track===track)?`<i style="background:${colors[i]}"></i>`:'·'}</span>`).join('')}</div>`).join('')}</div>`;
}
function cover(){
 const events=music.mix;
 const tracks=['lead','keys','bass','drums'];
 return `<div class="cover-art" role="img" aria-label="同一條藍色旋律，左側單獨出現，右側加入鋼琴、低音和鼓。"><div class="cover-labels"><span>一個人唱</span><span>樂隊加入</span></div><svg viewBox="0 0 800 192" aria-hidden="true">
 ${[0,1].map(k=>`<g transform="translate(${k*416} 0)"><path d="M0 10H384M0 62H384M0 115H384M0 153H384" stroke="#e1dace" stroke-dasharray="3 4"/>
 ${events.filter(e=>k||e.track==='lead').map(e=>{
 const idx=tracks.indexOf(e.track);
 const y=[8+(79-e.pitch)*4.3,76+(67-e.pitch)*3.4,117+(48-e.pitch)*1.7,({kick:180,hat:158,rim:169})[e.tone]][idx];
 return rect(e.at/(bar*2)*384,y,e.hold/(bar*2)*384,[11,7,8,6][idx],idx);
 }).join('')}</g>`).join('')}<path d="M400 0V192" stroke="#d6cebf"/></svg></div>`;
}
const diagram=(id,choice)=>{
 switch(id){
 case 'cover':return cover();
 case 'scales':return rows([['一個音','它本身聽起來如何？','高低、長短、音色、強弱'],['一句之中','音怎麼接，又怎麼同時出現？','拍、速度、節奏、旋律、低音、和聲、織度'],['一首歌','哪裡重複？誰在什麼時候加入？','樂句、段落、曲式與編曲']]);
 case 'attributes':return `<div class="attributes">${[['音高','Pitch','唱高一點'],['時長','Duration','多留一秒'],['音色','Timbre','從啊變成嗚'],['力度','Dynamics','由輕唱到強']].map(([a,b,c],i)=>`<div><b>${a}</b><small>${b}</small><svg viewBox="0 0 120 58" aria-hidden="true">${[rect(6,37,48,9)+rect(66,10,48,9),rect(4,24,28,9,1)+rect(40,24,76,9,1),'<path fill="#11806a" d="M5 29 Q26 1 53 29 Q26 57 5 29 M66 6 L115 29 66 52Z"/>','<path fill="#2f45c9" d="M6 27L114 7V51L6 31Z"/>'][i]}</svg><span>${c}</span></div>`).join('')}</div>`+cap('四個圖形各表示一種改法。音色和力度用示意形狀表達。');
 case 'axis':return lane('高 ↑',lines(5,105)+rect(0,73,256,16)+rect(256,22,128,16,1)+rect(384,22,256,16,2),105)+cap('時間往右走　·　每格一秒　·　第一音 2 秒，第二音 1 秒，第三音 2 秒');
 case 'envelope':return `<svg class="envelope" viewBox="0 0 680 90" role="img" aria-label="左邊逐漸變強，右邊一開始最強然後迅速消退"><path d="M0 79H680" stroke="#d6cebf"/><path d="M0 79Q90 10 175 14T310 79Z" fill="#2f45c9"/><path d="M370 79L379 5Q405 67 680 79Z" fill="#e5482f"/></svg><div class="cover-labels"><span>慢慢浮現</span><span>敲下後消退</span></div>`+cap('縱向表示相對強弱，橫向表示時間。這是兩種發聲過程的示意圖。');
 case 'tone':return strip('電鋼琴',music.voice,4)+strip('木質敲擊',music.wood,4)+cap('圖上的長度是按住的時間。實際消退的速度要用耳朵聽。');
 case 'four':return rows([['同一個高度','從輕到強，力度仍然會變。'],['同一個長度','換一種發聲方式，音色仍然會變。']]);
 case 'tempo':return clock('60 BPM',4,seq(4))+clock('120 BPM',4,seq(8).map(([a])=>[a/2,.1]),1)+cap('兩行都是 4 秒。每條直線相隔 1 秒，彩色刻度代表一拍的開始。');
 case 'words':return words('第一遍',[2,1,1])+words('第二遍',[1,1,2])+cap('從左往右共四拍。長條越寬，那個字唱得越久。');
 case 'meter':return [3,2].map(n=>`<div class="lane"><b>${n} 拍一組</b><div class="counts">${Array.from({length:6/n},()=>`<div>${Array.from({length:n},(_,i)=>`<i>${i+1}</i>`).join('')}</div>`).join('')}</div></div>`).join('')+cap('朱紅色的 1 代表每組起點。拍和拍的距離沒有改變。');
 case 'density':return clock('四次',4,seq(4,.35))+clock('八次',4,seq(8).map(([a])=>[a/2,.23]),1)+cap('總長同為 2 秒　·　每格 1 拍　·　每拍 0.5 秒');
 case 'equal':return blocks([['4 拍','同樣走 2 秒',1,2],['4 或 8 次','琴音可以更密',1,1],['120 BPM','兩版速度相同',1,0]]);
 case 'timing':return clock('低鼓',4,seq(4),3)+['even','early'].map((id,i)=>clock(['原來的琴','提早的琴'][i],4,music[id].filter(n=>n.track==='keys').map(n=>[n.at/beat,n.hold/beat]),i)).join('')+cap('直線是拍的起點。第二行和第三行各有四個琴音。');
 case 'contour':return strip('原句',music.voice,4,'lead',95)+cap('高 → 低 → 高 → 低　·　同樣的高度再次出現，長度卻不同。');
 case 'move':return ['voice','up','square'].map((id,i)=>strip(['原句','移高','改節奏'][i],music[id],4)).join('')+cap('三行使用同一高度刻度，每格一拍。');
 case 'parts':return rows([['一件樂器','右手走自己的線，左手走另一條。','鋼琴一人演奏，聽得見兩條線。'],['兩種聲音','人聲和小提琴一起唱同樣的音。','兩個聲音來源，可以只形成一條旋律。']]);
 case 'slice':return lane('旋律',lines(4,42)+rect(0,14,635,12),42)+lane('琴',lines(4,97)+[0,1].map(i=>[0,1,2].map(j=>rect(i*320,8+j*31+(i===1&&j===1?12:0),312,11,j===1?1:2)).join('')).join(''),97)+cap('旋律保持不動。琴換到第二組時，只有朱紅色那個音往下走。');
 case 'bass':return strip('低音',music.low,8,'bass',85)+clock('低鼓',8,music.mix.filter(n=>n.tone==='kick').map(n=>[n.at/beat,n.hold/beat]),3)+cap('每格一拍。第 1、5 格是兩個小節的開頭，第二次起音都在一拍的半途。');
 case 'texture':return rows([['單音織度','一條旋律　Monophony'],['主調織度','一條主線，其他聲音支撐它　Homophony'],['複音織度','幾條有獨立走向的線同時出現　Polyphony']]);
 case 'relation':return lane('原來',rect(20,2,600,8)+rect(20,25,600,8,1)+rect(20,51,600,8,2))+lane('改寫後',rect(20,2,600,8)+rect(20,38,600,8,1)+rect(20,51,600,8,2))+cap('兩行各畫出同一刻的三個音。藍與綠位置相同，只有朱紅色下移。');
 case 'score':return band(music.mix)+cap('每格一拍，共兩小節。各行使用自己的高度範圍。鼓的上下位置區分鼓聲種類。');
 case 'aba':return blocks([['A','熟悉的唱句'],['B','對比材料',1,1],['A','原來的唱句']],'由左至右是出現次序。方塊只標示段落關係。');
 case 'entrance':return stages(music.build,9)+cap('有色橫條表示該小節有演奏。第 5 小節多了兩層，第 9 小節鼓停止。');
 case 'song':return blocks([['第一遍','1–4',4],['第二遍','5–8',4,1],['尾','9',1,2]])+stages(music.build,9)+cap('由左到右讀小節。每一行只標出該聲部是否出現。');
 case 'balance':return rows([['保留','第二遍的旋律和琴，沿用第一遍的音高、時機和長短。'],['改變','低音與鼓在第二遍加入，讓相同旋律有新的支撐。']]);
 case 'ravel':return blocks([['長笛','先出場'],['單簧管','接過旋律',1,1],['低音管','接著加入',1,2]])+`<div class="ostinato">小鼓持續反覆</div>`+cap('節錄開頭的出場順序。三格不代表精確時長，也沒有畫出全曲編制。');
 case 'summary':return rows([['一個音','低處短促的聲音有高度、長度、音色與強弱。'],['時間','它落在第一拍，也在第三拍後半補了一下。'],['多條線','它跟低鼓同時起音，和琴一起形成和聲。'],['段落','第一遍沒有，第二遍才加入，讓重複多了對比。']]);
 case 'recipes':return toolbox.map(([a,b,c,id])=>`<button class="resource-result" data-go="${id}"><b>${a}　↗</b><span>${b}</span><small>${c}</small></button>`).join('');
 case 'apply':return stages(music[choice],4)+cap('第 1、2 格固定。後兩格有色橫條顯示你留下的演奏部分。')+`<div class="decisions">${Object.entries(versions).map(([id,name])=>`<button class="btn" data-choice="${id}" aria-pressed="${choice===id}">${name}</button>`).join('')}</div>`;
 case 'review':return rows([['先認聲音','哪個字唱高了、唱久了、換了音色或加重了？'],['再找關係','哪些音一起響？誰在走，誰在停？拍速和起音位置各自變了嗎？'],['最後看整首','哪些句子回來了？哪些聲音選在這一次加入或退出？']]);
 default:return '';
 }
};
export function figure(id,choice){return id?`<figure class="diagram d-${id}">${diagram(id,choice)}</figure>`:'';}
