import {lesson,sections,types,problem,glossary,sources,toolbox} from './course.mjs';
import {chapters} from './map.mjs';
import {figure,esc,play} from './studio.mjs';
import {performances,bar,versions} from './examples.mjs';
import {LessonAudio} from './audio.mjs';
import {icon} from './visuals.mjs';
const $=q=>document.querySelector(q),app=$('#app'),dialog=$('dialog'),audio=new LessonAudio();
const key='wild-composer-academy-00-01-v3',pages=lesson.slides,find=id=>pages.findIndex(s=>s.id===id);
let saved={};try{saved=JSON.parse(localStorage.getItem(key))||{};}catch{}
const state={before:'',after:'',choice:'all',done:saved.done===true};
for(const k of ['before','after'])if(typeof saved[k]==='string')state[k]=saved[k].slice(0,3000);
if(Object.hasOwn(versions,saved.choice))state.choice=saved.choice;
let index=Math.max(0,find(location.hash.slice(1)||saved.id)),tab='pages',frame,toastTimer;
const current=()=>pages[index],number=n=>String(n).padStart(2,'0');
function save(){
 try{localStorage.setItem(key,JSON.stringify({...state,id:current().id}));}
 catch{const label=$('#saved');if(label)label.textContent='瀏覽器未允許儲存，請下載筆記';}
}
function toast(msg){const el=$('#toast');el.textContent=msg;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3600);}
const resource=(id,name,symbol='book')=>`<button data-resource="${id}">${icon(symbol)}${name}</button>`;
app.innerHTML=`<header class="topbar"><a class="brand" href="#start"><span class="brand-symbol"><i></i><i></i><i></i></span><span>WILD COMPOSER<span class="brand-sub">ACADEMY <span>野生作曲學院</span></span></span></a><span class="top-separator"></span><span class="course-title">音樂的基礎　／　第一堂</span><div class="top-actions"><button class="btn btn-sm search-btn" data-resource="search" aria-label="搜尋教材">${icon('search')}<span>搜尋教材</span><kbd>⌘ K</kbd></button><button class="icon-btn" data-act="full" aria-label="切換全螢幕">${icon('expand')}</button></div></header>
<div class="workspace"><aside class="sidebar" aria-label="本堂導覽"><button class="all-courses" data-resource="course">${icon('list')}全課知識地圖</button><div class="sidebar-heading"><span class="chapter-no">CHAPTER 00　／　01</span><h2>音樂由哪些<br>元素構成？</h2></div><nav class="slide-nav" aria-label="本堂章節"></nav><div class="sidebar-resources">${resource('pages','逐頁目錄','list')}${resource('glossary','音樂術語')}${resource('experiments','示範與實驗','flask')}${resource('toolbox','作曲家的處方箋')}${resource('sources','參考來源','list')}</div><div class="sidebar-bottom"><span id="saved">進度儲存在此瀏覽器</span></div></aside><main id="main" tabindex="-1"></main></div>
<footer class="audio-dock"><button class="read-more" data-act="read" hidden>繼續閱讀 ↓</button><button class="icon-btn" data-act="stop" aria-label="停止所有聲音">${icon('stop')}</button><div class="audio-state"><span class="audio-led"></span><span id="audio-status" role="status"></span></div><div class="volume-control">${icon('sound')}<label class="sr-only" for="volume">播放音量</label><input id="volume" type="range" min="0" max="1" step=".01" value=".5"></div><button class="mobile-menu btn btn-sm" data-resource="pages">${icon('list')}目錄</button><div class="turn"><button class="btn" data-act="prev" aria-label="上一頁">←<span> 上一頁</span></button><button class="counter" data-resource="pages" aria-label="查看逐頁目錄"></button><button class="btn btn-ink" data-act="next"></button></div></footer>`;
const main=$('#main');
function notebook(k){
 if(!k)return '';
 return `<section class="notebook"><b>${problem}</b>
 ${k==='after'?`<div class="prior"><strong>課前想法</strong><p>${esc(state.before)||'當時沒有留筆記，可以直接從現在的想法開始。'}</p></div>`:''}
 <label for="writing">${k==='before'?'先留一句直覺，課末回來對讀。也可以直接翻頁。':'現在的想法　·　選擇可以一樣，試著多寫一個理由。'}</label>
 <textarea id="writing" rows="2" maxlength="3000" placeholder="${k==='before'?'我想留住……':'我會請樂手……因為……'}">${esc(state[k])}</textarea>
 ${k==='after'?'<button class="btn btn-sm" data-act="export">下載兩次筆記</button>':''}</section>`;
}
function draw(){
 const s=current(),prev=pages[index-1];
 $('.slide-nav').innerHTML=sections.map((name,i)=>{
 const group=pages.filter(x=>x.unit===i),active=s.unit===i;
 return `<div class="unit"><button class="unit-title ${active?'current':''}" data-go="${group[0].id}"><small>${number(i+1)}</small>${name}</button>${active?group.map(x=>`<button class="nav-item ${s===x?'active':''}" data-go="${x.id}" ${s===x?'aria-current="page"':''}><span class="nav-mark">${number(find(x.id)+1)}</span>${x.nav}</button>`).join(''):''}</div>`;
 }).join('');
 const plays=s.fig==='apply'?[['all','原來的四層'],...(state.choice==='all'?[]:[[state.choice,'聽我的版本']])]:s.plays;
 const actions=plays?`<div class="sound-example"><p>${s.listen}</p><div class="play-row">${plays.map(([k,v])=>play(k,v)).join('')}</div></div>`:'';
 const body=`<div class="explanation">${s.type==='lab'?'<b>聽完，回到原理</b>':''}<p>${s.body}</p></div>`;
 const steps=s.steps?`<ol class="derivation">${s.steps.map(([a,b])=>`<li><b>${a}</b><span>${b}</span></li>`).join('')}</ol>`:'';
 main.innerHTML=`<div class="progress" aria-hidden="true"><i style="width:${(index+1)*100/pages.length}%"></i></div><article class="lecture t-${s.type} page-${s.id}" aria-labelledby="title">
 <header class="paper-head"><span>${sections[s.unit]}</span><span>${types[s.type]}</span></header>
 <h1 id="title">${s.title.replaceAll('\n','<br>')}</h1><p class="opening">${s.lead}</p>
 ${figure(s.fig,state.choice)}${steps}
 ${s.type==='lab'?actions+body:s.note==='after'?notebook(s.note)+body:body+actions}
 ${s.note==='before'?notebook(s.note):''}
 ${s.deep?`<details class="more"><summary>講師補充　${s.deep.title}</summary><p>${s.deep.text}</p></details>`:''}
 ${s.refs.length?`<div class="reading">延伸閱讀　${s.refs.map(id=>`<a href="${sources[id][1]}" target="_blank" rel="noreferrer">${sources[id][0]} ↗</a>`).join('')}</div>`:''}
 ${s.id==='closing'?`<div class="play-row"><button class="btn" data-go="after">對讀我的筆記</button><button class="btn" data-resource="course">查看知識地圖</button><button class="btn btn-ink" data-act="done">${state.done?'已記錄完成':'記下我讀完了'}</button></div>`:''}
 </article><div class="under"><button data-resource="pages">${icon('list')} 逐頁目錄</button><span>${index<pages.length-1?'下一頁　'+pages[index+1].nav:'第一堂結束'}</span></div>`;
 if(s.fig==='apply'){
  const stage=main.querySelector('.stages');
  stage.setAttribute('aria-label','目前的安排　'+versions[state.choice]);
 }
 $('.counter').textContent=number(index+1)+' / '+pages.length;
 $('[data-act="prev"]').disabled=!prev;
 $('[data-act="next"]').innerHTML=index===pages.length-1?'回首頁':'<span>下一頁 </span>→';
 $('[data-act="next"]').setAttribute('aria-label',index===pages.length-1?'回首頁':'下一頁');
 $('.nav-item.active')?.scrollIntoView({block:'nearest'});
 document.title=s.nav+' · 音樂由哪些元素構成？｜WILD COMPOSER ACADEMY';
 $('.audio-dock').classList.toggle('quiet',!plays);
 save();soundStatus();requestAnimationFrame(readStatus);
}
function readStatus(){
 const below=Math.max(...[...main.querySelectorAll('.explanation,.sound-example,.notebook,.more,.play-row')].map(el=>el.getBoundingClientRect().bottom))-main.getBoundingClientRect().bottom;
 $('.read-more').hidden=below<5;
}
main.addEventListener('scroll',readStatus,{passive:true});
window.addEventListener('resize',readStatus);
main.addEventListener('toggle',readStatus,true);
function go(i){
 if(i<0||i>=pages.length)return;
 if(dialog.open)dialog.close();audio.stop();index=i;history.replaceState(null,'','#'+current().id);
 draw();main.scrollTop=0;main.focus({preventScroll:true});
}
const tabs={pages:'逐頁目錄',course:'知識地圖',search:'搜尋',glossary:'術語',experiments:'示範與實驗',toolbox:'處方箋',sources:'來源'};
const result=(id,title,desc)=>`<button class="resource-result" data-go="${id}"><b>${title}</b><span>${desc}</span><small>第 ${find(id)+1} 頁　·　${sections[pages[find(id)].unit]}</small></button>`;
function render(){
 $('#dialog-title').textContent=tabs[tab];$('#resource-tabs').innerHTML=Object.entries(tabs).map(([id,name])=>`<button data-tab="${id}" class="${id===tab?'active':''}">${name}</button>`).join('');
 const q=$('#search').value.toLowerCase().trim(),match=x=>x.toLowerCase().includes(q);
 let out='';
 if(tab==='course'){
 out='<p class="resource-intro">先讀 00 的共同基礎。創作依和聲、律動、旋律、變奏、組裝前進，06 的專欄穿插其中。目前可閱讀 00.01，其餘為課綱。展開各章可查先備、目標與教法。</p>';
 for(const c of chapters){
 const units=c.units.filter(u=>match(JSON.stringify(u)+c.title+c.description));
 if(units.length)out+=`<details class="outline" ${q||c.id==='00'?'open':''}><summary>${c.id}　${c.title}</summary><p>${c.depends}。${c.description}</p>${units.map(u=>`<section><b>${u.id}　${u.name}</b><p>${u.idea}</p><div>學習目標　${u.goal}</div><small>先備　${u.needs.join('、')||'無'}　／　${u.method}</small>${u.id==='00.01'?'<button class="btn btn-sm" data-go="start">開始第一堂</button>':''}</section>`).join('')}</details>`;
 }
 }else if(tab==='glossary')out=glossary.filter(g=>match(g.join(' '))).map(([a,b,c,id])=>result(id,a+'　'+b,c)).join('');
 else if(tab==='sources')out=Object.values(sources).filter(x=>match(x.join(' '))).map(([a,b,c])=>`<div class="source-result"><a href="${b}" target="_blank" rel="noreferrer">${a} ↗</a><p>${c}</p></div>`).join('');
 else if(tab==='toolbox')out=toolbox.filter(x=>match(x.join(' '))).map(([a,b,c,id])=>result(id,a,b+' '+c)).join('');
 else out=pages.flatMap((s,i)=>{
 if(tab==='experiments'&&!s.plays&&s.id!=='apply')return [];
 const tmp=document.createElement('div');tmp.innerHTML=figure(s.fig,'all');
 const texts=[s.title,s.lead,s.body,s.listen,s.deep?.title,s.deep?.text,types[s.type],s.nav,sections[s.unit],tmp.textContent,s.note&&problem,...(s.steps||[]).flat(),...(s.plays||[]).map(x=>x[1]),...glossary.filter(g=>g[3]===s.id).map(g=>g.slice(0,3).join(' '))].filter(Boolean);
 const hit=texts.find(match);
 return hit?[result(s.id,number(i+1)+'　'+s.nav,q?hit:tab==='experiments'?s.listen:s.title)]:[];
 }).join('');
 $('#resource-body').innerHTML=out||'<p>找不到這個詞。可以試試「拍」、「旋律」或「音色」。</p>';
}
function resources(k){
 audio.stop();tab=k;$('#search').value='';render();if(!dialog.open)dialog.showModal();dialog.scrollTop=0;$('#resource-body').scrollTop=0;
 if(k==='search')$('#search').focus();
}
function tick(){
 const chart=main.querySelector('.d-apply .stages');
 if(chart){const other=audio.id==='all'&&state.choice!=='all';chart.classList.toggle('comparison',other);chart.dataset.label=other?'播放原版中　·　圖中保留你的選擇':'';}
 const m=audio.id?Math.min(Math.floor(audio.position/bar),performances[audio.id].at(-1).measure):-1;
 for(const el of main.querySelectorAll('[data-measure]'))el.classList.toggle('now',Number(el.dataset.measure)===m);
 if(audio.id&&main.querySelector('[data-measure]'))frame=requestAnimationFrame(tick);
}
function soundStatus(){
 cancelAnimationFrame(frame);tick();document.body.classList.toggle('is-playing',!!audio.id);
 let label='';
 for(const b of main.querySelectorAll('[data-play]')){
 const active=b.dataset.play===audio.id;b.classList.toggle('playing',active);b.setAttribute('aria-pressed',String(active));b.firstElementChild.innerHTML=icon(active?'stop':'play');if(active)label=b.textContent;
 }
 $('#audio-status').textContent=label?'播放中　'+label:main.querySelector('[data-play]')?'按下播放即可聆聽':'左右鍵翻頁';
}
audio.onstate=soundStatus;
async function act(b){
 const {go:id,act,resource,tab:nextTab,play:idPlay,choice}=b.dataset;
 if(id)return go(find(id));
 if(resource||nextTab)return resources(resource||nextTab);
 if(idPlay)return audio.play(idPlay,performances[idPlay],{toggle:true});
 if(choice){const y=main.scrollTop;audio.stop();state.choice=choice;draw();main.scrollTop=y;$('[data-choice="'+choice+'"]').focus({preventScroll:true});return;}
 if(act==='read')main.scrollBy({top:main.clientHeight*.72,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 if(act==='next')go((index+1)%pages.length);
 if(act==='prev')go(index-1);
 if(act==='stop')audio.stop();
 if(act==='full')document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen();
 if(act==='done'){state.done=true;save();b.textContent='已記錄完成';toast('第一堂已讀完。筆記和進度留在這個瀏覽器。');}
 if(act==='export'){
 const url=URL.createObjectURL(new Blob([[problem,'課前',state.before,'課後',state.after,'尾聲安排',versions[state.choice]].join('\n\n')],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='academy-00-01.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled)act(b).catch(err=>toast(err.message));});
$('#close-dialog').innerHTML=icon('close');$('#close-dialog').onclick=()=>dialog.close();$('#search-icon').innerHTML=icon('search');
$('#search').oninput=render;$('#volume').oninput=e=>audio.setVolume(+e.target.value);
main.oninput=e=>{if(e.target.id==='writing'){state[current().note]=e.target.value;save();}};
window.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();resources('search');return;}
 if(dialog.open)return;
 if(e.key==='Escape')audio.stop();
 if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.target.closest('input,textarea,[contenteditable]'))return;
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(index+(e.key==='ArrowLeft'?-1:1));}
});
window.onhashchange=()=>location.hash==='#main'?main.focus():go(Math.max(0,find(location.hash.slice(1))));
window.onpagehide=()=>audio.stop();document.onvisibilitychange=()=>{if(document.hidden)audio.stop();};
go(index);
