import {lesson,chapters,sources,glossary,experiments,toolbox} from './course.mjs';
import {pitchLabel,hz,ev,wavBytes} from './music.mjs';
import {studio,esc,play as playButton} from './studio.mjs';
import {bar,examples,snapshot,song} from './song.mjs';
import {LessonAudio} from './audio.mjs';
import {icon,notesDiagram,timeline} from './visuals.mjs';
const app=document.querySelector('#app'),dialog=document.querySelector('#resource-dialog'),audio=new LessonAudio();
const KEY='wild-composer-academy-v2';
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}
let index=0, visited=new Set(Array.isArray(saved.visited)?saved.visited.filter(x=>Number.isInteger(x)&&x>=0&&x<lesson.slides.length):[]),completed=saved.completed===true;
const state={layer:'sequence',interval:64,count:3,quality:'major',part:'lead',mask:'000',coda:'00',before:'',first:'',reason:'',prediction:'',transfer:'',recipe:'0'};
for(const key of ['first','reason','prediction','transfer'])if(typeof saved[key]==='string')state[key]=saved[key].slice(0,1500);
for(const [key,pattern] of Object.entries({mask:/^[01]{3}$/,coda:/^[01]{2}$/,before:/^[AB]$/,recipe:/^[012]$/}))
 if(typeof saved[key]==='string'&&pattern.test(saved[key]))state[key]=saved[key];
let tab='course',saveOK=true,toastTimer,busy=false;
const slideFromHash=()=>lesson.slides.findIndex(s=>'#'+s.id===location.hash);
index=slideFromHash()>=0?slideFromHash():Number.isInteger(saved.index)?Math.max(0,Math.min(lesson.slides.length-1,saved.index)):0;
function save(){try{localStorage.setItem(KEY,JSON.stringify({index,visited:[...visited],completed,...state}));saveOK=true;}catch{saveOK=false;}const n=document.querySelector('#save-status');if(n)n.textContent=saveOK?'進度已儲存在此瀏覽器':'無法保存，請下載草稿';}
function toast(text){const n=document.querySelector('#toast');n.textContent=text;n.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,4500);}
function sourceLinks(s){return s.refs.length?`<div class="slide-sources"><span>本頁依據</span>${s.refs.map(id=>{const r=sources.find(x=>x.id===id);return `<a href="${r.url}" target="_blank" rel="noreferrer">${r.title.replace('Ableton · ','Ableton：').replace('University of Puget Sound · ','Puget Sound：').replace('Open Music Theory · ','OMT：')}</a>`;}).join('')}</div>`:'';}
function deep(s){return s.deep.length?`<div class="deep-reading">${s.deep.map((d,i)=>`<details><summary><span class="depth">${d.level==='B'?'深入理解':'創作者視角'}</span>${d.title}<span class="plus">＋</span></summary><p>${d.text}</p></details>`).join('')}</div>`:'';}
function keyboard(){
 const black=[61,63,66,68,70],whites=[60,62,64,65,67,69,71,72];
 return `<div class="keyboard" role="group" aria-label="互動琴鍵，C4 到 C5">${whites.map((p,i)=>`<button class="piano-key white ${p===60?'root-key':''} ${p===state.interval?'chosen':''}" style="--key:${i}" data-action="key" data-pitch="${p}" data-key="piano-${p}" aria-label="${pitchLabel(p)}，${hz(p).toFixed(1)} Hz">${pitchLabel(p)}</button>`).join('')}${black.map(p=>{const left={61:1,63:2,66:4,68:5,70:6}[p];return `<button class="piano-key black ${p===state.interval?'chosen':''}" style="--key:${left}" data-action="key" data-pitch="${p}" data-key="piano-${p}" aria-label="${pitchLabel(p)}，${hz(p).toFixed(1)} Hz">${pitchLabel(p)}</button>`;}).join('')}</div>`;
}
function visual(s){
 switch(s.kind){
 case 'layers': return studio('opening',state)+`<div class="lab"><div class="lab-top"><h2>相同音高，不同的時間關係</h2><span>音高 × 時間</span></div><div class="seg" role="group" aria-label="聲音組織方式">${[['single','單音'],['sequence','依序響起'],['together','同時響起']].map(([v,n])=>`<button class="seg-btn ${state.layer===v?'active':''}" data-action="layer" data-value="${v}" data-key="layer-${v}" aria-pressed="${state.layer===v}">${n}</button>`).join('')}</div>${timeline(state.layer)}<div class="lab-bottom">${playButton('layers','聽聽這個組合','btn-ink')}<p>${{single:'只聽 C，先建立一個基準。',sequence:'聽 C、E、G 一個接一個出現。',together:'三個音同時開始，也一起放開。'}[state.layer]}</p></div></div>`;
 case 'distance': return `<div class="lab"><div class="lab-top"><h2>從 C 出發，量一段音高的距離</h2><span>數字代表音的高低分組，先看字母</span></div>${playButton('e','先聽 E 往下走到 E♭')}${keyboard()}<div class="distance-result"><span class="pitch-pair">C4 <span>與</span> ${pitchLabel(state.interval)}</span><div class="step-count">${Array.from({length:state.interval-60},(_,i)=>`<i>${i+1}</i>`).join('')||'<span>同一個音</span>'}</div><strong>${state.interval-60} 個半音${state.interval===63?' · 小三度':state.interval===64?' · 大三度':state.interval===72?' · 八度':''}</strong></div><div class="lab-bottom"><div class="btn-row"><button class="btn ${state.interval===63?'selected':''}" data-action="interval" data-value="63" data-key="interval-63">選 C–E♭</button><button class="btn ${state.interval===64?'selected':''}" data-action="interval" data-value="64" data-key="interval-64">選 C–E</button>${playButton('interval','先後聽兩個音','btn-ink')}</div></div></div>`;
 case 'structure': return `<div class="lab split-lab"><div>${notesDiagram('major',{count:state.count})}</div><div class="build-controls"><h2>從一個音，慢慢疊起來</h2>${[1,2,3].map((n,i)=>`<button class="build-step ${state.count===n?'active':''}" data-action="count" data-value="${n}" data-key="count-${n}" aria-pressed="${state.count===n}"><span>${['C','＋ E','＋ G'][i]}</span><div><b>${['根音 Root','加入三音 Third','加入五音 Fifth'][i]}</b><small>${['建構的起點','從 C 向上 4 個半音','從 C 向上 7 個半音'][i]}</small></div></button>`).join('')}${playButton('structure','聽目前的組合','btn-ink')}${playButton('frame','只留 C 和 G')}</div></div>`;
 case 'change': return `<label class="note-label" for="prediction">先預想一下<span>自由記錄</span></label><textarea id="prediction" data-note="prediction" rows="2" maxlength="1500" placeholder="我想像中間的聲音會……">${esc(state.prediction)}</textarea><div class="lab split-lab"><div class="changing-notes">${notesDiagram(state.quality)}<p class="diagram-caption">C、G 固定 · 三音 ${state.quality==='major'?'E':'E♭'}</p></div><div class="change-controls"><span class="eyebrow">只移動三音</span><div class="seg large-seg" role="group" aria-label="和弦性質">${[['major','E','大三和弦 C'],['minor','E♭','小三和弦 Cm']].map(([v,n,l])=>`<button data-action="quality" data-value="${v}" data-key="quality-${v}" class="seg-btn ${state.quality===v?'active':''}" aria-pressed="${state.quality===v}"><b>${n}</b><span>${l}</span></button>`).join('')}</div><label class="third-slider">三音到根音的距離<input type="range" min="3" max="4" step="1" value="${state.quality==='major'?4:3}" data-action="third" data-key="third" aria-label="三音到根音的半音數"><span><span>3 個半音 · 小三度</span><span>4 個半音 · 大三度</span></span></label>${playButton('quality','聽完整和弦','btn-ink')}<p class="small">切換即試聽。下面 ${state.quality==='major'?4:3} 個半音，上面 ${state.quality==='major'?3:4} 個半音。</p></div></div><div class="btn-row follow">${playButton('inner','中間一條線 · E → E♭ → E')}${playButton('turn','三個音一起 · C → Cm → C')}</div>`;
 default:return studio(s.kind,state,completed);
 }
}
function draw({focus=false}={}){
 const scroll=focus?document.querySelector('#main').scrollTop:0,side=document.querySelector('.sidebar')?.scrollTop||0;
 const open=focus?[...app.querySelectorAll('details')].map(x=>x.open):[];
 const key=focus?document.activeElement?.dataset.key:null;
 const s=lesson.slides[index];visited.add(index);
 app.innerHTML=`<header class="topbar"><a class="brand" href="#listen" aria-label="WILD COMPOSER ACADEMY 第一頁"><span class="brand-symbol"><i></i><i></i><i></i></span><span>WILD COMPOSER<span class="brand-sub">ACADEMY <span>野生作曲學院</span></span></span></a><span class="top-separator"></span><span class="course-title">從聆聽，走進創作</span><div class="top-actions"><button class="btn btn-sm search-btn" data-action="resource" data-tab="search" aria-label="搜尋教材">${icon('search')}<span>搜尋教材</span><kbd>⌘ K</kbd></button><button class="icon-btn" data-action="fullscreen" aria-label="切換全螢幕" title="全螢幕">${icon('expand')}</button></div></header>
 <div class="workspace"><aside class="sidebar" aria-label="本堂課目錄"><button class="all-courses" data-action="resource" data-tab="course">${icon('list')}<span>完整課程目錄</span></button><div class="sidebar-heading"><span class="chapter-no">和聲的世界</span><h2>只改一個音，<br>色彩就變了</h2><p>第一堂課 · ${lesson.duration}</p></div><nav class="slide-nav" aria-label="自由跳轉教材頁面">${lesson.slides.map((x,i)=>`<button data-action="go" data-index="${i}" ${i===index?'aria-current="page"':''} class="nav-item ${i===index?'active':''}"><span class="nav-mark ${visited.has(i)?'visited':''}">${i===index?'<i></i>':visited.has(i)?icon('check'):''}</span><span>${x.nav}</span></button>`).join('')}</nav><div class="sidebar-resources"><button data-action="resource" data-tab="toolbox">${icon('book')}搜尋處方箋</button><button data-action="resource" data-tab="glossary">${icon('book')}音樂術語</button><button data-action="resource" data-tab="experiments">${icon('flask')}音樂實驗</button><button data-action="resource" data-tab="sources">${icon('list')}參考來源</button></div><div class="sidebar-bottom"><span id="save-status">進度已儲存在此瀏覽器</span><span>目前僅開放第一堂課</span></div></aside>
 <main id="main" tabindex="-1"><div class="page-toolbar"><div><span class="chapter-label">和聲的世界</span><span class="toolbar-divider">／</span><span>${s.phase}</span></div><span class="page-count">${String(index+1).padStart(2,'0')} <span>／ ${String(lesson.slides.length).padStart(2,'0')}</span></span></div><article class="slide" aria-labelledby="slide-title"><div class="slide-heading"><div class="lesson-label">第一堂課<span></span>${s.phase}</div><h1 id="slide-title">${s.title.replace(/\n/g,'<br>')}</h1><p class="lead">${s.lead.replace(/\n/g,'<br>')}</p></div><div class="slide-experiment">${visual(s)}</div><div class="body-copy"><p>${s.body}</p></div><aside class="takeaway"><span>${icon('sound')}</span><p>${s.takeaway}</p></aside>${deep(s)}${sourceLinks(s)}</article><div class="page-navigation"><button class="btn" data-action="prev" ${index===0?'disabled':''}>上一頁</button><div class="page-dots" role="group" aria-label="教材頁碼">${lesson.slides.map((_,i)=>`<button class="${i===index?'active':''}" data-action="go" data-index="${i}" aria-label="第 ${i+1} 頁：${lesson.slides[i].nav}" ${i===index?'aria-current="page"':''}></button>`).join('')}</div><button class="btn btn-ink" data-action="${index===lesson.slides.length-1?'resource':'next'}" data-tab="course">${index===lesson.slides.length-1?'查看課程規劃':index===0?'開始探索':'下一頁'}</button></div><p class="keyboard-hint">鍵盤左右鍵切換頁面 · 所有內容皆可自由跳讀</p></main></div>
 <footer class="audio-dock"><button class="icon-btn" data-action="stop" aria-label="停止所有聲音" title="停止所有聲音">${icon('stop')}</button><div class="audio-state"><span class="audio-led"></span><span id="audio-status" role="status">聲音由你開始</span></div><span class="audio-meta">ACADEMY SONG · 再一次</span><div class="volume-control">${icon('sound')}<label class="sr-only" for="volume">播放音量</label><input id="volume" type="range" min="0" max="1" step=".01" value="${audio.volume}"></div><button class="mobile-menu btn btn-sm" data-action="resource" data-tab="pages">${icon('list')}目錄</button></footer>`;
 document.querySelector('#main').scrollTop=scroll;
 const sidebar=document.querySelector('.sidebar');sidebar.scrollTop=side;
 const current=sidebar.querySelector('.active');
 if(!focus&&current)current.scrollIntoView({block:'nearest'});
 app.querySelectorAll('details').forEach((el,i)=>el.open=!!open[i]);
 save();updateAudio();if(key)document.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({preventScroll:true});
}
const eventsFor=id=>examples(state)[id]();
let frame,offset=0,lastMeasure=0;
function follow(){
 const m=audio.id?Math.min(lastMeasure,offset+Math.floor(audio.position/bar)):-1;
 for(const el of app.querySelectorAll('[data-bar]'))el.classList.toggle('sounding',Number(el.dataset.bar)===m);
 if(audio.id)frame=requestAnimationFrame(follow);
}
function updateAudio(){
 const id=audio.id;
 const strip=app.querySelector('.edit-strip');
 if(strip){
  const reference=['before','fullA','codaOriginal'].includes(id);
  strip.classList.toggle('listening-reference',reference);
  strip.dataset.caption=reference?'正在聽對照，以下是你編輯的版本':'';
 }
 cancelAnimationFrame(frame);follow();
 const name=app.querySelector('button[data-demo="'+id+'"] [data-play-label]')?.textContent;document.body.classList.toggle('is-playing',!!id);
 const n=document.querySelector('#audio-status');if(n)n.textContent=id?`正在播放：${name||'琴鍵'}`:'聲音由你開始';
 for(const b of document.querySelectorAll('[data-demo]')){const active=b.dataset.demo===id;b.classList.toggle('playing',active);b.setAttribute('aria-pressed',String(active));b.querySelector('[data-play-icon]').innerHTML=icon(active?'stop':'play');}
}
audio.onstate=updateAudio;
function go(i){if(i<0||i>=lesson.slides.length)return;audio.stop();index=i;history.replaceState(null,'','#'+lesson.slides[index].id);draw();document.querySelector('#main').scrollTo(0,0);document.querySelector('#main').focus({preventScroll:true});}
function download(data,name,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function act(b){
 switch(b.dataset.action){
 case 'play':{
  const id=b.dataset.demo,events=eventsFor(id);offset=events[0].measure??0;lastMeasure=events.at(-1).measure??0;
  await audio.play(id,events,{toggle:true});break;
 }
 case 'choose':audio.stop();state[b.dataset.field]=b.dataset.value;draw({focus:true});break;
 case 'flip':{
  audio.stop();const {field,bit}=b.dataset,values=[...state[field]];
  values[bit]=values[bit]==='1'?'0':'1';state[field]=values.join('');draw({focus:true});break;
 }
 case 'recipe':state.recipe=b.dataset.value;dialog.close();go(lesson.slides.findIndex(s=>s.id==='toolbox'));break;
 case 'stop':audio.stop();break;
 case 'go':if(dialog.open)dialog.close();go(Number(b.dataset.index));break;
 case 'next':go(index+1);break;case 'prev':go(index-1);break;
 case 'layer':state.layer=b.dataset.value;draw({focus:true});await audio.play('layers',eventsFor('layers'));break;
 case 'key':state.interval=Number(b.dataset.pitch);draw({focus:true});await audio.play('key', [ev(state.interval,0,.65)]);break;
 case 'interval':state.interval=Number(b.dataset.value);draw({focus:true});await audio.play('interval',eventsFor('interval'));break;
 case 'count':state.count=Number(b.dataset.value);draw({focus:true});await audio.play('structure',eventsFor('structure'));break;
 case 'quality':state.quality=b.dataset.value;draw({focus:true});await audio.play('quality',eventsFor('quality'));break;
 case 'resource':openResources(b.dataset.tab);break;
 case 'fullscreen':try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('此瀏覽器無法切換全螢幕，可使用瀏覽器的全螢幕功能。');}break;
 case 'complete':completed=true;save();draw({focus:true});toast('已記錄完成。你可以隨時回來繼續實驗。');break;
 case 'json':download(JSON.stringify(snapshot(state),null,2),'once-again-v2.json','application/json');toast('已下載具體音符、原版對照與創作筆記。');break;
 case 'wav':
  if(busy)return;busy=true;audio.stop();b.disabled=true;b.textContent='正在製作音訊…';
  try{const buffer=await audio.render(song(state.mask));download(wavBytes(buffer),'once-again-v2.wav','audio/wav');toast('WAV 已下載：九格全曲，44.1 kHz。');}finally{busy=false;if(b.isConnected){b.disabled=false;b.innerHTML=icon('download')+'下載九格全曲 WAV';}}break;
 }
}
function run(fn){Promise.resolve().then(fn).catch(e=>toast(e.message||'這次操作未完成，請再試一次。'));}
app.addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(b&&!b.disabled)run(()=>act(b));});
app.addEventListener('input',e=>{
 if(e.target.id==='volume')audio.setVolume(Number(e.target.value));
 if(e.target.dataset.note){state[e.target.dataset.note]=e.target.value;save();}
 if(e.target.dataset.action==='third'){state.quality=Number(e.target.value)===3?'minor':'major';draw({focus:true});run(()=>audio.play('quality',eventsFor('quality')));}
});
const tabNames={course:'課程規劃',pages:'本堂目錄',search:'搜尋',glossary:'音樂術語',experiments:'音樂實驗',toolbox:'處方箋',sources:'參考來源'};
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
  html=`<p class="result-count">${q?`找到 ${matches.length} 頁相關教材`:'搜尋教材內文、深度閱讀及處方箋'}</p>`+matches.map(({s,i})=>result(i,s.nav,[s.lead,s.body,...s.deep.map(d=>d.text)].find(t=>t.toLocaleLowerCase().includes(q))||s.lead)).join('');
 }
 if(tab==='glossary')html=glossary.filter(g=>g.join(' ').toLocaleLowerCase().includes(q)).map(g=>result(g[3],`${g[0]} <em>${g[1]}</em>`,g[2])).join('');
 if(tab==='experiments')html=experiments.filter(x=>(x.title+x.text).toLocaleLowerCase().includes(q)).map(x=>result(x.slide,x.title,x.text)).join('');
 if(['toolbox','search'].includes(tab)){
  html+=toolbox.map((t,i)=>JSON.stringify(t).toLowerCase().includes(q)?`<button class="resource-result" data-action="recipe" data-value="${i}"><b>${t.title}</b><span>${t.test} ${t.tool}</span><small>作曲家的處方箋</small></button>`:'').join('');
 }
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
