import {rhythmFromGroove} from '../src/rhythm/adapters.mjs?v=1.3.2-6114aaafbe80';
import {installGardenBridge} from '../src/garden/bridge-ui.mjs?v=1.3.2-6114aaafbe80';
import {installRhythmBridge} from '../src/rhythm/bridge-ui.mjs?v=1.3.2-6114aaafbe80';
import {installCurator} from '../src/library/curator.mjs?v=1.3.2-6114aaafbe80';
import {adoptHarmonyEntry} from '../src/library/adopt.mjs?v=1.3.2-6114aaafbe80';
import {entryAsset,entryProject} from '../src/library/catalog.mjs?v=1.3.2-6114aaafbe80';
import {installCollageLink} from '../src/collage-link.mjs?v=1.3.2-6114aaafbe80';
import {installQuickDice} from '../src/quick-dice-ui.mjs?v=1.3.2-6114aaafbe80';
import {capturePatch} from './blueprints.mjs?v=1.3.2-6114aaafbe80';
import {selectedAsset} from '../src/asset-range.mjs?v=1.3.2-6114aaafbe80';
import {installBlueprint,COLLECTION_KEY,WIZARD_KEY} from './blueprint-ui.mjs?v=1.3.2-6114aaafbe80';
import {receiveAsset} from '../src/exchange.mjs?v=1.3.2-6114aaafbe80';
import {rebaseWizardState,assertLocks} from './blueprint-model.mjs?v=1.3.2-6114aaafbe80';
import {clone,uid,History,clamp,allPresets as presets} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
import {AudioEngine,renderAsync,wavBytes} from '../src/audio.mjs?v=1.3.2-6114aaafbe80';
import {allGrooves as grooves} from '../src/groove.mjs?v=1.3.2-6114aaafbe80';
import {importWild,validateAsset,exportWild} from '../src/validation.mjs?v=1.3.2-6114aaafbe80';
import {midiBytes,midiLoss} from '../src/midi.mjs?v=1.3.2-6114aaafbe80';
import {allSwatches as swatches,groups,featured,allPerformances as performances,defaults,newProject,materialize,regionFromSwatch,compose,replaceRegions,moveRegion,blend,candidates,sketchNames,sketch,fingerprint,validateProject} from './harmony.mjs?v=1.3.2-6114aaafbe80';
import {openHarmonyStore,stored,validateSwatch} from './storage.mjs?v=1.3.2-6114aaafbe80';
import {installGuide} from './guide.mjs?v=1.3.2-6114aaafbe80';
import {GUIDE_KEY} from './guide-model.mjs?v=1.3.2-6114aaafbe80';
let guideController,blueprintController;
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const schema=await fetch('../contracts/wmf-melody-v0.1.schema.json').then(r=>r.json());
let draftSeed=137;
let project=newProject(),history=new History(),db,privateSwatches=[],category='精選',search='',working,revision,range={start:0,duration:3840},suggestions=[],sketchDraft=null,bSwatch=swatches[5],selectedSwatch=swatches[0],listen='ensemble',saveTimer,toastTimer,modalResolve,renderController;
const mainAudio=new AudioEngine(s=>{$('audio-state').textContent=s;updatePlayback();}),previewAudio=new AudioEngine(s=>{$('audio-state').textContent=s==='播放中'?'正在試聽；正式作品尚未改動':s;guideController?.onAudioState(s);});
mainAudio.setVolume(.75);previewAudio.setVolume(.75);
function toast(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3800);}
function guard(fn){return async(...args)=>{try{return await fn(...args);}catch(e){if(e.name!=='AbortError'){toast(e.message||String(e));$('audio-state').textContent=e.message||String(e);}}};}
const on=(id,fn,event='click')=>$(id).addEventListener(event,guard(fn));
function button(text,fn,cls=''){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls;b.addEventListener('click',guard(fn));return b;}
function svg(inner,view='0 0 120 64'){return `<svg viewBox="${view}" aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;}
function color(c){return /^#[0-9a-f]{6}$/i.test(c)?c:'#b8c7bb';}
function art(pitches,c='#acbca6',wide=false){c=color(c);const lo=36,hi=90;return svg(`<path d="M13 42C1 18 37 1 57 13s41-8 50 13-9 33-39 30S23 64 13 42" fill="${c}" opacity=".75"/>`+(pitches.length?pitches.map((p,i)=>{const x=16+i*88/Math.max(1,pitches.length-1),y=50-clamp((p-lo)/(hi-lo),0,1)*37;return `<path d="M${x} 53V${y}" stroke="#40584c" stroke-width="1"/><circle cx="${x}" cy="${y}" r="${wide?3:3.7}" fill="#40584c"/>`;}).join(''):'<path d="M43 33h34" stroke="#7d8a76" stroke-width="1.5" stroke-dasharray="3 5"/>'));}
function choiceArt(kind,i=0){if(kind==='spread')return art([48,52+(i?12:0),55+(i===2?24:0)],'#b8c9b4');if(kind==='density')return art([48,55,60,64,67].slice(0,i+2),'#d5b894');if(kind==='mode')return svg(i===0?'<path d="M20 56V26L60 5l40 21v30ZM20 26h80M60 5v51" stroke="#718871" stroke-width="3"/>':i===1?'<path d="M13 48 34 20l16 25L72 7l34 40M15 56h91" stroke="#b77b65" stroke-width="3"/>':'<circle cx="60" cy="31" r="19" stroke="#899ab6" stroke-width="2"/><ellipse cx="60" cy="31" rx="49" ry="11" transform="rotate(-20 60 31)" stroke="#899ab6" stroke-width="2"/>');return svg(Array.from({length:kind==='groove'?8:5},(_,n)=>{const x=10+n*(kind==='groove'?14:23),y=kind==='performance'&&i===1?48-n*8:20+(n+i)%3*10;return `<path d="M${x} 53V${y}" stroke="#65816d" stroke-width="3"/><circle cx="${x}" cy="${y}" r="4" fill="${n%2?'#c89578':'#65816d'}"/>`;}).join(''));}
function illustrated(host,items,value,fn,kind){$(host).replaceChildren(...items.map(([id,name],i)=>{const b=button('',()=>fn(id));b.innerHTML=choiceArt(kind,i)+`<span>${esc(name)}</span>`;b.setAttribute('aria-pressed',String(id===value));return b;}));}
function dialog(title,body,{confirm=true,ok='確定',setup}={}){
 if($('modal').open){$('modal').close('cancel');modalResolve?.(false);}
 $('modal-title').textContent=title;$('modal-body').innerHTML=body;$('modal-actions').hidden=!confirm;$('modal-actions').lastElementChild.textContent=ok;
 setup?.($('modal-body'));$('modal').showModal();
 return new Promise(resolve=>{modalResolve=resolve;});
}
$('modal').addEventListener('close',()=>{modalResolve?.($('modal').returnValue==='ok');modalResolve=null;});
function ask(title,body,ok='確定'){return dialog(title,`<p>${esc(body)}</p>`,{ok});}
function selectedRegion(){return project.regions.find(r=>range.start>=r.startTick&&range.start<r.startTick+r.durationTicks);}
function normalizeRange(){range.start=clamp(Math.round(range.start),0,project.source.lengthTicks-1);range.duration=clamp(Math.round(range.duration),1,project.source.lengthTicks-range.start);}
function workFrom(r){working=clone(r);revision=fingerprint(project);renderMixer();}
function resetWork(){const r=selectedRegion();workFrom(r??regionFromSwatch(selectedSwatch,range.start,range.duration));}
function editRange(start,duration){const w=clone(working);range={start,duration};normalizeRange();project.selectedTick=range.start;working=moveRegion(w,range.start,range.duration);revision=fingerprint(project);renderCanvas();renderMixer();}
function select(start,duration){range={start,duration};normalizeRange();project.selectedTick=range.start;resetWork();renderCanvas();if(mainAudio.playing)startPlayback(range.start);}
function persist(){clearTimeout(saveTimer);$('save-state').textContent='尚待自動保存';saveTimer=setTimeout(()=>saveSession(),300);}
async function saveSession(){if(!db)return;$('save-state').textContent='保存中…';try{await stored(db,'projects','readwrite',s=>s.put({key:'_session',updated:Date.now(),asset:project}));$('save-state').textContent='已自動保存於這部裝置';}catch(e){$('save-state').textContent='儲存失敗，請下載專案備份';toast('本機儲存失敗：'+e.message);}}
function commit(next,{keepWork=false}={}){if(next.blueprint?.version===1)next.regions=next.regions.map(capturePatch);validateProject(next,schema);if(next.id===project.id)assertLocks(project,next);const changedWork=next.id!==project.id;history.push({project,range});project=next;if(changedWork)range={start:0,duration:Math.min(3840,next.source.lengthTicks)};normalizeRange();stopPreview();if(mainAudio.playing)mainAudio.stop();$('audio-state').textContent='已更新作品，按播放聽聽';persist();render();if(!keepWork)resetWork();}
function draftValid(rev=revision){if(rev!==fingerprint(project))throw Error('作品或設定已改變，請重新選色／產生候選，再試聽採用。');}
function currentDraft(){draftValid();return clone(working);}
async function accept(rs,rev=revision){draftValid(rev);const occupied=project.regions.filter(old=>rs.some(r=>old.id!==r.id&&old.startTick<r.startTick+r.durationTicks&&old.startTick+old.durationTicks>r.startTick));if(occupied.length&&!await ask('替換這段顏色？',`這次會替換 ${occupied.map(r=>r.name).join('、')}。其餘色格保留，可復原。`,'替換'))return;draftValid(rev);commit(replaceRegions(project,rs));toast('已留下這個聲音，可繼續逐格修改');}
function updateDraft(fn){if(revision!==fingerprint(project)){toast('作品已變更，重新讀取目前色格');resetWork();return;}const next=clone(working);fn(next);if(next.pitches.length>24)throw Error('每格最多 24 個上方聲音');if(next.pitches.some(p=>!Number.isFinite(p)||p<0||p>127))throw Error('音高範圍為 0–127');working={...next,...materialize(next)};renderMixer();}
async function preview(rs,{solo=false,around=false}={}){
 const p=replaceRegions(project,rs);const a=compose(p,{harmonyOnly:solo,includeGroove:!solo});validateAsset(a,schema);
 const start=Math.min(...rs.map(r=>r.startTick)),end=Math.max(...rs.map(r=>r.startTick+r.durationTicks));
 const lo=around?Math.max(0,start-3840):start,hi=around?Math.min(p.source.lengthTicks,end+3840):end;
 return playPreviewAsset(a,lo,hi);
}
async function playPreviewAsset(a,lo=0,hi=a.lengthTicks,{loop=$('preview-loop').checked}={}){
 await mainAudio.unlock();if(mainAudio.playing){mainAudio.pause();toast('正式播放已暫停，正在對照試聽');}
 previewAudio.ctx=mainAudio.ctx;previewAudio.master=mainAudio.master;previewAudio.metro=false;
 await previewAudio.play(a,{from:lo,to:hi,loop});
}
function stopPreview(){previewAudio.stop();mainAudio.endPreview();}
async function chooseSwatch(w,{audition=true}={}){
 selectedSwatch=w;let r=regionFromSwatch(w,range.start,range.duration);
 if(w.name==='回家'){
  const cs=candidates(project,range.start,range.duration),anchor=Math.min(...cs[0].region.pitches);r=regionFromSwatch({...w,intervals:project.source.assistance?.scaleIntervals?.includes(3)?[0,3,7,10]:[0,4,7,9]},range.start,range.duration,{},anchor);
 }
 workFrom(r);renderSwatches();if(audition)await preview([r],{solo:true});
}
function allSwatches(){return [...swatches,...privateSwatches.map(w=>({...w,group:'私人收藏',hint:w.tags||'你收藏的實際和聲'}))];}
function renderSwatches(){
 $('swatch-count').textContent=`${swatches.length}＋${privateSwatches.length}`;
 $('categories').replaceChildren(...groups.map(g=>{const b=button(g,()=>{category=g;renderSwatches();});b.setAttribute('aria-pressed',String(g===category));return b;}));
 const ws=allSwatches().filter(w=>(search?`${w.name} ${w.hint} ${w.tags??''}`.includes(search):category==='精選'?featured.includes(swatches.indexOf(w)):w.group===category));
 $('swatches').replaceChildren(...ws.map(w=>{const b=button('',()=>chooseSwatch(w),'swatch');b.innerHTML=art(w.fixedPitches??w.intervals.map(x=>48+x),w.color)+`<strong>${esc(w.name)}</strong><small>${esc(w.hint)}</small>`;b.setAttribute('aria-label','試聽色票 '+w.name);b.setAttribute('aria-pressed',String(w.id===selectedSwatch.id));return b;}));
 if(!ws.length)$('swatches').innerHTML='<p class="empty">這裡還沒有顏色。收藏一個自己的聲音，或試試別的分類。</p>';
}
function renderCanvas(){
 const a=project.source,len=a.lengthTicks;$('title').value=project.title;$('tempo').value=a.tempoBpm;
 $('source-info').textContent=a.notes.length?`原旋律 · ${a.title} · ${a.notes.length} 個聲音（鎖定保留）`:'還沒有旋律也可以開始；先從一個顏色玩起。';
 $('melody').innerHTML=svg(a.notes.map(n=>{const x=n.startTick/len*1000,y=48-clamp((n.pitch-36)/60,0,1)*40,w=n.durationTicks/len*1000;return n.pitchCurve?`<polyline points="${n.pitchCurve.map(c=>`${x+c.tickOffset/len*1000},${y-c.semitones/60*40}`).join(' ')}" stroke="#9ba793" stroke-width="2"/>`:`<path d="M${x} ${y}h${Math.max(2,w)}" stroke="#9ba793" stroke-width="2"/>`;}).join(''),'0 0 1000 55');
 const nodes=[];for(let t=0;t<len;t+=3840){const marker=document.createElement('span');marker.className='tick';marker.style.left=`${t/len*100+.5}%`;marker.textContent=String(Math.floor(t/3840)+1);nodes.push(marker);}
 const intervals=[];let cursor=0;for(const r of [...project.regions].sort((a,b)=>a.startTick-b.startTick)){if(r.startTick>cursor)for(let t=cursor;t<r.startTick;t+=3840)intervals.push({startTick:t,durationTicks:Math.min(3840,r.startTick-t)});intervals.push(r);cursor=r.startTick+r.durationTicks;}for(let t=cursor;t<len;t+=3840)intervals.push({startTick:t,durationTicks:Math.min(3840,len-t)});
 for(const r of intervals){const b=button('',()=>select(r.startTick,r.durationTicks),r.id?'filled':'gap');b.style.left=`${r.startTick/len*100}%`;b.style.width=`${r.durationTicks/len*100}%`;b.style.setProperty('--swatch',color(r.color??'#eeeede'));b.setAttribute('aria-pressed',String(r.startTick===range.start));b.setAttribute('aria-label',`${r.name??'空白時間格'}，${r.startTick} 到 ${r.startTick+r.durationTicks} ticks`);b.innerHTML=(r.id?art(r.pitches,r.color):svg('<path d="M60 18v28M46 32h28" stroke="#a4b09c"/>'))+`<span>${esc(r.name??'放一個顏色')}</span>`;nodes.push(b);}
 $('timeline').replaceChildren(...nodes);$('range-start').value=range.start;$('range-duration').value=range.duration;
 $('selection-label').textContent=`選段 ${+(range.start/960).toFixed(2)} → ${+((range.start+range.duration)/960).toFixed(2)} 拍`;
 $('length-label').textContent=`${+(len/3840).toFixed(3)} 小節 · ${len} ticks`;
 $('undo').disabled=!history.past.length;$('redo').disabled=!history.future.length;
 $('lengths').replaceChildren(...[2,4,8,16].map(n=>button(n+' 小節',()=>resize(n*3840))));
 $('pitch-snap').checked=project.pitchSnap==='chromatic';$('time-snap').checked=!!project.timeSnapTicks;
}
function renderMixer(){if(!working)return;
 $('mix-title').textContent=working.name;$('mix-art').innerHTML=art(working.pitches,working.color,true);
 const same=selectedRegion()&&JSON.stringify(selectedRegion())===JSON.stringify(working),stale=revision!==fingerprint(project);
 $('draft-state').textContent=stale?'試色已過期':same?'畫布上的配色':'尚未採用';$('adopt').disabled=stale;
 $('draft-help').textContent=stale?'作品已變動，請重新選色或選取時間格。':'調整只在試色區發生，按採用才寫入作品。厚薄與排列為離散變化。';
 illustrated('spread',[['close','靠近'],['open','展開'],['wide','很開闊']],working.settings.spread,v=>updateDraft(w=>w.settings.spread=v),'spread');
 illustrated('density',[['thin','更薄'],['original','原色'],['thick','更厚']],working.settings.density,v=>updateDraft(w=>w.settings.density=v),'density');
 $('inversion').replaceChildren(...[0,1,2,3].map(i=>{const b=button(i?'排列 '+i:'原始排列',()=>updateDraft(w=>w.settings.inversion=i));b.setAttribute('aria-pressed',String(i===working.settings.inversion));return b;}));
 illustrated('performance',performances.filter((x,i)=>i<7||x[0]===working.settings.performance).map(x=>[x[0],x[1]]),working.settings.performance,v=>updateDraft(w=>w.settings.performance=v),'performance');$('performance').append(button('探索更多演奏方式',()=>document.dispatchEvent(new CustomEvent('composer:library',{detail:{type:'performance'}}))));
 illustrated('patches',presets.filter(p=>['codex-amber','codex-wood','codex-mist','codex-glass','codex-whisper','codex-orbit'].includes(p.id)).map(p=>[p.id,p.name]),working.settings.patchId,v=>updateDraft(w=>w.settings.patchId=v),'patch');
 $('particles').replaceChildren(...working.pitches.map((pitch,i)=>{
  const row=document.createElement('div');row.className='particle';row.style.setProperty('--swatch',color(working.color));const play=button('♪',async()=>{stopPreview();await mainAudio.audition(pitch,presets.find(p=>p.id===working.settings.patchId)??presets[2]);},'particle-listen');play.setAttribute('aria-label',`試聽聲音 ${i+1}`);
  const bar=document.createElement('div');bar.className='heightbar';bar.style.width=`${20+(pitch-24)*1.5}px`;const label=document.createElement('span');label.textContent=`聲音 ${i+1}`;
  const input=document.createElement('input');input.type='number';input.min=0;input.max=127;input.step='.01';input.value=pitch;input.setAttribute('aria-label',`聲音 ${i+1} 的精確高度`);input.addEventListener('change',guard(()=>{const value=Number(input.value);if(!Number.isFinite(value)||value<0||value>127)throw Error('請輸入 0–127 的高度');updateDraft(w=>w.pitches[i]=project.pitchSnap==='chromatic'?Math.round(value):value);}));
  const change=delta=>updateDraft(w=>w.pitches[i]=clamp(w.pitches[i]+delta*Number($('pitch-step').value||1),0,127));
  row.append(play,bar,label,button('↓',()=>change(-1)),button('↑',()=>change(1)),input,button('×',()=>updateDraft(w=>w.pitches.splice(i,1))));return row;
 }));
 if(!working.pitches.length)$('particles').innerHTML='<p class="hint">留白沒有音符。加一個聲音，也可以從這裡重新開始。</p>';
 for(const [id,key]of [['bass-pitch','bassPitch'],['bass-gain','bassGain'],['upper-gain','gain'],['velocity','velocity']])$(id).value=working.settings[key];$('bass-on').checked=working.settings.bassOn;
 $('blend-b-label').textContent='B：'+bSwatch.name;$('delete-favorite').hidden=!privateSwatches.some(w=>w.id===selectedSwatch.id);
}
function renderInspiration(){
 $('modes').replaceChildren(...[['greenhouse','溫室','靠近旋律，容許借色'],['wild','野生','讓對比與意外進來'],['zero','無重力','自由選擇，不強制修正']].map(([id,name,hint],i)=>{const b=button('',()=>{const p=clone(project);p.mode=id;commit(p,{keepWork:true});});b.innerHTML=choiceArt('mode',i)+`<span>${name}<small>${hint}</small></span>`;b.setAttribute('aria-pressed',String(project.mode===id));return b;}));$('magnet').checked=project.magnet;
 $('candidates').replaceChildren(...suggestions.map(c=>{const d=document.createElement('div');d.className='candidate';d.innerHTML=art(c.region.pitches,c.region.color)+`<h3>${esc(c.label)} · ${esc(c.region.name)}</h3><p>${esc(c.reason)}</p>`;const r=document.createElement('div');r.className='row';r.append(button('試聽',()=>{draftValid(c.sourceRevision);return preview([c.region]);}),button('採用',()=>accept([c.region],c.sourceRevision)));d.append(r);return d;}));
 $('sketches').replaceChildren(...sketchNames.map((name,i)=>{const b=button('',async()=>{sketchDraft={index:i,seed:project.seed,regions:sketch(project,i),revision:fingerprint(project)};renderInspiration();await preview(sketchDraft.regions);},'sketch-button');b.innerHTML=svg([0,1,2,3].map((n)=>`<rect x="${4+n*28}" y="${10+((n+i)%3)*6}" width="23" height="${32-((n+i)%3)*6}" rx="3" fill="${['#d0b28e','#bac9ba','#9fabbd','#cba18d'][(n+i)%4]}"/>`).join(''))+esc(name);return b;}));
 $('sketch-preview').hidden=!sketchDraft;if(sketchDraft)$('sketch-title').textContent=sketchNames[sketchDraft.index]+(sketchDraft.revision===fingerprint(project)?'':' · 已過期，請重新試色');
 $('versions').replaceChildren(...project.versions.map((v,i)=>{const d=document.createElement('div');d.className='version';const title=document.createElement('strong');title.textContent=v.name;const r=document.createElement('div');r.className='row';r.append(button('試聽',()=>previewVersion(v)),button('開啟整套',()=>switchVersion(v)),button('只用選段',()=>adoptVersionPart(v)),button('刪除',async()=>{if(await ask('刪除配色快照？',v.name)){const p=clone(project);p.versions.splice(i,1);commit(p,{keepWork:true});}}));d.append(title,r);return d;}));$('version-save').disabled=project.versions.length>=3;
}
function renderGrooves(){illustrated('grooves',[['off','安靜'],...grooves.filter((g,i)=>i<6||g.id===project.groove?.id).map((g,i)=>[g.id,(['絲絨','午夜','跳步','午後','遊戲','極簡'][i]??g.name)])],project.groove?.enabled?project.groove.id:'off',async id=>{const p=clone(project);p.groove=id==='off'?null:{...clone(grooves.find(g=>g.id===id)),version:1,enabled:true,volume:Number($('groove-volume').value),swing:Number($('swing').value)};commit(p,{keepWork:true});},'groove');if(project.groove?.wrf){const name=document.createElement('p');name.textContent='自己的節奏 · '+project.groove.wrf.title;$('grooves').append(name);}$('grooves').append(button('探索更多律動',()=>document.dispatchEvent(new CustomEvent('composer:library',{detail:{type:'groove'}}))));if(project.groove){$('groove-volume').value=project.groove.volume;$('swing').value=project.groove.swing||0;}}
function render(){blueprintController?.sync();renderSwatches();renderCanvas();renderMixer();renderInspiration();renderGrooves();$('listen-modes').replaceChildren(...[['melody','原旋律'],['harmony','和聲'],['ensemble','合奏']].map(([id,label])=>{const b=button(label,async()=>{listen=id;render();if(mainAudio.playing)await startPlayback(range.start);});b.setAttribute('aria-pressed',String(id===listen));return b;}));}
function updatePlayback(){$('play').textContent=mainAudio.playing?'▶ 播放中':'▶ 播放';}
async function startPlayback(from){stopPreview();const a=compose(project,{listen,includeGroove:true});validateAsset(a,schema);const local=$('local-loop').checked;await mainAudio.play(a,{from:from??(local?range.start:mainAudio.positionTick||0),to:local?range.start+range.duration:a.lengthTicks,loop:$('loop').checked});updatePlayback();}
async function resize(length){const p=clone(project),affected=p.source.notes.filter(n=>n.startTick+n.durationTicks>length).length+p.regions.filter(r=>r.startTick+r.durationTicks>length).length;if(length<p.source.lengthTicks&&affected){if(!await ask('縮短會裁掉資料',`將影響 ${affected} 個音符或色格。這是明確裁切原素材的操作；建議先備份。`,'裁切'))return; // use shared slicing to preserve curve edges
 const {sliceNote}=await import('../src/domain.mjs?v=1.3.2-6114aaafbe80');p.source.notes=p.source.notes.map(n=>sliceNote(n,0,length)).filter(Boolean);p.source.strokes=(p.source.strokes??[]).filter(s=>s.startTick<length).map(s=>({...s,endTick:Math.min(length,s.endTick)}));p.regions=p.regions.filter(r=>r.startTick<length).map(r=>moveRegion(r,r.startTick,Math.min(r.durationTicks,length-r.startTick)));
 }p.source.lengthTicks=length;commit(p);}
function download(name,bytes,type='application/json'){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function safeName(){return project.title.replace(/[^\p{L}\p{N}._-]/gu,'-').slice(0,80)||'和聲作品';}
function backup(){return {...clone(project),privateSwatches:clone(privateSwatches)};}
async function openExport(){
 await dialog('把聲音帶走',`<p>WMF 保留實際音符，帶回 01 繼續畫。專案備份保留可編輯色格、配色快照與私人收藏。</p><label class="check"><input id="export-harmony" type="checkbox">只匯出和聲與底色</label><br><label class="check"><input id="export-drums" type="checkbox">WAV 加入鼓點（節拍器與試色永不輸出）</label><br><label class="check"><input id="export-selected" type="checkbox">另存目前選段（完整專案備份仍保留原作）</label><p id="export-scope" class="hint"></p><div id="export-buttons"></div><p id="export-state" class="export-status" role="status"></p><details id="json-details" hidden><summary>查看／複製 JSON 備份內容</summary><textarea id="export-json" readonly aria-label="匯出 JSON 內容"></textarea></details>`,{confirm:false,setup:body=>{
  const scope=()=>{const a=compose(project,{harmonyOnly:$('export-harmony').checked});$('export-scope').textContent='聲部：'+a.tracks.map(t=>t.name).join('、')+'；'+($('export-selected').checked?range.start+'–'+(range.start+range.duration):'0–'+a.lengthTicks)+' ticks。選段為新素材，未知 metadata 的局部引用不保證；完整原作仍保留。WAV 最多渲染 180 秒，可縮小選段。';};scope();$('export-harmony').onchange=$('export-selected').onchange=scope;
  for(const [label,ext]of [['可編輯的音符 · WMF','wild.json'],['聲音檔 · WAV','wav'],['MIDI · 半音近似，滑音與音色不保留','mid'],['完整和聲專案備份','harmony.json']]){const row=document.createElement('div');row.className='export-row';row.append(document.createTextNode(label),button('下載',async()=>{
   const full=compose(project,{harmonyOnly:$('export-harmony').checked}),a=$('export-selected').checked?selectedAsset(full,range.start,range.start+range.duration):full;validateAsset(a,schema);$('export-state').textContent='正在準備…';
   if(ext==='harmony.json'){validateProject(backup(),schema);const text=JSON.stringify(backup(),null,2);$('export-json').value=text;$('json-details').hidden=false;download(safeName()+'.harmony.json',text);}
   else if(ext==='wild.json'){const text=exportWild(a);$('export-json').value=text;$('json-details').hidden=false;download(safeName()+'.wild.json',text);}
   else if(ext==='mid'){const loss=midiLoss(a);$('export-state').textContent=Array.isArray(loss)?loss.join('；'):String(loss||'MIDI 不保留本系統音色，WMF 為原作。');download(safeName()+'.mid',midiBytes(a),'audio/midi');toast('MIDI 以半音近似滑音／小數音高，音色另由播放器決定。');return;}
   else{renderController?.abort();renderController=new AbortController();$('export-state').textContent='離線渲染中，可關閉視窗取消…';const rendered=await renderAsync({...a,extensions:{...a.extensions,...($('export-drums').checked&&project.groove?{'codex.groove':project.groove}:{})}},{includeGroove:$('export-drums').checked},renderController.signal);download(safeName()+'.wav',wavBytes(rendered),'audio/wav');}
   $('export-state').textContent='已準備下載，請保留 WMF／專案作為原作。';
  }));body.querySelector('#export-buttons').append(row);}
 }});
}
$('modal').addEventListener('close',()=>{renderController?.abort();renderController=null;});
async function loadFile(file){if(!file)return;if(file.size>10*1024*1024)throw Error('檔案超過 10 MiB');const text=await file.text();let obj;try{obj=JSON.parse(text);}catch{throw Error('JSON 損毀，原作未變更');}
 if(obj.format==='codex-blueprint-library'){await blueprintController.importLibrary(obj);return;}
 if(obj.format==='codex-harmony-swatches'){
  if(obj.version!==1||!Array.isArray(obj.swatches)||obj.swatches.length>512)throw Error('不支援的色票集合');obj.swatches.forEach(validateSwatch);
  if(!await ask('匯入私人色票',`將新增 ${obj.swatches.length} 張色票，不覆寫既有收藏。`,'加入收藏'))return;
  await restoreSwatches(obj.swatches);category='私人收藏';renderSwatches();toast('私人色票已加入');return;
 }
 let next,importedSwatches=[];
 if(obj.format==='codex-blueprint-guide'){if(obj.version!==1||!Number.isInteger(obj.wizard?.currentStep)||obj.wizard.currentStep<0||obj.wizard.currentStep>5||!['spark','melody','taste','story','experiment'].includes(obj.wizard.pathId))throw Error('創作旅程備份損毀');validateProject(obj.project,schema);next=clone(obj.project);next.id=uid('blueprint-guide');obj.wizard=rebaseWizardState(obj.wizard,obj.project,next,schema);}
 else if(obj.format==='codex-harmony-project'){validateProject(obj,schema);(obj.privateSwatches??[]).forEach(validateSwatch);next=clone(obj);next.id=uid('harmony-import');importedSwatches=next.privateSwatches;}
 else{const a=importWild(text,schema);next=newProject(a);next.title=a.title+'・和聲';next.groove=clone(a.extensions?.['codex.groove']??null);}
 if(!await ask('匯入預覽',`「${next.title}」：${next.source.tempoBpm} BPM、${next.source.lengthTicks} ticks、${next.source.notes.length} 個原音符、${next.regions.length} 個色格。原資料與未知音色／metadata 保留；陌生音色以 portable fallback 播放。現在切換？`,'開始配色'))return;
 await saveSession();stopPreview();mainAudio.stop();project=next;range={start:0,duration:Math.min(3840,project.source.lengthTicks)};history=new History();suggestions=[];sketchDraft=null;await restoreSwatches(importedSwatches);if(obj.format==='codex-blueprint-guide')blueprintController.restoreWizardState(obj.wizard);resetWork();render();persist();
}
async function restoreSwatches(ws){for(const raw of ws){const w=clone(raw);if(privateSwatches.some(x=>x.id===w.id&&JSON.stringify(x)===JSON.stringify(w)))continue;if(privateSwatches.some(x=>x.id===w.id))w.id=uid('private');if(db)await stored(db,'swatches','readwrite',s=>s.put(w));privateSwatches.push(w);}}
async function saveNamed(){await stored(db,'projects','readwrite',s=>s.put({key:project.id,updated:Date.now(),asset:backup()}));await saveSession();toast('作品已保存到作品櫃');}
async function openLibrary(){const rows=(await stored(db,'projects','readonly',s=>s.getAll())).filter(x=>!x.key.startsWith('_')||x.key.startsWith('_pre-blueprint-')).sort((a,b)=>b.updated-a.updated);await dialog('這部裝置的作品櫃','<p>作品與 01 分開保存。刪除作品不會刪掉私人色票。重要作品請另下載專案備份。</p><div id="library-rows"></div>',{confirm:false,setup:body=>{
 for(const row of rows){const div=document.createElement('div');div.className='library-item';const name=document.createElement('strong');name.textContent=(row.key.startsWith('_pre-blueprint-')?'更新前備份 · ':'')+row.asset.title;const actions=document.createElement('div');actions.className='row';actions.append(button('開啟',async()=>{validateProject(row.asset,schema);await saveNamed();mainAudio.stop();stopPreview();project=clone(row.asset);history=new History();range={start:0,duration:Math.min(3840,project.source.lengthTicks)};suggestions=[];sketchDraft=null;resetWork();render();persist();$('modal').close();}),button('刪除',async()=>{ // explicit inline confirmation avoids nested modal replacing library
 if(div.dataset.confirm!=='yes'){div.dataset.confirm='yes';name.textContent='再按一次刪除「'+row.asset.title+'」';return;}await stored(db,'projects','readwrite',s=>s.delete(row.key));div.remove();toast('已刪除作品，私人色票保留');}));div.append(name,actions);body.querySelector('#library-rows').append(div);}
 if(!rows.length)body.querySelector('#library-rows').textContent='還沒有作品，先按「保存作品」留下一件。';
 }});}
async function favorite(){let w;const ok=await dialog('收藏你調出的聲音','<p>保存實際高度、音色與演奏設定。與來源作品分開保存，不會跟著作品刪除。</p><label>名稱<input id="favorite-name" maxlength="100"></label><br><label>顏色<input id="favorite-color" type="color"></label><br><label>標籤<input id="favorite-tags" maxlength="200" placeholder="雨天、空氣、我的聲音…"></label>',{ok:'收藏',setup:()=>{$('favorite-name').value=working.name;$('favorite-color').value=color(working.color);}});if(!ok)return;
 w={id:uid('private'),name:$('favorite-name').value.trim(),color:$('favorite-color').value,tags:$('favorite-tags').value,fixedPitches:clone(working.pitches),settings:clone(working.settings),kind:'fixed',version:1};validateSwatch(w);await stored(db,'swatches','readwrite',s=>s.put(w));privateSwatches.push(w);selectedSwatch=w;category='私人收藏';renderSwatches();renderMixer();toast('已收藏實際和聲，可在任何新作再次使用');}
async function previewVersion(v){await preview(v.regions.length?v.regions:[regionFromSwatch(swatches[23],0,project.source.lengthTicks)]);}
async function switchVersion(v){const p=clone(project);p.regions=clone(v.regions);commit(p);await startPlayback($('local-loop').checked?range.start:0);}
async function adoptVersionPart(v){const rs=v.regions.filter(r=>r.startTick<range.start+range.duration&&r.startTick+r.durationTicks>range.start).map(r=>{const start=Math.max(range.start,r.startTick),end=Math.min(range.start+range.duration,r.startTick+r.durationTicks),out=clone(r);out.id=uid('version-part');out.startTick=start;out.durationTicks=end-start;out.notes=out.notes.filter(n=>n.startTick<end&&n.startTick+n.durationTicks>start).map((n,i)=>({...n,id:out.id+'-'+i,startTick:Math.max(start,n.startTick),durationTicks:Math.min(end,n.startTick+n.durationTicks)-Math.max(start,n.startTick)}));return out;});if(!rs.length)throw Error('這套配色在選段裡是空白，可用「放入留白」');await accept(rs,fingerprint(project));}

on('play',()=>startPlayback());on('pause',()=>{mainAudio.pause();previewAudio.pause();updatePlayback();});on('stop',()=>{mainAudio.stop();stopPreview();updatePlayback();$('audio-state').textContent='已停止';});on('stop-preview',()=>{stopPreview();$('audio-state').textContent='試聽已停止';});
on('original',()=>{listen='melody';render();return startPlayback($('local-loop').checked?range.start:0);});
on('volume',()=>{mainAudio.setVolume(Number($('volume').value));},'input');on('metro',()=>mainAudio.metro=$('metro').checked,'change');on('metro-volume',()=>mainAudio.metroGain=Number($('metro-volume').value),'input');
on('tempo',async()=>{const bpm=Number($('tempo').value);if(!Number.isFinite(bpm)||bpm<20||bpm>400){$('tempo').value=project.source.tempoBpm;throw Error('速度請介於 20–400');}const was=mainAudio.playing,p=clone(project);p.source.tempoBpm=bpm;commit(p,{keepWork:true});if(was)await startPlayback(0);},'change');
on('loop',()=>{if(mainAudio.playing)return startPlayback(range.start);},'change');on('local-loop',()=>{if(mainAudio.playing)return startPlayback($('local-loop').checked?range.start:0);},'change');
on('title',()=>{const title=$('title').value.trim();if(!title){$('title').value=project.title;return;}const p=clone(project);p.title=title;commit(p,{keepWork:true});},'change');
on('undo',()=>{const state=history.undo({project,range});project=state.project;range=state.range;mainAudio.stop();stopPreview();persist();render();resetWork();});
on('redo',()=>{const state=history.redo({project,range});project=state.project;range=state.range;mainAudio.stop();stopPreview();persist();render();resetWork();});
on('search',()=>{search=$('search').value.trim();renderSwatches();},'input');
on('range-start',()=>{let value=Number($('range-start').value);if(!Number.isFinite(value))throw Error('請輸入有效起點');if(project.timeSnapTicks)value=Math.round(value/project.timeSnapTicks)*project.timeSnapTicks;editRange(value,range.duration);},'change');
on('range-duration',()=>{const d=Number($('range-duration').value);if(!Number.isFinite(d))throw Error('請輸入有效長度');editRange(range.start,d);},'change');
on('shorter',()=>editRange(range.start,Math.max(1,Math.round(range.duration/2))));on('longer',()=>editRange(range.start,Math.min(project.source.lengthTicks-range.start,range.duration*2)));
async function move(delta){const r=selectedRegion();if(!r)throw Error('先選一個有顏色的時間格');const start=r.startTick+delta;if(start<0||start+r.durationTicks>project.source.lengthTicks)throw Error('已經到畫布邊緣');const moved=moveRegion(r,start);await accept([moved],fingerprint(project));select(start,r.durationTicks);}
on('previous',()=>move(-Math.max(1,project.timeSnapTicks||240)));on('next',()=>move(Math.max(1,project.timeSnapTicks||240)));
on('copy',async()=>{const r=selectedRegion();if(!r)throw Error('先選一個有顏色的時間格');const start=r.startTick+r.durationTicks;if(start>=project.source.lengthTicks)throw Error('下一段超過畫布，可先延長畫布');const out=moveRegion(r,start,Math.min(r.durationTicks,project.source.lengthTicks-start));out.id=uid('copy');out.notes.forEach((n,i)=>n.id=out.id+'-'+i);await accept([out],fingerprint(project));});
on('delete',()=>{const r=selectedRegion();if(!r)return;const p=clone(project);p.regions=p.regions.filter(x=>x.id!==r.id);commit(p);});on('rest',async()=>{const r=regionFromSwatch(swatches[23],range.start,range.duration);await accept([r],fingerprint(project));});
on('pitch-snap',()=>{const p=clone(project);p.pitchSnap=$('pitch-snap').checked?'chromatic':'off';commit(p,{keepWork:true});},'change');on('time-snap',()=>{const p=clone(project);p.timeSnapTicks=$('time-snap').checked?240:0;commit(p,{keepWork:true});},'change');
on('adopt',()=>accept([currentDraft()]));on('preview-solo',()=>preview([currentDraft()],{solo:true}));on('preview-in',()=>preview([currentDraft()]));on('preview-around',()=>preview([currentDraft()],{around:true}));on('discard',resetWork);
on('add-pitch',()=>updateDraft(w=>w.pitches.push((w.pitches.at(-1)??48)+2)));on('transpose-down',()=>updateDraft(w=>w.pitches=w.pitches.map(n=>clamp(n-Number($('pitch-step').value||1),0,127))));on('transpose-up',()=>updateDraft(w=>w.pitches=w.pitches.map(n=>clamp(n+Number($('pitch-step').value||1),0,127))));
for(const [id,key]of [['bass-pitch','bassPitch'],['bass-gain','bassGain'],['upper-gain','gain'],['velocity','velocity']])on(id,()=>{const value=Number($(id).value);if(!Number.isFinite(value)||(id==='bass-pitch'&&(value<0||value>127)))throw Error('請輸入有效的底色高度');updateDraft(w=>w.settings[key]=value);},'change');on('bass-on',()=>updateDraft(w=>w.settings.bassOn=$('bass-on').checked),'change');
$('blend-actions').replaceChildren(...[['common','保留共同聲音'],['add','加入 B 一個聲音'],['swap','交換一個聲音'],['remove','拿掉一個聲音']].map(([op,name])=>button(name,()=>updateDraft(w=>{w.pitches=blend(w.pitches,bSwatch.fixedPitches??bSwatch.intervals.map(x=>48+x),op);w.name='我的混色';}))));
on('pick-b',()=>dialog('挑一個混色 B','<div id="b-options" class="swatch-grid"></div>',{confirm:false,setup:body=>{for(const w of allSwatches()){const b=button('',()=>{bSwatch=w;renderMixer();$('modal').close();},'swatch');b.innerHTML=art(w.fixedPitches??w.intervals.map(x=>48+x),w.color)+`<strong>${esc(w.name)}</strong>`;body.querySelector('#b-options').append(b);}}}));
on('listen-b',()=>preview([regionFromSwatch(bSwatch,range.start,range.duration,working.settings)],{solo:true}));on('compare-ab',async()=>{const p=newProject();p.source.tempoBpm=project.source.tempoBpm;p.source.lengthTicks=range.duration*2;p.regions=[moveRegion(currentDraft(),0,range.duration),regionFromSwatch(bSwatch,range.duration,range.duration,working.settings)];await playPreviewAsset(compose(p,{harmonyOnly:true}));});on('favorite',favorite);on('delete-favorite',async()=>{const w=privateSwatches.find(w=>w.id===selectedSwatch.id);if(w&&await ask('刪除私人色票？',`刪除「${w.name}」；作品裡已接受的聲音保留。`,'刪除')){await stored(db,'swatches','readwrite',s=>s.delete(w.id));privateSwatches=privateSwatches.filter(x=>x.id!==w.id);selectedSwatch=swatches[0];renderSwatches();renderMixer();}});
on('palette-backup',()=>download('私人和聲色票.harmony-palette.json',JSON.stringify({format:'codex-harmony-swatches',version:1,swatches:privateSwatches},null,2)));
on('magnet',()=>{const p=clone(project);p.magnet=$('magnet').checked;commit(p,{keepWork:true});},'change');on('suggest',()=>{draftSeed=(draftSeed+1)>>>0;suggestions=candidates(project,range.start,range.duration,draftSeed);renderInspiration();renderMixer();});on('draw',async()=>{const {random}=await import('../src/domain.mjs?v=1.3.2-6114aaafbe80');const rnd=random(++draftSeed);await chooseSwatch(swatches[Math.floor(rnd()*swatches.length)]);});
on('sketch-listen',()=>{if(!sketchDraft)return;draftValid(sketchDraft.revision);return preview(sketchDraft.regions);});
on('sketch-all',()=>sketchDraft&&accept(sketchDraft.regions,sketchDraft.revision));
on('sketch-part',async()=>{if(!sketchDraft)return;draftValid(sketchDraft.revision);const v={regions:sketchDraft.regions};await adoptVersionPart(v);});
on('sketch-reroll',async()=>{if(!sketchDraft)return;sketchDraft={...sketchDraft,seed:sketchDraft.seed+1,revision:fingerprint(project),regions:sketch(project,sketchDraft.index,sketchDraft.seed+1)};renderInspiration();await preview(sketchDraft.regions);});
on('version-save',async()=>{if(project.versions.length>=3)throw Error('最多保存三套配色，請先刪除一套');const ok=await dialog('留下目前配色','<label>配色名稱<input id="version-name" maxlength="100" placeholder="例如：窗邊的另一個下午"></label>',{ok:'保存快照'});if(!ok)return;const p=clone(project);p.versions.push({name:$('version-name').value.trim()||'配色 '+(p.versions.length+1),regions:clone(p.regions)});commit(p,{keepWork:true});});
on('duplicate',async()=>{const p=clone(project);p.id=uid('harmony-copy');p.title+='・另一種光';commit(p);await saveNamed();});
for(const [id,key]of [['groove-volume','volume'],['swing','swing']])on(id,()=>{if(!project.groove)return;const p=clone(project);p.groove[key]=Number($(id).value);commit(p,{keepWork:true});},'change');
on('paste-wmf',async()=>{const ok=await dialog('貼上旋律或合奏 WMF','<p>驗證後先預覽，確認才另開作品；原作品保留。</p><label>WMF JSON<textarea id="wmf-paste" rows="8" style="width:100%"></textarea></label>',{ok:'驗證並預覽'});if(!ok)return;const text=$('wmf-paste').value;await loadFile({size:new Blob([text]).size,text:async()=>text});});
on('save',saveNamed);on('export',openExport);on('library',openLibrary);on('import',()=>$('file').click());on('file',async()=>{const file=$('file').files[0];try{await loadFile(file);}finally{$('file').value='';}},'change');
on('new',async()=>{if(!await ask('開始另一件作品？','目前進度會保留自動保存；請先保存到作品櫃或下載備份，以便日後切換。','開始新作'))return;if(db)await saveNamed();project=newProject();history=new History();range={start:0,duration:3840};suggestions=[];sketchDraft=null;mainAudio.stop();stopPreview();resetWork();render();persist();});
on('demo',async()=>{if(!await ask('試玩一段原創示範？','先保存目前作品，再載入「雨後的窗」共同原創測試旋律與開放和聲。','載入示範'))return;if(db)await saveNamed();const source=importWild(await fetch('../fixtures/melody-reference.wild.json').then(r=>r.text()),schema);project=newProject(source);project.title='窗邊調色練習';project.regions=sketch(project,2);history=new History();range={start:0,duration:project.regions[0].durationTicks};resetWork();render();persist();await startPlayback(0);});
on('help',()=>dialog('先聽，再把喜歡的留下',`<p>① 點左邊的色票，聽見一個顏色。點擊只試聽。</p><p>② 選時間格，按「採用到這一段」。換下一格，再選另一個顏色。</p><p>③ 在混色實驗桌試試展開、換底色、雨落；或只把一個聲音往上移。按採用才留下。</p><p>④ 沒方向時，用「找搭配」或音樂底稿。三種方向都能改，沒有標準答案。</p><p>⑤ 匯入 01 的 .wild.json，輪流聽原旋律／和聲／合奏。原旋律永遠鎖定保留。</p><p>收藏喜歡的和聲，下次新作也能再用。保存於本裝置，另外下載專案備份最可靠。</p><p>空白鍵播放／暫停；Esc 停止；⌘/Ctrl Z 復原；左右鍵選格。輸入文字時不攔截快捷鍵。</p><p>01 可把合奏當多聲部素材播放並繼續畫；結構化和聲色格請保留 02 專案備份。</p>`,{confirm:false}));
document.addEventListener('keydown',guard(e=>{if(document.querySelector('.quick-dice[open]')||$('guide-dialog').open||$('modal').open||e.target.closest('input,textarea,button,summary,a'))return;if(e.key===' '){e.preventDefault();return mainAudio.playing?mainAudio.pause():startPlayback();}if(e.key==='Escape'){mainAudio.stop();stopPreview();}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();}if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();select(range.start+(e.key==='ArrowRight'?1:-1)*3840,range.duration);}}));
document.addEventListener('visibilitychange',()=>{if(document.hidden){mainAudio.pause();stopPreview();saveSession();}});window.addEventListener('pagehide',()=>{mainAudio.dispose();previewAudio.stop();});
setInterval(()=>{const playing=mainAudio.playing,pos=mainAudio.position();$('playhead').style.display=playing?'block':'none';$('playhead').style.left=pos/project.source.lengthTicks*100+'%';$('beat').classList.toggle('active',playing&&pos%960<180);$('audio-state').dataset.diagnostics=JSON.stringify({playing,positionTick:pos,context:mainAudio.ctx?.state??'not-started',scheduled:mainAudio.scheduled,activeSources:mainAudio.sources.size,maxSources:mainAudio.maxSources,tempo:project.source.tempoBpm});},100);
try{db=await openHarmonyStore();const rows=await stored(db,'projects','readonly',s=>s.getAll()),session=rows.find(x=>x.key==='_session');privateSwatches=await stored(db,'swatches','readonly',s=>s.getAll());privateSwatches.forEach(validateSwatch);if(session){validateProject(session.asset,schema);project=clone(session.asset);range={start:project.selectedTick||0,duration:Math.min(3840,project.source.lengthTicks-(project.selectedTick||0))};normalizeRange();}$('save-state').textContent='已準備本機保存';}catch(e){$('save-state').textContent='本機復原失敗，請先下載備份';toast(e.message);}
resetWork();render();

// Versioned private records share the existing store, without upgrading or clearing it.
if(db&&!project.blueprint){try{const key='_pre-blueprint-'+project.id;if(!await stored(db,'projects','readonly',s=>s.get(key)))await stored(db,'projects','readwrite',s=>s.put({key,updated:Date.now(),asset:backup()}));}catch(error){toast('自動備份未完成，請先下載完整專案備份：'+error.message);}}
blueprintController=await installBlueprint({schema,get:()=>project,commit,range:()=>range,select,preview:playPreviewAsset,stop:stopPreview,toast,dialog,download,saveOld:saveNamed,openExport,
 readCollection:async()=>(await stored(db,'projects','readonly',s=>s.get(COLLECTION_KEY)))?.asset,
 writeCollection:asset=>stored(db,'projects','readwrite',s=>s.put({key:COLLECTION_KEY,updated:Date.now(),asset})),
 readWizard:async()=>(await stored(db,'projects','readonly',s=>s.get(WIZARD_KEY)))?.asset,
 writeWizard:asset=>stored(db,'projects','readwrite',s=>s.put({key:WIZARD_KEY,updated:Date.now(),asset}))
});
// Additive guided mode; ordinary studio controls and snapshots retain their existing paths.
guideController=installGuide({
 schema,getProject:()=>project,stop:stopPreview,pauseStudio:()=>mainAudio.pause(),
 preview:(asset,{from,to,loop})=>playPreviewAsset(asset,from,to,{loop}),
 readDraft:async()=>{const rows=await stored(db,'projects','readonly',s=>s.get(GUIDE_KEY));return rows?.asset??null;},
 writeDraft:state=>stored(db,'projects','readwrite',s=>s.put({key:GUIDE_KEY,updated:Date.now(),asset:state})),
 adopt:async next=>{
  validateProject(next,schema);
  // Save the current work and the new guided work atomically before switching the visible studio.
  const old=backup(),accepted={...clone(next),id:uid('harmony-guided'),privateSwatches:clone(privateSwatches)};
  await stored(db,'projects','readwrite',s=>{s.put({key:old.id,updated:Date.now(),asset:old});return s.put({key:accepted.id,updated:Date.now(),asset:accepted});});
  suggestions=[];sketchDraft=null;commit(accepted);range={start:0,duration:Math.min(3840,accepted.source.lengthTicks)};renderCanvas();resetWork();await saveSession();return accepted;
 },openExport,download,art,blueprint:blueprintController
});
on('guide-open',()=>guideController.open());on('guide-start',()=>guideController.open());

window.addEventListener('hashchange',()=>{if(location.hash==='#guide')guideController.open();});
if(location.hash==='#guide')guideController.open();

const handoff=new URL(location.href).searchParams.get('handoff');if(handoff){try{const incoming=await receiveAsset(handoff,'harmony');validateAsset(incoming,schema);await loadFile({size:new Blob([JSON.stringify(incoming)]).size,text:async()=>JSON.stringify(incoming)});window.history.replaceState(null,'',location.pathname+location.hash);}catch(error){toast(error.message+'；仍可使用 WMF 檔案匯入。');}}

installQuickDice({notify:toast,melody:false,anchor:'#guide-open',preview:a=>playPreviewAsset(a,0,a.lengthTicks,{loop:false}),stop:stopPreview,beforeAdopt:()=>{if($('guide-dialog').open)$('guide-close').click();},validate:d=>{validateProject(d.project,schema);validateAsset(d.asset,schema);},adopt:async d=>{await saveNamed();commit(d.project);await saveNamed();}});

installCollageLink({host:document.querySelector('header nav')??document.querySelector('header'),get:()=>compose(project,{includeGroove:true}),persist:saveNamed,notify:toast,base:'../'});

installCurator({schema,defaultType:'recipe',base:'../',host:document.querySelector('header nav'),notify:toast,stop:()=>{mainAudio.stop();stopPreview();},persist:saveNamed,download:(text,name)=>download(name,text),newWork:async(e,{seed})=>{await saveNamed();const p=entryProject(e,{seed});p.source.notes=[];commit(p);await saveNamed();},adoptLabel:e=>['stamp','dice','sketch'].includes(e.type)?'下載素材給 01 使用':e.type==='recipe'?'將配方適配到目前全長':e.type==='world'?'採用這個世界（保留旋律與鎖定）':e.type==='groove'?'讓鼓點陪目前作品':'只修改目前選段',adopt:async(e,{seed})=>{if(['stamp','dice','sketch'].includes(e.type)){download(e.name+'.wild.json',exportWild(entryAsset(e,{seed})));toast('已下載給 01 的原型，現在的和聲作品保留。');return false;}const next=adoptHarmonyEntry(project,e,{range,seed});validateProject(next,schema);commit(next);await saveNamed();}});

await installRhythmBridge({host:document.querySelector('#grooves').parentElement,target:'02',base:'../',get:()=>({groove:project.groove,backing:compose(project,{includeGroove:false})}),set:groove=>{const p=clone(project);p.groove=groove;commit(p,{keepWork:true});},notify:toast,persist:saveNamed});

await installGardenBridge({host:document.querySelector('header nav'),get:()=>compose(project,{harmonyOnly:true,includeGroove:false}),getRhythm:()=>project.groove?.enabled?rhythmFromGroove(project.groove,project.source.tempoBpm,project.source.lengthTicks):null,set:()=>{},replace:async a=>loadFile({size:new Blob([JSON.stringify(a)]).size,text:async()=>JSON.stringify(a)}),persist:saveNamed,notify:toast,schema,target:'02',base:'../'});
