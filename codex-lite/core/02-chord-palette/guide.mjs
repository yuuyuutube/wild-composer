import {clone,blank,uid} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
import {compose,validateProject} from './harmony.mjs?v=1.3.2-6114aaafbe80';
import {importWild,validateAsset} from '../src/validation.mjs?v=1.3.2-6114aaafbe80';
import {stepNames,routes,sections,beginGuide,prepare,selectOption,restOption,projectWithOption,acceptOption,nextStep,backStep,editSection,reroll,validateGuide,finishedProject} from './guide-model.mjs?v=1.3.2-6114aaafbe80';

// The guided surface owns a separate draft. Only the final bridge can adopt it into the studio.
export function installGuide({schema,getProject,preview,stop,pauseStudio,readDraft,writeDraft,adopt,openExport,download,art,blueprint}){
 const dialog=document.getElementById('guide-dialog'),body=document.getElementById('guide-body'),status=document.getElementById('guide-status'),title=document.getElementById('guide-heading'),saveLabel=document.getElementById('guide-save-state');
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let guide=null,saved=null,memoryDraft=null,openingProject,sourceChoice='demo',sourceConfirm=false,busy=false,saveTimer,queue=Promise.resolve(),playing=false,previewToken=0,listen='ensemble';
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 function fail(e){status.textContent=e.message||String(e);status.classList.add('is-error');}
 function action(fn){return async(...args)=>{if(busy)return;status.textContent='';status.classList.remove('is-error');try{await fn(...args);}catch(e){if(e.name!=='AbortError')fail(e);}};}
 function btn(label,fn,cls=''){const b=el('button',cls,label);b.type='button';b.addEventListener('click',action(fn));return b;}
 function halt(){++previewToken;stop();playing=false;const b=dialog.querySelector('#guide-stop');if(b)b.textContent='停止試聽';}
 function persist({immediate=false}={}){if(!guide)return;clearTimeout(saveTimer);saveLabel.textContent='正在保存引導進度…';const state=clone(guide);memoryDraft=state;const save=()=>{queue=queue.catch(()=>{}).then(async()=>{validateGuide(state,schema);await writeDraft(state);saved=state;saveLabel.textContent='引導進度已存於本機';}).catch(e=>{saveLabel.textContent='進度未保存，請下載引導備份';fail(e);});return queue;};if(immediate)return save();saveTimer=setTimeout(save,200);}
 function update(next,{focus=false}={}){halt();guide=next;persist();render(focus);}
 function heading(text,hint){title.textContent=text;body.append(el('p','guide-lead',hint));}
 function timeline({editable=true,review=false}={}){if(!guide)return;const strip=el('div','guide-strip');strip.setAttribute('aria-label','這段音樂的顏色');sections(guide.project.source.lengthTicks).forEach((s,i)=>{const r=guide.project.regions.find(r=>r.startTick===s.startTick),b=btn('',()=>{update(editSection(guide,i,{returnToReview:review}),{focus:true});});b.style.setProperty('--guide-color',/^#[0-9a-f]{6}$/i.test(r?.color??'')?r.color:'#ebe8de');b.innerHTML=`<small>第 ${i+1} 段</small>${r?art(r.pitches,r.color):'<span class="guide-empty">還有空間</span>'}<strong>${esc(r?.name??'尚未選色')}</strong>`;b.disabled=!editable;b.setAttribute('aria-label',`修改第 ${i+1} 段：${r?.name??'尚未選色'}`);b.setAttribute('aria-pressed',String((guide.step===2||guide.step===3)&&i===guide.slot));strip.append(b);});body.append(strip);}
 async function audition(p,{from=0,to=p.source.lengthTicks,mode=listen}={}){const token=++previewToken;stop();playing=false;const asset=compose(p,{listen:mode,includeGroove:mode!=='harmony'});validateAsset(asset,schema);status.classList.remove('is-error');status.textContent='正在準備試聽…';await preview(asset,{from,to,loop:dialog.querySelector('#guide-loop')?.checked??false});if(token!==previewToken)return;playing=true;status.textContent='正在試聽；喜歡才留下。';}
 function player(){const player=el('div','guide-player');player.append(btn('聽目前整段',()=>audition(guide.project),'guide-play'),btn('停止試聽',halt));player.lastChild.id='guide-stop';const label=el('label','check');label.innerHTML='<input id="guide-loop" type="checkbox">循環試聽';player.append(label);body.append(player);}
 function optionArt(option,i){if(option.regions){if(option.regions.length===1)return art(option.regions[0].pitches,option.regions[0].color);return '<div class="guide-story-art">'+option.regions.map(r=>art(r.pitches,r.color)).join('')+'</div>';}return `<svg viewBox="0 0 160 90" aria-hidden="true"><path d="M10 67H150" stroke="#a4b49d" stroke-dasharray="3 6"/>${Array.from({length:option.key==='off'?1:8},(_,n)=>`<circle cx="${option.key==='off'?80:15+n*18}" cy="${option.key==='off'?45:30+(n+i)%3*12}" r="${option.key==='off'?15:n%2?5:8}" fill="${['#b7c8b8','#c69b7c','#a4b6c9'][i]}"/>`).join('')}</svg>`;}
 function options(){const grid=el('div','guide-options');for(const [i,o]of guide.options.filter(o=>o.key!=='rest').entries()){
  const card=el('article','guide-option'+(guide.pending===o.key?' chosen':'')),h=el('h3',null,o.label),description=el('p',null,o.hint),picture=el('div','guide-option-art');picture.innerHTML=optionArt(o,i);card.append(picture,h,description);const controls=el('div','row');
  controls.append(btn('聽聽看',async()=>{const p=projectWithOption(guide,o.key);if(guide.step===2&&guide.route==='guided'||guide.step===3){const s=sections(p.source.lengthTicks)[guide.slot];await audition(p,{from:Math.max(0,s.startTick-s.durationTicks),to:Math.min(p.source.lengthTicks,s.startTick+s.durationTicks*2)});}else await audition(p);}));
  const choose=btn(guide.pending===o.key?'已選這個':'我喜歡這個',()=>{guide=selectOption(guide,o.key);persist();render(false);document.getElementById('guide-next')?.focus({preventScroll:true});},guide.pending===o.key?'guide-selected':'');choose.setAttribute('aria-pressed',String(guide.pending===o.key));controls.append(choose);card.append(controls);grid.append(card);
 }body.append(grid);}
 function sourceStep(){
  heading('今天，從哪裡開始？','先選一個起點就好。這次會另做一件作品，你原本的作品會保留。');
  const list=el('div','guide-sources');for(const [id,label,hint]of [['demo','用一段原創旋律練習','第一次可以從這裡開始，直接聽和聲怎麼改變故事。'],['current','用目前的原旋律',`以「${openingProject.title}」為起點，另外配一套和聲。`],['blank','只從和聲開始','沒有旋律也沒關係，先選自己想反覆聽的聲音。']]){
   if(id==='current'&&!openingProject.source.notes.length)continue;
   const b=btn('',()=>{sourceChoice=id;sourceConfirm=false;if(guide){guide.sourceChoice=id;persist();}render(false);},'guide-source');b.innerHTML=`${art(id==='blank'?[]:id==='demo'?[60,64,67,62]:[48,55,62],['#b7c8b8','#c69b7c','#d4d3c0'][['demo','current','blank'].indexOf(id)])}<span><strong>${esc(label)}</strong><small>${esc(hint)}</small></span>`;b.setAttribute('aria-pressed',String(sourceChoice===id));list.append(b);
  }body.append(list);
  const importRow=el('div','guide-import');importRow.append(btn('帶入我在 01 畫的旋律',()=>fileInput.click()));if(sourceChoice==='import')importRow.append(el('span',null,'已選：'+guide.importedSource.title));body.append(importRow);
  if(sourceConfirm)body.append(el('p','guide-notice','換起點會重新選本次引導的和聲。原工作室作品仍保留；要留下這份引導，請先下載備份。'));
  if(guide.project.regions.length)body.append(el('p','guide-note','上一步只改觀看位置，不會抹掉你已留下的顏色。'));
 }
 async function startSource(){
  if(guide.sourceReady&&sourceChoice===guide.sourceChoiceApplied){update(prepare({...guide,step:2}),{focus:true});return;}
  if(guide.project.regions.length&&!sourceConfirm){sourceConfirm=true;render(false);return;}
  busy=true;render(false);let source;
  try{if(sourceChoice==='demo')source=importWild(await fetch('../fixtures/melody-reference.wild.json').then(r=>{if(!r.ok)throw Error('示範暫時無法載入，請選其他起點');return r.text();}),schema);else if(sourceChoice==='blank')source=blank('尚未放入旋律');else if(sourceChoice==='import')source=clone(guide.importedSource);else source=clone(openingProject.source);
   const next=beginGuide(guide.route,source,{seed:guide.seed,title:'我的一段音樂'});next.sourceChoice=sourceChoice;next.sourceChoiceApplied=sourceChoice;next.sourceReady=true;if(sourceChoice==='import')next.importedSource=source;next.step=2;guide=prepare(next);persist();
  }finally{busy=false;render(true);}
 }
 const fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='.json,application/json';fileInput.hidden=true;dialog.append(fileInput);fileInput.addEventListener('change',action(async()=>{const file=fileInput.files[0];try{if(!file)return;if(file.size>25*1024*1024)throw Error('檔案過大，請選擇 25 MiB 內的引導備份或 10 MiB 內 WMF');const text=await file.text();let data;try{data=JSON.parse(text);}catch{throw Error('檔案不是有效的 JSON；你的進度還在');}
  if(data.format==='codex-harmony-guide'){validateGuide(data,schema);guide=clone(data);guide.project.id=uid('harmony-guide-import');if(guide.done){guide.done=false;guide.step=6;}sourceChoice=guide.sourceChoice??'current';persist();render(true);return;}
  if(!guide)throw Error('先選一條創作路線，就能帶入旋律；這裡也可以直接匯入引導備份。');const source=importWild(text,schema);guide.importedSource=source;guide.sourceChoice='import';sourceChoice='import';sourceConfirm=false;persist();render(false);status.textContent=`已讀取「${source.title}」；按下一步開始。`;
 }finally{fileInput.value='';}}));
 function routesPage(){heading('帶我完成一段音樂','今天只需要選一條路。每次聽幾個選項，把你喜歡的留下。');
  if(saved&&!saved.done){const resume=btn(`繼續上次：${routes[saved.route].name} · 第 ${saved.step} 步`,()=>{guide=clone(saved);sourceChoice=guide.sourceChoice??'current';render(true);},'guide-resume');body.append(resume,el('p','guide-note','繼續會回到上次的聲音與選擇，不會重新抽掉它們。'));}
  const modern=el('div','guide-route-list');for(const [path,name]of blueprint?.paths??[])modern.append(btn(name,()=>blueprint.mountWizard(path,{body,title,status,nav:document.getElementById('guide-navigation'),progress:document.getElementById('guide-progress'),routeLabel:document.getElementById('guide-route-label'),saveLabel,close}),'guide-route'));body.append(modern);const legacy=el('details'),summary=el('summary',null,'原有逐格／三段引導（獨立草稿）');legacy.append(summary);body.append(legacy);const list=el('div','guide-route-list');for(const [route,meta]of Object.entries(routes)){const b=btn('',()=>{if(saved&&!saved.done){showRestart(route);return;}startRoute(route);},'guide-route');b.innerHTML=`${route==='guided'?'<svg viewBox="0 0 240 110" aria-hidden="true"><path d="M22 74Q73 17 113 56t103-27" fill="none" stroke="#7e9d82" stroke-width="2"/><g fill="#b7c8b8"><circle cx="28" cy="69" r="16"/><circle cx="88" cy="39" r="14"/><circle cx="148" cy="64" r="14"/><circle cx="208" cy="33" r="14"/></g></svg>':'<svg viewBox="0 0 240 110" aria-hidden="true"><g stroke="#f8f6f0" stroke-width="3"><rect x="18" y="21" width="61" height="70" rx="9" fill="#b7c8b8"/><rect x="90" y="10" width="61" height="81" rx="9" fill="#c69b7c"/><rect x="162" y="29" width="61" height="62" rx="9" fill="#a4b6c9"/></g></svg>'}<strong>${meta.name}</strong><span>${meta.hint}</span><small>${route==='guided'?'一個顏色 → 接下一段 → 找到律動':'三段比較 → 改一小段 → 找到律動'}</small>`;list.append(b);}legacy.append(list);body.append(btn('匯入之前下載的引導備份',()=>fileInput.click(),'guide-link'));
 }
 function startRoute(route){guide=beginGuide(route,openingProject.source);sourceChoice=openingProject.source.notes.length?'current':'demo';guide.sourceChoice=sourceChoice;sourceConfirm=false;persist();render(true);}
 function showRestart(route){body.replaceChildren();heading('想重新開始這條路線嗎？','上次的引導草稿還沒完成。你可以先下載，再開始另一條路。工作室裡的作品不受影響。');const row=el('div','row wrap');row.append(btn('先下載上次引導',()=>download('我的引導進度.guide.json',JSON.stringify(saved,null,2))),btn('開始新的引導',()=>startRoute(route),'dark'),btn('繼續上次的引導',()=>{guide=clone(saved);sourceChoice=guide.sourceChoice??'current';render(true);}));body.append(row);document.getElementById('guide-navigation').replaceChildren();}
 function selectedHint(){if(guide.pending){const selected=guide.options.find(o=>o.key===guide.pending);body.append(el('p','guide-selection',`目前選擇：${selected?.label??'留白'}。按下一步才留下。`));}}
 function review(done=false){
  heading(done?'這段音樂，是你做的。':'從頭聽一次，喜歡就留下。',done?'作品已另存到作品櫃。你可以繼續自由玩，也可以把檔案帶走。':'不用檢查對不對，只問自己：這段音樂，我想再聽一次嗎？');
  timeline({editable:!done,review:true});player();
  const modes=el('div','guide-listen-modes row');for(const [id,label]of [['ensemble','旋律＋和聲'],['melody','原旋律'],['harmony','只聽和聲']]){const b=btn(label,async()=>{listen=id;for(const item of modes.children)item.setAttribute('aria-pressed',String(item===b));await audition(guide.project,{mode:id});});b.setAttribute('aria-pressed',String(id===listen));modes.append(b);}body.append(modes);
  if(!done){const edits=el('div','guide-review-edits');edits.append(el('span',null,'還想改一點？點上面的顏色改一段，或：'),btn('換一種發聲方式',()=>update(prepare({...guide,step:4,returnToReview:true}),{focus:true})),btn('換個節奏',()=>update(prepare({...guide,step:5,returnToReview:true}),{focus:true})));body.append(edits);const label=el('label','guide-name','給它一個名字');const input=document.createElement('input');input.id='guide-title';input.maxLength=160;input.value=guide.project.title;input.addEventListener('input',()=>{guide.project.title=input.value.trim()||'我的一段音樂';persist();});label.append(input);body.append(label);}
  else{const row=el('div','guide-done-actions row wrap');row.append(btn('進自由工作室繼續玩',close,'dark'),btn('下載作品／聲音檔',async()=>{await close();await openExport();}),btn('試試另一條創作路線',()=>{guide=null;saved=null;openingProject=clone(getProject());render(true);}));body.append(row);}
 }
 function render(focus=false){
  dialog.setAttribute('aria-busy',String(busy));body.replaceChildren();const nav=document.getElementById('guide-navigation');nav.replaceChildren();document.getElementById('guide-progress').replaceChildren();
  if(!guide){document.getElementById('guide-route-label').textContent='引導創作';routesPage();return;}
  if(guide.done){review(true);return;}
  const progress=document.getElementById('guide-progress');stepNames.forEach((name,i)=>{const item=el('li',i+1===guide.step?'current':i+1<guide.step?'visited':'',`${i+1} ${name}`);if(i+1===guide.step)item.setAttribute('aria-current','step');progress.append(item);});
  document.getElementById('guide-route-label').textContent=routes[guide.route].name;
  if(guide.step===1)sourceStep();
  if(guide.step===2){heading(guide.route==='guided'?'先找到第一個喜歡的聲音。':'先聽三段，哪個故事讓你想停留？',guide.route==='guided'?'不用知道它叫什麼。輪流聽聽看，再把喜歡的留下。':'同一段旋律、相同音色與速度，只改變和聲。先選一段，再一起修改。');if(guide.route==='guided')timeline({editable:false});options();selectedHint();}
  if(guide.step===3){const count=sections(guide.project.source.lengthTicks).length;heading(guide.route==='guided'?`第 ${guide.slot+1} 段，想往哪裡走？`:'選一小段，讓它更像你。',guide.route==='guided'?`已走到 ${guide.slot+1} / ${count} 段。試聽會連同前後一起聽；其他已留下的顏色不會跟著改。`:'先點一段顏色，再比較兩種改法。現在就喜歡，也可以保留原樣往下走。');timeline();options();const rest=btn(guide.pending==='rest'?'已選：這裡先留白':'這裡先留白',()=>{guide=restOption(guide);persist();render(false);},'guide-link');rest.setAttribute('aria-pressed',String(guide.pending==='rest'));body.append(rest);if(guide.route==='remix')body.append(btn('留下這一段，再挑別段',()=>update(prepare(acceptOption(guide)),{focus:false}),'guide-link'));selectedHint();}
  if(guide.step===4){heading('讓這些顏色，怎麼流動？','聲音的高度保留，只換它們出現的方式。聽完整段，再選自己想要的動作。');timeline({editable:false});options();selectedHint();}
  if(guide.step===5){heading('要不要有個節奏陪著它？','這一步可以保持安靜。選鼓點不會改你的旋律、和聲或速度。');options();selectedHint();}
  if(guide.step===6)review();
  if(guide.step>=2&&guide.step<=5){const row=el('div','guide-secondary row wrap');row.append(btn('聽目前整段',()=>audition(guide.project)),btn('停止試聽',halt));if(guide.step<=3)row.append(btn('再換一組',()=>update(reroll(guide))));body.append(row);}
  const back=btn('← 上一步',()=>update(backStep(guide),{focus:true}));back.disabled=guide.step===1;nav.append(back);
  if(guide.project.regions.length)nav.append(btn('帶著目前成果進工作室',()=>finish(true),'guide-link guide-carry'));
  const nextLabel=guide.step===1?(busy?'準備起點中…':sourceConfirm?'換起點，重新開始':'從這裡開始 →'):guide.step===6?'保存這件作品':guide.returnToReview?'留下修改，回去聽整段':guide.route==='guided'&&guide.step===2?'留下，接下一段 →':guide.route==='guided'&&guide.step===3&&guide.slot<sections(guide.project.source.lengthTicks).length-1?'留下，接下一段 →':'留下，下一步 →';
  const next=btn(nextLabel,()=>guide.step===1?startSource():guide.step===6?finish(false):update(nextStep(guide),{focus:true}),'dark guide-next');next.id='guide-next';next.disabled=busy||guide.step>1&&guide.step<6&&!guide.pending;nav.append(next);
  nav.querySelectorAll('button').forEach(b=>{if(busy)b.disabled=true;});dialog.setAttribute('aria-busy',String(busy));if(focus){dialog.querySelector('.guide-scroll').scrollTop=0;title.tabIndex=-1;title.focus({preventScroll:true});}
 }
 async function finish(carry){
  const selected=guide.pending&&guide.step>=2&&guide.step<=5?acceptOption(guide):guide;const p=finishedProject(selected,guide.project.title);validateProject(p,schema);busy=true;render(false);status.textContent='正在另存作品…';
  try{const accepted=await adopt(p);guide.project=clone(accepted??p);guide.done=true;guide.step=6;guide.options=[];guide.pending=null;halt();status.textContent='已另存到作品櫃，原作品也保留。';persist({immediate:true});if(carry)await close();else render(true);}
  finally{busy=false;if(dialog.open)render(false);}
 }
 async function close(){if(location.hash==='#guide')history.replaceState(null,'',location.pathname+location.search);halt();clearTimeout(saveTimer);if(guide)await persist({immediate:true});dialog.close();}
 async function open(){if(dialog.open)return;if(location.hash!=='#guide')history.replaceState(null,'',location.pathname+location.search+'#guide');pauseStudio();stop();openingProject=clone(getProject());guide=null;sourceConfirm=false;listen='ensemble';status.textContent='';saveLabel.textContent='新旅程與工作室共用作品；原有路線亦保留';saved=memoryDraft;
  try{const draft=await readDraft();if(draft&&!saved){validateGuide(draft,schema);saved=draft;}}catch(e){fail(e);}render();dialog.showModal();title.tabIndex=-1;title.focus();}
 document.getElementById('guide-close').addEventListener('click',action(close));document.getElementById('guide-backup').addEventListener('click',action(()=>{if(blueprint?.wizardActive())return blueprint.backupWizard();if(!guide&&!saved)throw Error('先選一條路線，就能保存引導備份');const snapshot=guide??saved;validateGuide(snapshot,schema);download('我的引導進度.guide.json',JSON.stringify(snapshot,null,2));}));
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close();});dialog.addEventListener('close',()=>{halt();blueprint?.closeWizard();});dialog.addEventListener('keydown',e=>{if(e.key==='Escape'&&busy)e.preventDefault();if(e.key===' '&&!e.target.closest('button,input,textarea,summary,a')){e.preventDefault();if(playing)halt();else if(guide)action(()=>audition(guide.project))();}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open){halt();persist({immediate:true});}});
 return {open,onAudioState(state){if(!dialog.open)return;if(state==='播放結束'){playing=false;status.textContent='試聽結束了。喜歡的話，再把它留下。';}}};
}
