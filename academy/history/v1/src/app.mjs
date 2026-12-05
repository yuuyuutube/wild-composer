import {lesson,chapters,sources,glossary,experiments} from './course.mjs';
import {CHORDS,pitchLabel,hz,ev,chordEvents,layerEvents,contextEvents,seedEvents,seedSnapshot,wavBytes} from './music.mjs';
import {LessonAudio} from './audio.mjs';
import {icon,notesDiagram,timeline,melodyDiagram} from './visuals.mjs';
const app=document.querySelector('#app'),dialog=document.querySelector('#resource-dialog'),audio=new LessonAudio();
const KEY='wild-composer-academy-v1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}
let index=0, visited=new Set(Array.isArray(saved.visited)?saved.visited.filter(x=>Number.isInteger(x)&&x>=0&&x<lesson.slides.length):[]),completed=saved.completed===true;
const state={reveal:false,layer:'sequence',interval:64,count:3,quality:'major',context:'major',seed:saved.seed==='minor'?'minor':'major',note:typeof saved.note==='string'?saved.note.slice(0,2000):'',answer:false};
let tab='course',saveOK=true,toastTimer,busy=false;
const slideFromHash=()=>lesson.slides.findIndex(s=>'#'+s.id===location.hash);
index=slideFromHash()>=0?slideFromHash():Number.isInteger(saved.index)?Math.max(0,Math.min(lesson.slides.length-1,saved.index)):0;
function save(){try{localStorage.setItem(KEY,JSON.stringify({index,visited:[...visited],completed,seed:state.seed,note:state.note}));saveOK=true;}catch{saveOK=false;}const n=document.querySelector('#save-status');if(n)n.textContent=saveOK?'進度已儲存在此瀏覽器':'無法保存，請下載草稿';}
function toast(text){const n=document.querySelector('#toast');n.textContent=text;n.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,4500);}
function playButton(id,label,extra=''){return `<button class="btn ${extra}" data-action="play" data-demo="${id}" data-key="play-${id}"><span data-play-icon>${icon('play')}</span><span data-play-label>${label}</span></button>`;}
function sourceLinks(s){return s.refs.length?`<div class="slide-sources"><span>本頁依據</span>${s.refs.map(id=>{const r=sources.find(x=>x.id===id);return `<a href="${r.url}" target="_blank" rel="noreferrer">${r.title.replace('Ableton · ','Ableton：').replace('University of Puget Sound · ','Puget Sound：').replace('Open Music Theory · ','OMT：')}</a>`;}).join('')}</div>`:'';}
function deep(s){return s.deep.length?`<div class="deep-reading">${s.deep.map((d,i)=>`<details><summary><span class="depth">${d.level==='B'?'深入理解':'創作者視角'}</span>${d.title}<span class="plus">＋</span></summary><p>${d.text}</p></details>`).join('')}</div>`:'';}
function keyboard(){
 const black=[61,63,66,68,70],whites=[60,62,64,65,67,69,71,72];
 return `<div class="keyboard" role="group" aria-label="互動琴鍵，C4 到 C5">${whites.map((p,i)=>`<button class="piano-key white ${p===60?'root-key':''} ${p===state.interval?'chosen':''}" style="--key:${i}" data-action="key" data-pitch="${p}" data-key="piano-${p}" aria-label="${pitchLabel(p)}，${hz(p).toFixed(1)} Hz">${pitchLabel(p)}</button>`).join('')}${black.map(p=>{const left={61:1,63:2,66:4,68:5,70:6}[p];return `<button class="piano-key black ${p===state.interval?'chosen':''}" style="--key:${left}" data-action="key" data-pitch="${p}" data-key="piano-${p}" aria-label="${pitchLabel(p)}，${hz(p).toFixed(1)} Hz">${pitchLabel(p)}</button>`;}).join('')}</div>`;
}
function visual(s){
 switch(s.kind){
 case 'listen': return `<div class="listen-visual"><div class="visual-top"><span>三個聲音，一個細節</span><span class="pigment-dots"><i></i><i></i><i></i></span></div>${notesDiagram(state.reveal?'minor':'major',{blind:!state.reveal})}<div class="compare-row"><div class="compare-chip"><span class="compare-tag">A</span><div><b>${state.reveal?'C 大三和弦':'聲音 A'}</b><span>${state.reveal?'C · E · G':'先記住這個感覺'}</span></div>${playButton('intro-a','聽 A','btn-ink')}</div><div class="compare-chip"><span class="compare-tag red">B</span><div><b>${state.reveal?'C 小三和弦':'聲音 B'}</b><span>${state.reveal?'C · E♭ · G':'只有一個音改變'}</span></div>${playButton('intro-b','聽 B','btn-ink')}</div></div><button class="text-btn reveal" data-action="reveal" data-key="reveal">${state.reveal?'收起音名':'聽完了，看看哪裡不同'}</button></div>`;
 case 'layers': return `<div class="lab"><div class="lab-top"><h2>相同音高，不同的時間關係</h2><span>音高 × 時間</span></div><div class="seg" role="group" aria-label="聲音組織方式">${[['single','單音'],['sequence','依序響起'],['together','同時響起']].map(([v,n])=>`<button class="seg-btn ${state.layer===v?'active':''}" data-action="layer" data-value="${v}" data-key="layer-${v}" aria-pressed="${state.layer===v}">${n}</button>`).join('')}</div>${timeline(state.layer)}<div class="lab-bottom">${playButton('layers','聽聽這個組合','btn-ink')}<p>${{single:'只聽 C4，先建立一個基準。',sequence:'依序彈出 C、E、G：分解和弦。',together:'C、E、G 一起響：聽見垂直的關係。'}[state.layer]}</p></div></div>`;
 case 'distance': return `<div class="lab"><div class="lab-top"><h2>從 C 出發，量一段音高的距離</h2><span>點琴鍵可以試聽</span></div>${keyboard()}<div class="distance-result"><span class="pitch-pair">C4 <span>與</span> ${pitchLabel(state.interval)}</span><div class="step-count">${Array.from({length:state.interval-60},(_,i)=>`<i>${i+1}</i>`).join('')||'<span>同一個音</span>'}</div><strong>${state.interval-60} 個半音${state.interval===63?' · 小三度':state.interval===64?' · 大三度':state.interval===72?' · 八度':''}</strong></div><div class="lab-bottom"><div class="btn-row"><button class="btn ${state.interval===63?'selected':''}" data-action="interval" data-value="63" data-key="interval-63">選 C–E♭</button><button class="btn ${state.interval===64?'selected':''}" data-action="interval" data-value="64" data-key="interval-64">選 C–E</button>${playButton('interval','先後聽兩個音','btn-ink')}</div></div></div>`;
 case 'structure': return `<div class="lab split-lab"><div>${notesDiagram('major',{count:state.count})}</div><div class="build-controls"><h2>從一個音，慢慢疊起來</h2>${[1,2,3].map((n,i)=>`<button class="build-step ${state.count===n?'active':''}" data-action="count" data-value="${n}" data-key="count-${n}" aria-pressed="${state.count===n}"><span>${['C','＋ E','＋ G'][i]}</span><div><b>${['根音 Root','加入三音 Third','加入五音 Fifth'][i]}</b><small>${['建構的起點','從 C 向上 4 個半音','從 C 向上 7 個半音'][i]}</small></div></button>`).join('')}${playButton('structure','聽目前的組合','btn-ink')}</div></div>`;
 case 'change': return `<div class="lab split-lab"><div class="changing-notes">${notesDiagram(state.quality)}<p class="diagram-caption">C、G 固定 · 三音 ${state.quality==='major'?'E':'E♭'}</p></div><div class="change-controls"><span class="eyebrow">只移動三音</span><div class="seg large-seg" role="group" aria-label="和弦性質">${[['major','E','大三和弦 C'],['minor','E♭','小三和弦 Cm']].map(([v,n,l])=>`<button data-action="quality" data-value="${v}" data-key="quality-${v}" class="seg-btn ${state.quality===v?'active':''}" aria-pressed="${state.quality===v}"><b>${n}</b><span>${l}</span></button>`).join('')}</div><label class="third-slider">三音到根音的距離<input type="range" min="3" max="4" step="1" value="${state.quality==='major'?4:3}" data-action="third" data-key="third" aria-label="三音到根音的半音數"><span><span>3 個半音 · 小三度</span><span>4 個半音 · 大三度</span></span></label>${playButton('quality','聽完整和弦','btn-ink')}<p class="small">切換後立即試聽，另外兩個音保持不動。</p></div></div>`;
 case 'context': return `<div class="lab"><div class="lab-top"><h2>原創短句 · 固定主旋律</h2><span>72 BPM · 相同演奏</span></div>${melodyDiagram()}<div class="harmony-bed ${state.context==='minor'?'minor':''}"><span>${state.context==='solo'?'沒有伴奏':state.context==='major'?'C 大三和弦':'Cm 小三和弦'}</span><span>${state.context==='solo'?'先辨認上方的短句':state.context==='major'?'C3 · E3 · G3':'C3 · E♭3 · G3'}</span></div><div class="lab-bottom"><div class="seg" role="group" aria-label="伴奏比較">${[['major','旋律 ＋ C'],['minor','旋律 ＋ Cm'],['solo','只有旋律']].map(([v,n])=>`<button data-action="context" data-value="${v}" data-key="context-${v}" class="seg-btn ${state.context===v?'active':''}" aria-pressed="${state.context===v}">${n}</button>`).join('')}</div>${playButton('context','播放這個版本','btn-ink')}</div></div>`;
 case 'create': return `<div class="lab seed-lab"><div class="lab-top"><h2>The Academy Song <span>和聲種子 · v0.1</span></h2><span>4 小節 · 72 BPM · 4/4</span></div><div class="song-bars">${[state.seed==='major'?'C':'Cm','Am','F','G'].map((c,i)=>`<div class="song-bar ${i===0?'editable':''}" data-bar="${i}"><span>第 ${i+1} 小節${i===0?' · 可以改變':''}</span><b>${c}</b><div class="bar-lines"><i></i><i></i><i></i></div></div>`).join('')}</div><div class="lab-bottom"><div class="seg" aria-label="第一小節的和弦" role="group">${[['major','第一小節 C'],['minor','第一小節 Cm']].map(([v,n])=>`<button data-action="seed" data-value="${v}" data-key="seed-${v}" class="seg-btn ${state.seed===v?'active':''}" aria-pressed="${state.seed===v}">${n}</button>`).join('')}</div><div class="btn-row">${playButton('seed-original','聽原版')}${playButton('seed','聽我的版本','btn-ink')}</div></div><label class="note-label" for="creative-note">留一句創作筆記<span>選這個和弦，是因為……</span></label><textarea id="creative-note" maxlength="2000" placeholder="例如：我想讓開頭帶一點陰影，再慢慢打開。" rows="2">${esc(state.note)}</textarea><div class="export-row"><span>選擇與筆記會保存在此瀏覽器</span><div class="btn-row"><button class="btn btn-sm" data-action="json">${icon('download')}下載音樂資料</button><button class="btn btn-sm" data-action="wav">${icon('download')}下載 WAV</button></div></div></div>`;
 case 'reflect': return `<div class="reflection"><div class="reflection-question"><span class="eyebrow">給自己一點想像的時間</span><h2>E 變成 E♭，<br>哪些聲音留在原處？</h2><p>先聽原本，再在心裡想像新版本。</p>${playButton('reflect-a','先聽 C','btn-ink')}<div class="reflect-notes"><span>C</span><span class="red-text">E <small>／ E♭</small></span><span>G</span></div></div><div class="reflection-answer"><h3>準備好，再打開來比較</h3><p>你可以反覆聽，也可以先回去聽兩個音的距離。</p><div class="btn-row">${playButton('reflect-interval-a','C–E')}${playButton('reflect-interval-b','C–E♭')}</div><button class="btn btn-ink" data-action="answer" data-key="answer">${state.answer?'收起說明':'揭示變化並聽 Cm'}</button>${state.answer?'<div class="answer-text"><b>C 與 G 留在原處。</b><p>E 降了半音變成 E♭，根音到三音由大三度變成小三度。因此 C 大三和弦變成 Cm 小三和弦。</p></div>':''}</div></div>`;
 case 'closing': return `<div class="closing-grid"><div class="lesson-recap"><h2>今天的三個發現</h2><p><b>先聽，再命名。</b><span>你早已能感受差異，術語幫你描述它。</span></p><p><b>和弦是音高之間的關係。</b><span>C–E–G 與 C–E♭–G，只有三音不同。</span></p><p><b>一個音，也是創作決定。</b><span>局部改動、比較、留下理由。</span></p></div><div class="closing-note"><span class="eyebrow">留給下一次聆聽</span><h2>聽喜歡的歌時，<br>試著注意伴奏。</h2><p>先不用猜和弦名稱。哪裡讓你覺得色彩改變了？下次我們會多認識幾種讓色彩改變的方式。</p><button class="btn btn-ink" data-action="complete">${icon('check')}${completed?'已記錄完成，可隨時重讀':'記下：我讀完這堂課了'}</button><small>下一堂待確認後製作</small></div></div>`;
 }
}
function draw({focus=false}={}){
 const key=focus?document.activeElement?.dataset.key:null;
 const s=lesson.slides[index];visited.add(index);
 app.innerHTML=`<header class="topbar"><a class="brand" href="#listen" aria-label="WILD COMPOSER ACADEMY 第一頁"><span class="brand-symbol"><i></i><i></i><i></i></span><span>WILD COMPOSER<span class="brand-sub">ACADEMY <span>野生作曲學院</span></span></span></a><span class="top-separator"></span><span class="course-title">從聆聽，走進創作</span><div class="top-actions"><button class="btn btn-sm search-btn" data-action="resource" data-tab="search" aria-label="搜尋教材">${icon('search')}<span>搜尋教材</span><kbd>⌘ K</kbd></button><button class="icon-btn" data-action="fullscreen" aria-label="切換全螢幕" title="全螢幕">${icon('expand')}</button></div></header>
 <div class="workspace"><aside class="sidebar" aria-label="本堂課目錄"><button class="all-courses" data-action="resource" data-tab="course">${icon('list')}<span>完整課程目錄</span></button><div class="sidebar-heading"><span class="chapter-no">和聲的世界</span><h2>只改一個音，<br>色彩就變了</h2><p>第一堂課 · ${lesson.duration}</p></div><nav class="slide-nav" aria-label="自由跳轉教材頁面">${lesson.slides.map((x,i)=>`<button data-action="go" data-index="${i}" ${i===index?'aria-current="page"':''} class="nav-item ${i===index?'active':''}"><span class="nav-mark ${visited.has(i)?'visited':''}">${i===index?'<i></i>':visited.has(i)?icon('check'):''}</span><span>${x.nav}</span></button>`).join('')}</nav><div class="sidebar-resources"><button data-action="resource" data-tab="glossary">${icon('book')}音樂術語</button><button data-action="resource" data-tab="experiments">${icon('flask')}音樂實驗</button><button data-action="resource" data-tab="sources">${icon('list')}參考來源</button></div><div class="sidebar-bottom"><span id="save-status">進度已儲存在此瀏覽器</span><span>目前僅開放第一堂課</span></div></aside>
 <main id="main" tabindex="-1"><div class="page-toolbar"><div><span class="chapter-label">和聲的世界</span><span class="toolbar-divider">／</span><span>${s.phase}</span></div><span class="page-count">${String(index+1).padStart(2,'0')} <span>／ ${String(lesson.slides.length).padStart(2,'0')}</span></span></div><article class="slide ${s.kind==='listen'?'intro-slide':''}" aria-labelledby="slide-title"><div class="slide-heading"><div class="lesson-label">第一堂課<span></span>${s.phase}</div><h1 id="slide-title">${s.title.replace(/\n/g,'<br>')}</h1><p class="lead">${s.lead.replace(/\n/g,'<br>')}</p>${s.kind==='listen'?'<div class="learning-path"><span>先聽</span><i></i><span>理解</span><i></i><span>親手創作</span></div><p class="intro-invitation">不必先會讀譜。<br>從你已經擁有的聆聽經驗開始。</p>':''}</div><div class="slide-experiment">${visual(s)}</div>${s.kind!=='listen'?`<div class="body-copy"><p>${s.body}</p></div>`:''}<aside class="takeaway"><span>${icon('sound')}</span><p>${s.takeaway}</p></aside>${deep(s)}${sourceLinks(s)}</article><div class="page-navigation"><button class="btn" data-action="prev" ${index===0?'disabled':''}>上一頁</button><div class="page-dots" role="group" aria-label="教材頁碼">${lesson.slides.map((_,i)=>`<button class="${i===index?'active':''}" data-action="go" data-index="${i}" aria-label="第 ${i+1} 頁：${lesson.slides[i].nav}" ${i===index?'aria-current="page"':''}></button>`).join('')}</div><button class="btn btn-ink" data-action="${index===lesson.slides.length-1?'resource':'next'}" data-tab="course">${index===lesson.slides.length-1?'查看課程規劃':index===0?'開始探索':'下一頁'}</button></div><p class="keyboard-hint">鍵盤左右鍵切換頁面 · 所有內容皆可自由跳讀</p></main></div>
 <footer class="audio-dock"><button class="icon-btn" data-action="stop" aria-label="停止所有聲音" title="停止所有聲音">${icon('stop')}</button><div class="audio-state"><span class="audio-led"></span><span id="audio-status" role="status">聲音由你開始</span></div><span class="audio-meta">氈鋼琴音色 · 固定演奏力度</span><div class="volume-control">${icon('sound')}<label class="sr-only" for="volume">播放音量</label><input id="volume" type="range" min="0" max="1" step=".01" value="${audio.volume}"></div><button class="mobile-menu btn btn-sm" data-action="resource" data-tab="pages">${icon('list')}目錄</button></footer>`;
 save();updateAudio();if(key)document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({preventScroll:true});
}
function eventsFor(id){return ({'intro-a':()=>chordEvents(),'intro-b':()=>chordEvents('minor'),layers:()=>layerEvents(state.layer),interval:()=>[ev(60,0,.55),ev(state.interval,.75,.7)],structure:()=>CHORDS.major.slice(0,state.count).map(p=>ev(p)),quality:()=>chordEvents(state.quality),context:()=>contextEvents(state.context),'seed-original':()=>seedEvents(),seed:()=>seedEvents(state.seed),'reflect-a':()=>chordEvents(),'reflect-b':()=>chordEvents('minor'),'reflect-interval-a':()=>[ev(60),ev(64)],'reflect-interval-b':()=>[ev(60),ev(63)]})[id]?.();}
const names={'intro-a':'聲音 A','intro-b':'聲音 B',layers:'音符的時間關係',interval:'兩個音的距離',structure:'和弦的組成音',quality:'三音替換實驗',context:'旋律與和聲','seed-original':'原版和聲種子',seed:'我的和聲種子','reflect-a':'C 大三和弦','reflect-b':'Cm 小三和弦','reflect-interval-a':'C–E','reflect-interval-b':'C–E♭'};
function updateAudio(){
 const id=audio.id;document.body.classList.toggle('is-playing',!!id);
 const n=document.querySelector('#audio-status');if(n)n.textContent=id?`正在播放：${names[id]||'琴鍵'}`:'聲音由你開始';
 for(const b of document.querySelectorAll('[data-demo]')){const active=b.dataset.demo===id;b.classList.toggle('playing',active);b.setAttribute('aria-pressed',String(active));b.querySelector('[data-play-icon]').innerHTML=icon(active?'stop':'play');}
}
audio.onstate=updateAudio;
function go(i){if(i<0||i>=lesson.slides.length)return;audio.stop();index=i;history.replaceState(null,'','#'+lesson.slides[index].id);draw();document.querySelector('#main').scrollTo(0,0);document.querySelector('#main').focus({preventScroll:true});}
function download(data,name,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function act(b){
 switch(b.dataset.action){
 case 'play':await audio.play(b.dataset.demo,eventsFor(b.dataset.demo),{toggle:true});break;
 case 'stop':audio.stop();break;
 case 'go':if(dialog.open)dialog.close();go(Number(b.dataset.index));break;
 case 'next':go(index+1);break;case 'prev':go(index-1);break;
 case 'reveal':state.reveal=!state.reveal;draw({focus:true});break;
 case 'layer':state.layer=b.dataset.value;draw({focus:true});await audio.play('layers',eventsFor('layers'));break;
 case 'key':state.interval=Number(b.dataset.pitch);draw({focus:true});await audio.play('key', [ev(state.interval,0,.65)]);break;
 case 'interval':state.interval=Number(b.dataset.value);draw({focus:true});await audio.play('interval',eventsFor('interval'));break;
 case 'count':state.count=Number(b.dataset.value);draw({focus:true});await audio.play('structure',eventsFor('structure'));break;
 case 'quality':state.quality=b.dataset.value;draw({focus:true});await audio.play('quality',eventsFor('quality'));break;
 case 'context':state.context=b.dataset.value;draw({focus:true});await audio.play('context',eventsFor('context'));break;
 case 'seed':state.seed=b.dataset.value;draw({focus:true});await audio.play('seed',eventsFor('seed'));break;
 case 'answer':state.answer=!state.answer;draw({focus:true});if(state.answer)await audio.play('reflect-b',eventsFor('reflect-b'));break;
 case 'resource':openResources(b.dataset.tab);break;
 case 'fullscreen':try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('此瀏覽器無法切換全螢幕，可使用瀏覽器的全螢幕功能。');}break;
 case 'complete':completed=true;save();draw();toast('已記錄完成。你可以隨時回來繼續實驗。');break;
 case 'json':download(JSON.stringify(seedSnapshot(state.seed,state.note),null,2),'academy-song-harmony-01.json','application/json');toast('已下載具體音符、原版對照與創作筆記。');break;
 case 'wav':
  if(busy)return;busy=true;audio.stop();b.disabled=true;b.textContent='正在製作音訊…';
  try{const buffer=await audio.render(seedEvents(state.seed));download(wavBytes(buffer),'academy-song-harmony-01.wav','audio/wav');toast('WAV 已下載：四小節和聲，44.1 kHz。');}finally{busy=false;if(b.isConnected){b.disabled=false;b.innerHTML=icon('download')+'下載 WAV';}}break;
 }
}
function run(fn){Promise.resolve().then(fn).catch(e=>toast(e.message||'這次操作未完成，請再試一次。'));}
app.addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(b&&!b.disabled)run(()=>act(b));});
app.addEventListener('input',e=>{
 if(e.target.id==='volume')audio.setVolume(Number(e.target.value));
 if(e.target.id==='creative-note'){state.note=e.target.value;save();}
 if(e.target.dataset.action==='third'){state.quality=Number(e.target.value)===3?'minor':'major';draw({focus:true});run(()=>audio.play('quality',eventsFor('quality')));}
});
const tabNames={course:'課程規劃',pages:'本堂目錄',search:'搜尋',glossary:'音樂術語',experiments:'音樂實驗',sources:'參考來源'};
function openResources(next='course'){
 audio.stop();tab=next;document.querySelector('#search').value='';renderResources();dialog.showModal();if(next==='search')document.querySelector('#search').focus();
}
function renderResources(){
 document.querySelector('#dialog-title').textContent=tabNames[tab];
 document.querySelector('#resource-tabs').innerHTML=Object.entries(tabNames).map(([id,name])=>`<button data-tab="${id}" class="${tab===id?'active':''}" ${tab===id?'aria-current="true"':''}>${name}</button>`).join('');
 document.querySelector('#search-label').hidden=['course','pages'].includes(tab);
 const q=document.querySelector('#search').value.trim().toLocaleLowerCase();
 let html='';
 const result=(i,title,text)=>`<button class="resource-result" data-action="go" data-index="${i}"><b>${title}</b><span>${text}</span><small>第 ${i+1} 頁 · ${lesson.slides[i].nav}</small></button>`;
 if(tab==='course')html=`<p class="resource-intro">目前完成第一堂課。以下是全課規劃；其餘單元將在你確認方向後製作。</p>${chapters.map(c=>`<section class="chapter-outline"><div><span>${c.id}</span><h3>${c.title}</h3><small>${c.subtitle}</small></div><ul>${c.units.map((u,i)=>`<li>${c.id==='01'&&i===0?`<button data-action="go" data-index="0">${u}<span>可以開始</span></button>`:`<span>${u}</span><small>規劃中</small>`}</li>`).join('')}</ul></section>`).join('')}`;
 if(tab==='pages')html=lesson.slides.map((s,i)=>result(i,s.nav,s.lead)).join('');
 if(tab==='search'){
  const matches=lesson.slides.map((s,i)=>({s,i})).filter(({s})=>JSON.stringify(s).toLocaleLowerCase().includes(q));
  html=`<p class="result-count">${q?`找到 ${matches.length} 頁相關教材`:'搜尋範圍：第一堂課全文，包含深度閱讀'}</p>`+matches.map(({s,i})=>result(i,s.nav,[s.lead,s.body,...s.deep.map(d=>d.text)].find(t=>t.toLocaleLowerCase().includes(q))||s.lead)).join('');
 }
 if(tab==='glossary')html=glossary.filter(g=>g.join(' ').toLocaleLowerCase().includes(q)).map(g=>result(g[3],`${g[0]} <em>${g[1]}</em>`,g[2])).join('');
 if(tab==='experiments')html=experiments.filter(x=>(x.title+x.text).toLocaleLowerCase().includes(q)).map(x=>result(x.slide,x.title,x.text)).join('');
 if(tab==='sources')html=`<p class="resource-intro">樂理內容參照以下公開教材重新撰寫；互動曲例為本專案原創，未使用歌曲錄音。各頁也附有對應來源。</p>`+sources.filter(x=>(x.title+x.note).toLocaleLowerCase().includes(q)).map(x=>`<div class="source-result"><a href="${x.url}" target="_blank" rel="noreferrer">${x.title}</a><p>${x.note}</p></div>`).join('');
 document.querySelector('#resource-body').innerHTML=html||'<p class="resource-intro">沒有找到符合的內容，試試「三音」、「半音」或「Triad」。</p>';
}
document.querySelector('#close-dialog').innerHTML=icon('close');document.querySelector('#close-dialog').onclick=()=>dialog.close();document.querySelector('#search-icon').innerHTML=icon('search');
document.querySelector('#resource-tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;document.querySelector('#search').value='';renderResources();}};
document.querySelector('#search').oninput=renderResources;
document.querySelector('#resource-body').onclick=e=>{const b=e.target.closest('button[data-action]');if(b)run(()=>act(b));};
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
window.addEventListener('hashchange',()=>{if(location.hash==='#main'){document.querySelector('#main').focus();return;}go(Math.max(0,slideFromHash()));});
window.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!dialog.open)openResources('search');return;}
 if(dialog.open||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.target.closest('input,textarea,select,button,summary,a,[contenteditable]'))return;
 if(e.key==='ArrowRight'){e.preventDefault();go(index+1);}if(e.key==='ArrowLeft'){e.preventDefault();go(index-1);}if(e.key==='Escape')audio.stop();
});
window.addEventListener('pagehide',()=>{audio.stop();save();});window.addEventListener('blur',()=>audio.stop());document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.stop();});
draw();history.replaceState(null,'','#'+lesson.slides[index].id);
function animate(){const bar=audio.id==='seed'||audio.id==='seed-original'?Math.floor(audio.position/(4*60/72)):-1;for(const el of document.querySelectorAll('[data-bar]'))el.classList.toggle('sounding',Number(el.dataset.bar)===bar);requestAnimationFrame(animate);}requestAnimationFrame(animate);
