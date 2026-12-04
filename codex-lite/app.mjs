import {GENRES,DESTINATIONS,genreById} from './genres.mjs?v=1.3.2-6114aaafbe80';
import {sceneFrame} from './scene-themes.mjs?v=1.3.2-6114aaafbe80';
import {playbackTime} from './playback-time.mjs?v=1.3.2-6114aaafbe80';
import * as State from './state.mjs?v=1.3.2-6114aaafbe80';
import {STEPS,preview,song,selection,C} from './composer.mjs?v=1.3.2-6114aaafbe80';
import {player,playable,render as renderAudio,wavBytes} from './sound.mjs?v=1.3.2-6114aaafbe80';
import {scene,icons,poster} from './art.mjs?v=1.3.2-6114aaafbe80';
import * as Store from './storage.mjs?v=1.3.2-6114aaafbe80';

const app=document.querySelector('#app'), saved=document.querySelector('#saved');
const dialog=document.querySelector('#dialog'), body=document.querySelector('#dialog-body');
let drawnRoute=null,finishedTick=0;
let p=null,schema,focused=null,playingId=null,playingName='',mode='excerpt',busy=false,noticeTimer,saveQueue=Promise.resolve();
const audio=player(state=>updateAudio(state));audio.setVolume(.8);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const el=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;};
function button(text,fn,className=''){const n=el('button',text,className);n.type='button';n.onclick=()=>run(fn);return n;}
function withIcon(btn,icon){const span=el('span');span.innerHTML=icons[icon];btn.prepend(span);return btn;}
function notify(text){const n=document.querySelector('#notice');clearTimeout(noticeTimer);n.textContent=text;n.hidden=false;noticeTimer=setTimeout(()=>n.hidden=true,4500);}
async function run(fn){try{await fn();}catch(e){if(e.name!=='AbortError')notify(e.message||'這一步沒有完成，請再試一次。');}}
function modal(title,content){stop();document.querySelector('#dialog-title').textContent=title;body.replaceChildren();content(body);if(!dialog.open)dialog.showModal();}
document.querySelector('#close').onclick=()=>{stop();dialog.close();};
dialog.addEventListener('close',()=>{if(playingId?.startsWith('genre-'))stop();});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
async function persist(){
  if(!p)return;
  p.updatedAt=Date.now();const snapshot=structuredClone(p);saved.textContent='保存中';
  saveQueue=saveQueue.catch(()=>{}).then(()=>Store.save(snapshot));
  try{await saveQueue;try{localStorage.setItem('wild-composer-lite-last',snapshot.id);}catch{}saved.textContent='已自動保存';}
  catch(e){saved.textContent='尚未保存';throw Error('這次未能保存。請先下載作品備份，再繼續。');}
}
function hash(value){history.pushState(null,'',value);}
function stop(){audio.stop();playingId=null;updateAudio('已停止');}
function stepRoute(){return '#step/'+(p.step+1);}
async function commit(next){State.validate(next,schema);p=next;await persist();}
const genreDemos=new Map();
function chooseGenre(instant=false){
  modal('今晚，想去哪裡？',host=>{
    const cards=el('div','','genre-cards');
    for(const g of DESTINATIONS){
      const card=el('article','','genre-card'),art=el('div');card.dataset.genreId=g.id;art.innerHTML=scene({seed:(g.id==='rock'?1:GENRES.indexOf(g))+81,shape:g.shape,color:g.color,genre:g.id});
      card.append(art.firstChild,el('h3',g.scene));
      card.append(withIcon(button('試聽',async()=>{
        await audio.unlock();if(!genreDemos.has(g.id))genreDemos.set(g.id,State.quick(713,g.id));
        const demo=song(genreDemos.get(g.id));playingId='genre-'+g.id;playingName=g.scene;
        const status=host.querySelector('.genre-status');status.textContent='正在準備 '+g.scene+'…';
        await audio.play(playable(demo,true),{from:4*3840,to:8*3840,loop:false});status.textContent='正在試聽 '+g.scene;
      },'secondary'),'play'),button('出發',()=>{dialog.close();return start(instant,g.id);},'primary'));
      card.querySelector('.secondary').setAttribute('aria-label','試聽 '+g.scene);card.querySelector('.primary').setAttribute('aria-label','出發去'+g.scene);cards.append(card);
    }
    host.append(cards);const status=el('p','','genre-status');status.setAttribute('role','status');host.append(status);
  });
}
async function start(instant=false,genre=null){
  if(!genre){chooseGenre(instant);return;}
  if(busy)return;busy=true;stop();
  try{await persist();p=instant?State.quick(Math.floor(Math.random()*4294967296),genre):State.prepare(State.create(undefined,genre));await persist();focused=null;hash(stepRoute());draw();if(instant)notify('已替你走完七步。先聽，再換掉不喜歡的地方。');}
  finally{busy=false;}
}
async function navigate(step){stop();await commit(State.back(p,step));focused=p.choices[step]?.id??null;mode='excerpt';hash(stepRoute());draw();}
function allCards(){return [...p.batch,...p.pins[p.step],p.choices[p.step]].filter(Boolean);}
function focusedCard(){return allCards().find(c=>c.id===focused);}
async function adopt(c=focusedCard()){
  if(!c){notify('先點一張卡聽聽，或讓我幫你選。');return;}
  stop();await persist();const old=p.id;await commit(State.adopt(p,c));focused=p.choices[p.step]?.id??null;mode='excerpt';hash(stepRoute());draw();
  if(old!==p.id)notify('已另留一個新版本，原來的作品也在「我的作品」裡。');
}
async function roll(){stop();await commit(State.reroll(p));focused=p.choices[p.step]?.id??null;draw();}
function updateAudio(state=''){
  const genreStatus=document.querySelector('.genre-status');if(genreStatus&&playingId?.startsWith('genre-'))genreStatus.textContent=state==='播放結束'?'試聽結束':state==='播放中'?'正在試聽 '+playingName:state==='正在準備聲音…'?'正在準備 '+playingName+'…':genreStatus.textContent;
  if(state==='播放結束'&&playingId==='full')finishedTick=audio.end;
  else if(state==='已停止'||state==='正在準備聲音…'||state==='播放中')finishedTick=0;
  updatePlaybackTime();
  const n=document.querySelector('#play-state');if(n)n.textContent=state==='播放中'?playingName:state==='正在準備聲音…'?'正在準備這段聲音…':state==='播放結束'?'這段聽完了':state||'點一張卡，聽聽看';
  for(const card of document.querySelectorAll('.choice')){const selected=card.dataset.id===focused;card.classList.toggle('selected',selected);card.classList.toggle('stopped',!audio.playing);card.querySelector('.card-audition')?.setAttribute('aria-pressed',String(selected));}
  for(const b of document.querySelectorAll('[data-choice-id]'))b.setAttribute('aria-pressed',String(b.dataset.choiceId===focused));
  const next=document.querySelector('#next');if(next&&p?.step<6)next.disabled=!focusedCard();
  const full=document.querySelector('#full-play');if(full)full.innerHTML=(audio.playing?icons.stop:icons.play)+(audio.playing?'先停一下':'從頭聽完整首');
}
function updatePlaybackTime(){
  const display=document.querySelector('#playback-time');if(!display)return;
  const tick=audio.playing&&playingId==='full'?audio.position():finishedTick;
  const time=playbackTime(tick,+display.dataset.ticks,+display.dataset.tempo);
  const elapsed=display.querySelector('.time-elapsed'),total=display.querySelector('.time-total');
  if(elapsed.textContent!==time.elapsedLabel)elapsed.textContent=time.elapsedLabel;
  if(total.textContent!==time.totalLabel)total.textContent=time.totalLabel;
  const label=`已播放 ${time.elapsedLabel}，總長 ${time.totalLabel}`;if(display.getAttribute('aria-label')!==label)display.setAttribute('aria-label',label);
  display.querySelector('.time-track i').style.width=(Math.min(1,Math.max(0,tick/+display.dataset.ticks))*100)+'%';
  const compact=document.querySelector('.deck-time');if(compact&&compact.textContent!==time.label)compact.textContent=time.label;
}
async function listen(c){
  focused=c.id;playingId=c.id;playingName=c.label;updateAudio('正在準備聲音…');
  // Unlock in the click gesture before any worker or storage awaits.
  await audio.unlock();
  const project=preview(p,c),end=C.length(project),from=c.step===5?Math.max(0,end-2*3840):c.step===3?3*3840:c.step===4&&mode==='excerpt'?4*3840:0,to=c.step===4&&mode==='excerpt'?Math.min(end,12*3840):end;
  await audio.play(playable(project,true),{from,to,loop:c.step<=2});
}
async function listenFull(from=0,to=null){
  if(audio.playing&&from===0&&to===null){stop();return;}
  await audio.unlock();playingId='full';playingName=p.title;const project=song(p);await audio.play(playable(project,false),{from,to:to??C.length(project),loop:false});
}
function notesFor(c){if(c.data.asset)return c.data.asset.notes;if(c.data.rhythm)return c.data.rhythm.hits.map(h=>({startTick:h.tick,durationTicks:120,pitch:60+h.velocity*12}));return C.renderPlan(c.data.project).notes.filter(n=>c.data.project.tracks.find(t=>t.id===n.note.trackId)?.role==='melody').map(n=>n.note);}
function stepper(){
  const nav=el('nav','','steps');nav.setAttribute('aria-label','創作進度');const count=p.choices.filter(Boolean).length;
  STEPS.forEach((s,i)=>{if(i)nav.append(el('span','','step-line'));const b=button('',()=>navigate(i),'step'+(i<count?' done':''));b.append(el('i'),el('span',s.name));b.setAttribute('aria-label','第'+(i+1)+'步：'+s.name);b.disabled=i>count;if(i===p.step)b.setAttribute('aria-current','step');nav.append(b);});if(p.genre){nav.setAttribute('aria-description',genreById(p.genre).scene);const badge=el('span',genreById(p.genre).scene,'genre-badge');nav.append(badge);}return nav;
}
function welcome(){
  const main=el('section','','welcome'),copy=el('div','','welcome-copy');
  const h=el('h1');h.append(document.createTextNode('一點喜歡，'),el('br'));const em=el('em','就能成為一首。');h.append(em);copy.append(h,el('p','不用懂作曲。聽一聽，選喜歡的，讓音樂一步一步長出來。','intro'));
  const actions=el('div','','welcome-actions');actions.append(button('開始我的第一首',()=>start(),'primary'),withIcon(button('先幫我做一首',()=>start(true),'secondary'),'dice'));copy.append(actions);
  const links=el('div','','home-links');if(p)links.append(button(p.step===6?'繼續聽我的作品':'接著上次的旅程',()=>{hash(stepRoute());focused=p.choices[p.step]?.id??null;draw();},'text-button continue'));
  links.append(button('匯入 Lite 作品備份',importBackup,'text-button'));copy.append(links);const art=el('div');art.innerHTML=scene({hero:true,panorama:true,seed:429});main.append(copy,art.firstChild);app.append(main);
}
function drawCard(c){
  const card=el('article','','choice');card.dataset.id=c.id;
  const play=button('',()=>listen(c),'card-audition');play.setAttribute('aria-label','試聽：'+c.label);play.setAttribute('aria-pressed',String(focused===c.id));
  const art=el('div');art.innerHTML=scene({...c,genre:p.genre,notes:notesFor(c),sections:c.data.project?.sections});play.append(art.firstChild);
  const copy=el('div','','card-copy');copy.append(el('h2',c.label),el('p',c.hint));const label=el('span','','card-play');label.innerHTML=icons.play;label.append(document.createTextNode(c.step===4?(mode==='full'?'聽完整故事':'聽故事片段'):c.step===5?'聽最後一段':'點一下，聽聽看'));copy.append(label);play.append(copy);card.append(play);
  const held=p.pins[p.step].some(x=>x.id===c.id),pin=button(held?'留著了':'留著',async()=>{await commit(State.pin(p,c));draw();},'pin');pin.setAttribute('aria-pressed',String(held));pin.setAttribute('aria-label',(held?'取消保留：':'留著：')+c.label);card.append(pin);return card;
}
function deck(finished=false){
  const footer=el('footer','','deck'),progress=el('div','','progress');progress.append(el('i'));footer.append(progress);const row=el('div','','deck-inner');
  row.append(button(finished?'回去換個選擇':'上一步',()=>finished?chooseStep():p.step===0?(stop(),hash('#start'),draw()):navigate(p.step-1),'back'));
  const status=el('div','','audition-status');const statusText=el('span','點一張卡，聽聽看');statusText.id='play-state';statusText.setAttribute('role','status');const stopButton=withIcon(button('',stop,'stop'),'stop');stopButton.setAttribute('aria-label','停止試聽');status.append(stopButton,statusText);row.append(status);
  if(finished){const time=el('span','','deck-time');time.setAttribute('aria-hidden','true');status.append(time);}
  const volume=el('label','音量','volume'),slider=el('input');slider.type='range';slider.min='0';slider.max='1';slider.step='.01';slider.value=audio.volume;slider.setAttribute('aria-label','聆聽音量');slider.oninput=()=>audio.setVolume(+slider.value);volume.append(slider);row.append(volume);
  if(!finished){const secondary=el('div','','deck-secondary');secondary.append(withIcon(button('再抽三個',roll,'pill'),'dice'),button('幫我選',()=>adopt(p.batch[Math.floor(Math.random()*p.batch.length)]),'text-button'));row.append(secondary);const next=button(p.step===5?'完成我的作品':'就用這個，下一步',()=>adopt(),'primary next');next.id='next';next.disabled=!focusedCard();row.append(next);}
  else row.append(button('保存這首作品',async()=>{p.finished=true;await persist();notify('已保存。也可以下載備份，換裝置時帶著走。');},'primary next'));
  footer.append(row);app.append(footer);updateAudio(audio.playing?'播放中':playingName?'已停止':'點一張卡，聽聽看');
}
function wizard(){
  const main=el('section','','wizard');main.append(stepper());const q=el('div','','question');q.append(el('h1',STEPS[p.step].title),el('p',STEPS[p.step].subtitle));main.append(q);
  if(p.step===4){const controls=el('div','','preview-options');for(const [value,label]of [['excerpt','先聽故事片段'],['full','聽完整故事']]){const b=button(label,()=>{stop();mode=value;draw();},'pill');b.setAttribute('aria-pressed',String(mode===value));controls.append(b);}main.append(controls);}
  const cards=el('div','','cards');for(const c of p.batch)cards.append(drawCard(c));main.append(cards);
  const kept=el('div','','kept'),extras=[p.choices[p.step],...p.pins[p.step]].filter((x,i,a)=>x&&!p.batch.some(c=>c.id===x.id)&&a.findIndex(c=>c?.id===x.id)===i);
  for(const c of extras){const b=withIcon(button((p.choices[p.step]?.id===c.id?'原來的選擇：':'留著的卡：')+c.label,()=>listen(c)),'play');b.dataset.choiceId=c.id;b.setAttribute('aria-pressed',String(focused===c.id));kept.append(b);}if(extras.length)main.append(kept);
  main.append(el('p','喜歡的卡，按「留著」再抽。還不知道怎麼選，也可以讓我幫你。','cards-note'));app.append(main);deck();
}
function finish(){
  const project=song(p),main=el('section','','finish');main.append(stepper());const q=el('div','','question');q.append(el('h1','這首，是你的。'));main.append(q);const grid=el('div','','finished-grid');
  const record=el('div','','record'),art=el('div');art.innerHTML=scene({hero:true,genre:p.genre,seed:p.seed,shape:p.choices[0].shape,color:p.choices[0].color,notes:selection(p,2).asset.notes});record.append(art.firstChild);const label=el('div','','record-label');const title=el('h2',p.title);title.id='record-title';label.append(title);record.append(label);grid.append(record);
  const copy=el('div','','finish-copy');const total=playbackTime(0,C.length(project),project.tempoBpm).total;const meta=el('p',`${Math.floor(total/60)} 分 ${total%60} 秒 · ${project.sections.length} 個段落`,'finish-duration');copy.append(meta);
  const play=withIcon(button('從頭聽完整首',()=>listenFull(),'primary coral'),'play');play.id='full-play';const listenActions=el('div','','finish-listen');listenActions.append(play,button('修復主旋律',repairMusic,'secondary'));copy.append(listenActions);
  const clock=el('output','','playback-time');clock.id='playback-time';clock.dataset.ticks=C.length(project);clock.dataset.tempo=project.tempoBpm;clock.setAttribute('role','timer');clock.setAttribute('aria-live','off');copy.append(clock);
  const track=el('span','','time-track');track.setAttribute('aria-hidden','true');track.append(el('i'));clock.append(el('span','00:00','time-elapsed'),track,el('span','','time-total'));
  const timeline=el('div','','storyline');timeline.setAttribute('aria-label','點段落可從這裡試聽');for(const s of C.sections(project)){const b=button(s.title,()=>listenFull(s.startTick,s.endTick));b.title='聽：'+s.title;b.dataset.start=s.startTick;b.dataset.end=s.endTick;timeline.append(b);}copy.append(timeline);
  const name=el('label','替它取個名字','name-label'),input=el('input');input.value=p.title;input.maxLength=80;input.placeholder='例如：今天的浪，剛剛好';input.oninput=()=>{p.title=input.value||'還沒命名的海';document.querySelector('#record-title').textContent=p.title;run(persist);};name.append(input);copy.append(name);
  const downloads=el('div','','download-actions');downloads.append(button('下載這首音樂',exportWav,'primary'),button('下載作品備份',()=>download(JSON.stringify(p,null,2),'.lite.json','application/json'),'secondary'));copy.append(downloads);
  const links=el('div','','finish-links');links.append(button('下載封面',()=>download(poster(p,selection(p,2).asset.notes),'-cover.svg','image/svg+xml'),'text-button'),button('帶到完整版繼續玩',fullTools,'text-button'),button('再做一首',()=>start(),'text-button'));copy.append(links);grid.append(copy);main.append(grid);app.append(main);deck(true);
}
function draw(){
  app.replaceChildren();app.setAttribute('aria-busy','false');
  if(!p||location.hash==='#start'||!location.hash)welcome();else if(p.step<6)wizard();else finish();
  updateAudio(audio.playing?'播放中':'');
  if(drawnRoute!==location.hash){drawnRoute=location.hash;window.scrollTo({top:0,behavior:'instant'});const heading=app.querySelector('h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
}
function download(data,suffix,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=el('a');a.href=url;a.download=(p?.title||'我的音樂').replace(/[\\/:*?"<>|]/g,'-')+suffix;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function exportWav(){
  stop();const controller=new AbortController();let active=true;modal('正在準備你的音樂',host=>{host.append(el('p','正在把每個段落連成 WAV 音檔，請稍等一下。'));host.append(button('取消',()=>{active=false;controller.abort();dialog.close();},'secondary'));});
  const close=()=>{active=false;controller.abort();};dialog.addEventListener('close',close,{once:true});
  try{const out=await renderAudio(song(p),{},controller.signal);if(!active)return;download(wavBytes(out),'.wav','audio/wav');dialog.close();notify('音樂已下載。下次也可以回來換一個選擇。');}
  finally{dialog.removeEventListener('close',close);}
}
async function repairMusic(){stop();await persist();const before=p.id,next=State.repair(p);State.validate(next,schema);await commit(next);draw();notify(next.id===before?'這首的旋律已經配合目前和聲，保留原樣。':'已另存合拍版，原作品也保留。按播放聽聽看。');}
function chooseStep(){modal('想換哪一點？',host=>{host.append(el('p','先聽新的選擇。採用之後，才會另留一個新版本。'));const actions=el('div','','modal-actions');STEPS.slice(0,6).forEach((s,i)=>actions.append(button(s.name,()=>{dialog.close();return navigate(i);},'pill')));host.append(actions);});}
function fullTools(){modal('帶到完整版繼續玩',host=>{
  host.append(el('p','這裡可以下載各部分，匯入完整版繼續創作。完整編排請用 04 專案；Lite 備份保留全部選擇。'));
  const actions=el('div','','modal-actions');for(const [label,data,suffix]of [['01／05 · 我的主題旋律',selection(p,2).asset,'-melody.wild.json'],['05 · 我的另一句',selection(p,3).asset,'-response.wild.json'],['02 · 我的和聲',selection(p,0).asset,'-harmony.wild.json'],['03 · 我的節奏',selection(p,1).rhythm,'.wild-rhythm.json'],['04 · 我的完整編排',song(p),'.collage.json']])actions.append(button(label,()=>download(JSON.stringify(data,null,2),suffix,'application/json'),'pill'));host.append(actions);
});}
function importBackup(){const input=el('input');input.type='file';input.accept='.json';input.onchange=()=>run(async()=>{
  const f=input.files[0];if(!f)return;if(f.size>32*1024*1024)throw Error('備份超過 32 MB');const next=State.parse(await f.text(),schema);await persist();stop();await commit(next);focused=null;dialog.close();hash(stepRoute());draw();notify('已另存匯入的作品，原來的版本仍然保留。');
});input.click();}
async function works(){await persist();const works=await Store.list();modal('我的作品',host=>{
  host.append(el('p','作品存在這個瀏覽器。換裝置前，請下載作品備份。'));
  if(!works.length)host.append(el('p','你的第一首，正在等你開始。'));
  for(const w of works){const row=el('article','','work-row'),info=el('div');info.append(el('h3',w.title),el('p',(w.finished?'已完成':'第 '+(w.step+1)+' 步')+' · '+new Date(w.updatedAt).toLocaleDateString('zh-TW')+(w.parentId?' · 另留的版本':'')));row.append(info,button('繼續',async()=>{State.validate(w,schema);stop();p=State.prepare(structuredClone(w));focused=p.choices[p.step]?.id??null;await persist();dialog.close();hash(stepRoute());draw();},'pill'));host.append(row);}
  const actions=el('div','','modal-actions');actions.append(button('匯入作品備份',importBackup,'secondary'),button('開始新的一首',()=>{dialog.close();return start();},'primary'));if(p)actions.append(button('下載目前備份',()=>download(JSON.stringify(p,null,2),'.lite.json','application/json'),'secondary'));host.append(actions);
});}
document.querySelector('#works').onclick=()=>run(works);
window.addEventListener('hashchange',()=>run(async()=>{
  stop();const match=/^#step\/([1-7])$/.exec(location.hash);if(match&&p){const step=Math.min(+match[1]-1,p.choices.filter(Boolean).length);await commit(State.back(p,step));focused=p.choices[p.step]?.id??null;}draw();
}));
window.addEventListener('pagehide',()=>{stop();});
const waterStates=new WeakMap();
let lastFrame=0;function animate(time){
  if(time-lastFrame>55){lastFrame=time;updatePlaybackTime();const playing=audio.playing,tick=playing?audio.position():0,progress=document.querySelector('.progress i');if(progress)progress.style.width=playing?((tick-audio.start)/(audio.end-audio.start)*100)+'%':'0%';
    if(!reduced.matches){const beat=(tick%960)/960,amount=playing?-Math.sin(beat*Math.PI)*7:0;for(const c of document.querySelectorAll('.choice.selected .rider,.record .rider')){c.style.setProperty('--bounce',amount+'px');c.style.setProperty('--tilt',(playing?Math.sin(beat*Math.PI*2)*5:0)+'deg');}}
    for(const svg of document.querySelectorAll('.sea-art')){
      const active=Boolean(playing&&(svg.closest('.record')||svg.closest('.choice.selected')||playingId==='genre-'+svg.closest('.genre-card')?.dataset.genreId)),idle=time*3840/10000;
      const water=waterStates.get(svg)??{strength:0,tick:idle,offset:0,active:false};
      if(water.active&&!active)water.offset=water.tick-idle;
      const target=reduced.matches?0:active?1:svg.closest('.welcome')?.22:.1;water.strength=reduced.matches?0:water.strength+(target-water.strength)*.22;
      water.tick=active?tick:idle+water.offset;water.active=active;waterStates.set(svg,water);
      const frame=sceneFrame(svg.dataset.theme??'ocean',+svg.dataset.waveWidth,+svg.dataset.waveHeight,+svg.dataset.waveShift,water.tick,water.strength);
      svg.dataset.motion=reduced.matches?'still':active?'music':'drift';
      for(const path of svg.querySelectorAll('.wave-layer')){const d=frame.layers[+path.dataset.layer];if(path.getAttribute('d')!==d)path.setAttribute('d',d);}
      for(const motion of svg.querySelectorAll('.scene-motion')){const transform=frame.transforms?.[motion.dataset.motion];if(transform&&motion.getAttribute('transform')!==transform)motion.setAttribute('transform',transform);}
      const foam=svg.querySelector('.wave-foam');if(foam&&foam.getAttribute('d')!==frame.foam)foam.setAttribute('d',frame.foam);
    }
    for(const b of document.querySelectorAll('.storyline button'))b.setAttribute('aria-current',String(playing&&tick>=+b.dataset.start&&tick<+b.dataset.end));
  }requestAnimationFrame(animate);
}requestAnimationFrame(animate);
async function boot(){
  const response=await fetch(new URL('./core/contracts/wmf-melody-v0.1.schema.json',import.meta.url));if(!response.ok)throw Error('音樂資料規格未載入，請重新整理');schema=await response.json();
  const all=await Store.list();let last;try{last=localStorage.getItem('wild-composer-lite-last');}catch{}
  const selected=all.find(w=>w.id===last)??all[0];if(selected){State.validate(selected,schema);p=State.prepare(selected);}
  saved.textContent=p?'已載入作品':'只要選喜歡的';const match=/^#step\/([1-7])$/.exec(location.hash);if(p&&match)p=State.back(p,Math.min(+match[1]-1,p.choices.filter(Boolean).length));else if(!p&&match)history.replaceState(null,'','#start');
  focused=p?.choices[p.step]?.id??null;draw();
}
run(async()=>{try{await boot();}catch(e){app.replaceChildren(el('p',e.message,'loading error'),button('重新載入',()=>location.reload(),'primary'));saved.textContent='載入未完成';}});
