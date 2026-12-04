import {installGardenBridge} from './garden/bridge-ui.mjs?v=1.3.2-6114aaafbe80';
import {installRhythmBridge} from './rhythm/bridge-ui.mjs?v=1.3.2-6114aaafbe80';
import {installCurator} from './library/curator.mjs?v=1.3.2-6114aaafbe80';
import {entryAsset,stampInto} from './library/catalog.mjs?v=1.3.2-6114aaafbe80';
import {attachBackdrop as libraryBackdrop} from './harmony-context.mjs?v=1.3.2-6114aaafbe80';
import {installCollageLink} from './collage-link.mjs?v=1.3.2-6114aaafbe80';
import {installQuickDice} from './quick-dice-ui.mjs?v=1.3.2-6114aaafbe80';
import {installMelodyGuide} from './melody-guide-ui.mjs?v=1.3.2-6114aaafbe80';
import {receiveAsset} from './exchange.mjs?v=1.3.2-6114aaafbe80';
import {installHarmony} from './harmony-ui.mjs?v=1.3.2-6114aaafbe80';
import {settings as harmonySettings,locked,guidePitch,guidedStroke,melodyOnly,followHarmonyNotes} from './harmony-context.mjs?v=1.3.2-6114aaafbe80';
import {installChoiceControls} from './choice-controls.mjs?v=1.3.2-6114aaafbe80';
import {candidate as makeVisualCandidate,acceptCandidate as adoptVisualCandidate,allStamps as visualStamps} from './creative.mjs?v=1.3.2-6114aaafbe80';
import {allGrooves as visualGrooves} from './groove.mjs?v=1.3.2-6114aaafbe80';
import {installCreative} from './creative-ui.mjs?v=1.3.2-6114aaafbe80';
import {blank,allPresets as presets,scales,uid,clone,clamp,snapPitch,compileStroke,eraseRange,History,curveAt,sliceNote,ticksToSeconds,transformNotes} from './domain.mjs?v=1.3.2-6114aaafbe80';
import {importWild,exportWild,validateAsset} from './validation.mjs?v=1.3.2-6114aaafbe80';
import {AudioEngine,renderAsync,wavBytes} from './audio.mjs?v=1.3.2-6114aaafbe80';
import {midiBytes,midiLoss} from './midi.mjs?v=1.3.2-6114aaafbe80';
import {openStore,saveProject,listProjects,deleteProject} from './storage.mjs?v=1.3.2-6114aaafbe80';
import {examples} from './examples.mjs?v=1.3.2-6114aaafbe80';
const $=id=>document.getElementById(id),$$=s=>[...document.querySelectorAll(s)];
const schema=await fetch(new URL('../contracts/wmf-melody-v0.1.schema.json',import.meta.url)).then(r=>r.json());
let asset=blank(),projectKey=uid('local'),db,saveQueue=Promise.resolve(),saveTimer,saveGeneration=0;
let history=new History(),brush='pencil',tool='draw',trackId='lead',selected=[],low=48,zoom=1,raw=false,gesture=null,cursor={tick:960,pitch:60},variation=null;
const canvas=$('canvas'),ctx=canvas.getContext('2d'),colors=['#bb5b41','#467d76','#a18b4a','#78648d','#699087'];
let harmonyUI,melodyGuide,guideOverlay=null,guideFocus=null;
let toastTimer,creativeOverlay=null,creativeUI=null;
function message(text){if($('dialog').open){let status=$('dialog-status');if(!status){status=document.createElement('p');status.id='dialog-status';status.setAttribute('role','status');$('dialog-content').append(status);}status.textContent=text;} $('message').textContent=text;$('message').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('message').style.display='none',5500);}
const engine=new AudioEngine(text=>{syncTransport();if(text==='正在準備聲音…')message(text);if(text.includes('暫停')||text.includes('結束'))message(text);});engine.setVolume(.65);
function safe(fn){return async(...args)=>{try{return await fn(...args);}catch(e){message(e.message);}};}
function on(id,event,fn){$(id).addEventListener(event,safe(fn));}
function currentTrack(){return asset.tracks.find(t=>t.id===trackId)||asset.tracks[0];}
function currentPatch(){return asset.patches.find(p=>p.id===currentTrack().patchId);}
function pauseEdit(){if((harmonySettings(asset)?.live||melodyGuide?.live())&&engine.playing)return;if(engine.playing&&engine.grooveOnly)return;if(engine.playing){engine.pause();message('已暫停，修改後按播放聆聽。');}}
function commit(next){validateAsset(next,schema);const oldGuide=harmonySettings(asset),newGuide=harmonySettings(next);if(oldGuide&&next.extensions?.['codex.harmonyGuide']&&!newGuide)throw Error('伴奏區段不符合新長度，請先移除伴奏或保留畫布長度。');if(oldGuide&&newGuide&&JSON.stringify(oldGuide.trackIds)===JSON.stringify(newGuide.trackIds)){for(const t of asset.tracks.filter(t=>oldGuide.trackIds.includes(t.id)))if(next.tracks.find(x=>x.id===t.id)?.patchId!==t.patchId||JSON.stringify(next.patches.find(p=>p.id===t.patchId))!==JSON.stringify(asset.patches.find(p=>p.id===t.patchId)))throw Error('伴奏音色鎖定中，請先選旋律圖層。');if(JSON.stringify(asset.notes.filter(n=>oldGuide.trackIds.includes(n.trackId)))!==JSON.stringify(next.notes.filter(n=>oldGuide.trackIds.includes(n.trackId))))throw Error('伴奏鎖定中，請在旋律圖層編輯，或明確移除／替換伴奏。');}if(engine.playing&&(next.tempoBpm!==asset.tempoBpm||next.lengthTicks!==asset.lengthTicks))engine.pause();if(engine.playing&&engine.grooveOnly&&next.tempoBpm!==asset.tempoBpm)engine.pause();if(JSON.stringify(next)===JSON.stringify(asset))return;pauseEdit();const followedTail=+$('loop-end').value===asset.lengthTicks/960;history.push(asset);asset=next;if(followedTail)$('loop-end').value=asset.lengthTicks/960;if(engine.playing&&(harmonySettings(asset)?.live||melodyGuide?.live()))engine.update(asset).catch(e=>message(e.message));selected=selected.filter(id=>asset.notes.some(n=>n.id===id));scheduleSave();sync();}
function change(fn){const next=clone(asset);fn(next);commit(next);}
function scheduleSave(){clearTimeout(saveTimer);$('save-state').textContent='尚未儲存';saveTimer=setTimeout(()=>persist().catch(()=>{}),300);}
async function persist(){
 clearTimeout(saveTimer);const snapshot=clone(asset),key=projectKey,g=++saveGeneration;
 if(!db){$('save-state').textContent='儲存不可用 · 請下載 WMF';return false;}
 $('save-state').textContent='儲存中…';
 const op=saveQueue.catch(()=>{}).then(()=>saveProject(db,key,snapshot));saveQueue=op;
 try{await op;if(g===saveGeneration)$('save-state').textContent='已存於本機';return true;}catch(e){$('save-state').textContent='儲存失敗 · 請下載 WMF';message('儲存失敗，請立即下載 WMF 備份。');throw e;}
}
async function replace(next,key=uid('local')){const saved=await persist();if(!saved&&asset.notes.length){download(exportWild(asset),filename()+'.wild.json','application/json');message('儲存不可用，已先下載原作備份。');}engine.stop();asset=clone(next);$('loop-start').value=1;$('loop-end').value=asset.lengthTicks/960;projectKey=key;history=new History();selected=[];trackId=asset.tracks[0].id;gesture=null;low=48;sync();await persist();}
function sync(){
 document.dispatchEvent(new Event('paint:change'));
 if(!asset.tracks.some(t=>t.id===trackId))trackId=asset.tracks[0].id;
 $('title').value=asset.title;$('tempo').value=asset.tempoBpm;$('bpm').textContent=asset.tempoBpm;
 $('note-count').textContent=`${asset.notes.length} 個聲音`;$('length-label').textContent=`${+(asset.lengthTicks/3840).toFixed(2)} 小節 · ${+ticksToSeconds(asset.lengthTicks,asset.tempoBpm).toFixed(1)} 秒`;
 $('undo').disabled=!history.past.length;$('redo').disabled=!history.future.length;
 for(const b of $$('[data-brush]'))b.setAttribute('aria-pressed',b.dataset.brush===brush);
 for(const b of $$('[data-tool]'))b.setAttribute('aria-pressed',b.dataset.tool===tool);
 for(const b of $$('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===asset.assistance.mode);
 const hints={greenhouse:'將線條輕輕靠在相容的音高上',wild:'半音之間，找到自己的轉折','zero-gravity':'不靠齊。讓音高與時間自由流動'};
 $('mode-hint').textContent=hints[asset.assistance.mode];
 $('scale').value=scales.findIndex(s=>JSON.stringify(s[1])===JSON.stringify(asset.assistance.scaleIntervals));$('root').value=asset.assistance.rootPitchClass;$('pitch-snap').value=asset.assistance.pitchSnap;
 const timeValue=String(asset.assistance.timeSnapTicks);if(![...$('time-snap').options].some(o=>o.value===timeValue))$('time-snap').add(new Option(`${timeValue} ticks（匯入設定）`,timeValue));$('time-snap').value=timeValue;
 $('bars').value=String(asset.lengthTicks/3840);$('loop-end').max=asset.lengthTicks/960;$('loop-start').max=asset.lengthTicks/960;
 $('loop-end').value=clamp(+$('loop-end').value,1,asset.lengthTicks/960);
 $('sounds').replaceChildren();
 const allPatches=[...asset.patches,...presets.filter(p=>!asset.patches.some(x=>x.id===p.id))];
 allPatches.forEach((p,i)=>{const b=document.createElement('button');b.dataset.patch=p.id;b.setAttribute('aria-pressed',p.id===currentTrack().patchId);b.title=p.extensions?.['codex.paint']?.description||'可攜式加法音色';const sw=document.createElement('span');sw.className='swatch';sw.style.setProperty('--swatch',['#b8694d','#7b9c91','#c49b47','#a6adb4','#7c8e80','#565b64','#b78378','#a29478','#426b72','#86718b'][i%10]);b.append(sw,document.createTextNode(p.name));b.onclick=safe(async()=>{change(a=>{if(!a.patches.some(x=>x.id===p.id))a.patches.push(clone(p));a.tracks.find(t=>t.id===trackId).patchId=p.id;});await engine.audition(64,currentPatch());});$('sounds').append(b);});
 $('patch-description').textContent=currentPatch().extensions?.['codex.paint']?.description||'以原檔可攜音色播放';
 $('tracks').replaceChildren();asset.tracks.forEach((t,i)=>{const b=document.createElement('button');b.textContent=t.name+(locked(asset,t.id)?' · 伴奏鎖定':'');b.style.borderLeft=`3px solid ${colors[i%colors.length]}`;b.setAttribute('aria-pressed',t.id===trackId);b.onclick=()=>{trackId=t.id;selected=[];sync();};b.ondblclick=()=>trackSettings(t);$('tracks').append(b);});$('add-track').disabled=asset.tracks.filter(t=>!locked(asset,t.id)).length>=8;
 harmonyUI?.sync();$('empty-hint').hidden=asset.notes.length>0;syncEditor();syncTransport();resize();
}
function syncTransport(){const playing=engine.playing;$('play').querySelector('span').textContent=playing?'暫停':'播放';$('play').setAttribute('aria-label',playing?'暫停旋律':'播放旋律');$('play').querySelector('path').setAttribute('d',playing?'M8 5h3v14H8ZM15 5h3v14h-3Z':'m9 5 11 7-11 7Z');}
function resize(){const wrap=canvas.parentElement;wrap.style.width=`${zoom*100}%`;const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);draw();}
function dims(){const r=canvas.getBoundingClientRect();return {w:r.width,h:r.height,left:35,right:r.width-22,top:30,bottom:r.height-25};}
const xAt=(tick,d)=>d.left+tick/asset.lengthTicks*(d.right-d.left),yAt=(pitch,d)=>d.bottom-(pitch-low)/24*(d.bottom-d.top);
function point(e){const r=canvas.getBoundingClientRect(),d=dims();return{x:clamp((e.clientX-r.left-d.left)/(d.right-d.left),0,1),y:clamp((e.clientY-r.top-d.top)/(d.bottom-d.top),0,1),pressure:e.pointerType==='pen'?(e.pressure||.5):.7};}
const pointTick=p=>clamp(Math.round(p.x*asset.lengthTicks),0,asset.lengthTicks-1);
const pointPitch=p=>guidePitch(asset,low+24-p.y*24,pointTick(p),{low,high:low+24});
function draw(){
 const d=dims();ctx.clearRect(0,0,d.w,d.h);ctx.font='10px Arial';
 for(let p=Math.ceil(low);p<=low+24;p++){
  const allow=asset.assistance.scaleIntervals.includes(((p-asset.assistance.rootPitchClass)%12+12)%12);ctx.strokeStyle=p%12===0?'#d3d8c9':allow?'#e4e7db':'#efefe6';ctx.lineWidth=p%12===0?.9:.6;const y=yAt(p,d);ctx.beginPath();ctx.moveTo(d.left,y);ctx.lineTo(d.right,y);ctx.stroke();
  if(p%12===0&&!harmonySettings(asset)?.hideNames){ctx.fillStyle='#899180';ctx.fillText(`C${Math.floor(p/12)-1}`,7,y+3);}
 }
 const gridStep=Math.max(960,Math.ceil(asset.lengthTicks/960/64)*960);
 for(let t=0;t<=asset.lengthTicks;t+=gridStep){const x=xAt(t,d),bar=t%3840===0;ctx.strokeStyle=bar?'#ccd2c1':'#e6e8dc';ctx.lineWidth=bar?1:.7;ctx.beginPath();ctx.moveTo(x,d.top);ctx.lineTo(x,d.bottom);ctx.stroke();if(bar){ctx.fillStyle='#8d9486';ctx.fillText(`${t/3840+1}`,x+4,16);}}
 if(raw)for(const s of asset.strokes??[]){ctx.strokeStyle='#a8afa040';ctx.lineWidth=1.5;ctx.beginPath();s.points.forEach((p,i)=>{const x=xAt(s.startTick+p.x*(s.endTick-s.startTick),d),y=yAt(s.pitchHigh-p.y*(s.pitchHigh-s.pitchLow),d);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
 harmonyUI?.overlay(ctx,d,{xAt,yAt,low});
 const guided=melodyGuide?.range();if(guided){ctx.fillStyle='#799c8a10';ctx.fillRect(xAt(guided.start,d),d.top,xAt(guided.start+guided.duration,d)-xAt(guided.start,d),d.bottom-d.top);}
 if(guideOverlay){ctx.save();ctx.globalAlpha=.65;ctx.strokeStyle='#426e8b';ctx.lineWidth=6;ctx.setLineDash([5,5]);for(const n of guideOverlay.notes){ctx.beginPath();const points=n.pitchCurve??[{tickOffset:0,semitones:0},{tickOffset:n.durationTicks,semitones:0}];points.forEach((p,i)=>{const x=xAt(n.startTick+p.tickOffset,d),y=yAt(n.pitch+p.semitones,d);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}ctx.restore();}
 const guide=creativeUI?.sketch();if(guide){ctx.fillStyle='#3b706510';for(let i=0;i<4;i++){const x=xAt(asset.lengthTicks*i/4,d);ctx.fillRect(x,d.top,(d.right-d.left)/4,d.bottom-d.top);ctx.fillStyle='#638171';ctx.fillText(guide[i+1],x+10,d.top+16);ctx.fillStyle=i%2?'#3b706508':'#3b706514';}}
 if(creativeOverlay){ctx.save();ctx.globalAlpha=.5;ctx.strokeStyle='#426e8b';ctx.lineWidth=6;ctx.setLineDash([5,5]);for(const n of creativeOverlay.notes){ctx.beginPath();ctx.moveTo(xAt(n.startTick,d),yAt(n.pitch,d));ctx.lineTo(xAt(n.startTick+n.durationTicks,d),yAt(n.pitch,d));ctx.stroke();}ctx.restore();}
 const shown=gesture?.candidate??asset;
 for(const n of shown.notes){
  const tr=asset.tracks.findIndex(t=>t.id===n.trackId),sel=selected.includes(n.id),c=colors[tr%colors.length];ctx.globalAlpha=n.trackId===trackId?(.45+.55*n.velocity):.36;ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=sel?8:5;ctx.lineCap='round';
  const pts=n.pitchCurve?.length?n.pitchCurve:[{tickOffset:0,semitones:0},{tickOffset:n.durationTicks,semitones:0}];ctx.beginPath();pts.forEach((p,i)=>{const x=xAt(n.startTick+p.tickOffset,d),y=yAt(n.pitch+p.semitones,d);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});if(pts.at(-1).tickOffset<n.durationTicks)ctx.lineTo(xAt(n.startTick+n.durationTicks,d),yAt(n.pitch+pts.at(-1).semitones,d));ctx.stroke();
  ctx.globalAlpha=1;ctx.beginPath();ctx.arc(xAt(n.startTick,d),yAt(n.pitch+curveAt(n,0),d),sel?4.5:3,0,Math.PI*2);ctx.fill();
  if(sel){ctx.strokeStyle='#faf8f0';ctx.lineWidth=1;ctx.stroke();ctx.fillRect(xAt(n.startTick+n.durationTicks,d)-2,yAt(n.pitch+curveAt(n,n.durationTicks),d)-5,4,10);}
 }
 if(gesture?.kind==='draw'){ctx.strokeStyle='#b85e4360';ctx.lineWidth=2;ctx.beginPath();gesture.points.forEach((p,i)=>{const x=xAt(p.x*asset.lengthTicks,d),y=yAt(low+24-p.y*24,d);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
 if(gesture?.kind==='box'){const a=gesture.first,b=gesture.last;ctx.fillStyle='#436f6a16';ctx.strokeStyle='#436f6a';ctx.lineWidth=1;ctx.fillRect(xAt(a.x*asset.lengthTicks,d),yAt(low+24-a.y*24,d),(b.x-a.x)*(d.right-d.left),(b.y-a.y)*(d.bottom-d.top));ctx.strokeRect(xAt(a.x*asset.lengthTicks,d),yAt(low+24-a.y*24,d),(b.x-a.x)*(d.right-d.left),(b.y-a.y)*(d.bottom-d.top));}
 if(document.activeElement===canvas){ctx.strokeStyle='#2f625b';ctx.lineWidth=1;const x=xAt(cursor.tick,d),y=yAt(cursor.pitch,d);ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(x+7,y);ctx.moveTo(x,y-7);ctx.lineTo(x,y+7);ctx.stroke();}
}
function hit(p){const d=dims(),tick=pointTick(p),pitch=low+24-p.y*24;return [...asset.notes].reverse().find(n=>n.trackId===trackId&&tick>=n.startTick-asset.lengthTicks*8/(d.right-d.left)&&tick<=n.startTick+n.durationTicks+asset.lengthTicks*8/(d.right-d.left)&&Math.abs(n.pitch+curveAt(n,clamp(tick-n.startTick,0,n.durationTicks))-pitch)<1);}
canvas.addEventListener('pointerdown',safe(async e=>{
 if(e.button!==0||gesture)return;if(harmonyUI?.recordStart(e,point(e)))return;if(locked(asset,trackId)){message('伴奏已鎖定，請選「新的旋律」圖層作畫。');return;}e.preventDefault();canvas.focus();canvas.setPointerCapture(e.pointerId);pauseEdit();const p=point(e);cursor={tick:pointTick(p),pitch:pointPitch(p)};
 if(e.clientY-canvas.getBoundingClientRect().top<25){engine.stop(false);engine.positionTick=cursor.tick;updatePlayhead();return;}
 if(tool==='draw'){
  const g={kind:'draw',id:e.pointerId,points:[p]};gesture=g;
  if($('live-preview').checked){await engine.unlock();if(gesture===g)engine.beginPreview(pointPitch(p),currentPatch());}
 }else if(tool==='erase')gesture={kind:'erase',id:e.pointerId,first:p,last:p,candidate:clone(asset)};
 else{const n=hit(p);if(n){if(!e.shiftKey&&!selected.includes(n.id))selected=[n.id];else if(e.shiftKey&&!selected.includes(n.id))selected.push(n.id);const d=dims();const atEnd=Math.abs(xAt(n.startTick+n.durationTicks,d)-xAt(pointTick(p),d))<10;gesture={kind:atEnd?'resize':'move',id:e.pointerId,first:p,last:p,candidate:clone(asset)};engine.audition(n.pitch,currentPatch()).catch(e=>message(e.message));}else{selected=[];gesture={kind:'box',id:e.pointerId,first:p,last:p};}syncEditor();}
 draw();
}));
canvas.addEventListener('pointermove',e=>{
 if(harmonyUI?.recordMove(e,point(e)))return;
 if(!gesture||gesture.id!==e.pointerId)return;const p=point(e),g=gesture;g.last=p;
 if(g.kind==='draw'){if(g.points.length<8192)g.points.push(p);engine.movePreview(pointPitch(p));}
 if(g.kind==='erase'){const a=pointTick(g.first),b=pointTick(p),pad=120;g.candidate={...clone(asset),notes:eraseRange(asset.notes,trackId,Math.max(0,Math.min(a,b)-pad),Math.min(asset.lengthTicks,Math.max(a,b)+pad))};}
 if(g.kind==='move'||g.kind==='resize'){
  const dt=Math.round((p.x-g.first.x)*asset.lengthTicks),dp=-(p.y-g.first.y)*24;g.candidate=clone(asset);
  for(const n of g.candidate.notes.filter(n=>selected.includes(n.id))){if(g.kind==='resize'){const duration=clamp(n.durationTicks+dt,1,asset.lengthTicks-n.startTick);const ratio=duration/n.durationTicks;n.durationTicks=duration;if(n.pitchCurve){const map=new Map(n.pitchCurve.map(p=>[Math.round(p.tickOffset*ratio),p.semitones]));n.pitchCurve=[...map].map(([tickOffset,semitones])=>({tickOffset,semitones}));}}else{n.startTick=clamp(n.startTick+dt,0,asset.lengthTicks-n.durationTicks);const bend=(n.pitchCurve??[]).map(p=>p.semitones);const min=Math.min(0,...bend),max=Math.max(0,...bend);n.pitch=clamp(snapPitch(n.pitch+dp,asset.assistance),-min,127-max);}}
 }
 draw();
});
function cancelGesture(){gesture=null;engine.endPreview();draw();}
canvas.addEventListener('pointercancel',cancelGesture);canvas.addEventListener('lostpointercapture',()=>{if(gesture)cancelGesture();});
canvas.addEventListener('pointerup',safe(e=>{
 if(harmonyUI?.recordEnd(e,point(e)))return;
 if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;gesture=null;engine.endPreview();
 if(g.kind==='draw'){
  const seed=crypto.getRandomValues(new Uint32Array(1))[0],stroke={id:uid('stroke'),trackId,brushId:brush,startTick:0,endTick:asset.lengthTicks,pitchLow:low,pitchHigh:low+24,points:g.points,extensions:{'codex.paint':{seed,assistance:clone(asset.assistance),density:+$('density').value,scatter:+$('scatter').value}}};
  const notes=guidedStroke(stroke,asset,{seed,density:+$('density').value,scatter:+$('scatter').value,velocity:+$('velocity').value/100});
  if(g.points.length===1&&$('live-preview').checked)engine.audition(notes[0].pitch,currentPatch()).catch(e=>message(e.message));
  const start=Math.min(...notes.map(n=>n.startTick)),end=Math.max(...notes.map(n=>n.startTick+n.durationTicks));change(a=>{a.notes=eraseRange(a.notes,trackId,start,end).concat(notes);(a.strokes??=[]).push(stroke);a.seed=seed;});
 }else if(g.kind==='box'){
  const a=g.first,b=g.last||a,loT=Math.min(a.x,b.x)*asset.lengthTicks,hiT=Math.max(a.x,b.x)*asset.lengthTicks,loP=low+24-Math.max(a.y,b.y)*24,hiP=low+24-Math.min(a.y,b.y)*24;
  selected=asset.notes.filter(n=>n.trackId===trackId&&n.startTick<=hiT&&n.startTick+n.durationTicks>=loT&&n.pitch>=loP&&n.pitch<=hiP).map(n=>n.id);syncEditor();draw();
 }else if(g.candidate){if(g.kind==='erase'&&JSON.stringify(g.candidate)===JSON.stringify(asset)){const p=g.last||g.first;g.candidate.notes=eraseRange(asset.notes,trackId,Math.max(0,pointTick(p)-120),Math.min(asset.lengthTicks,pointTick(p)+120));}commit(g.candidate);}
 if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);draw();
}));
function syncEditor(){
 $('editor').hidden=tool!=='select';$('selection-summary').textContent=`選取 ${selected.length} 個聲音`;
 const list=$('note-list');list.replaceChildren(new Option('選擇要編輯的聲音',''));
 asset.notes.forEach((n,i)=>list.add(new Option(`${i+1} · ${asset.tracks.find(t=>t.id===n.trackId).name} · ${(n.startTick/960).toFixed(2)} 拍`,n.id)));list.value=selected[0]||'';
 const n=asset.notes.find(n=>n.id===selected[0]&&!locked(asset,n.trackId));for(const id of ['note-start','note-duration','note-pitch','note-velocity','apply-note','listen-note','delete-note','copy-notes','variation'])$(id).disabled=!n;
 if(n){$('note-start').value=n.startTick/960;$('note-duration').value=n.durationTicks/960;$('note-pitch').value=n.pitch;$('note-velocity').value=n.velocity*100;}
}
function setTool(t){tool=t;cancelGesture();sync();}
$$('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));$$('[data-brush]').forEach(b=>b.onclick=()=>{brush=b.dataset.brush;tool='draw';sync();});
$$('[data-mode]').forEach(b=>b.onclick=()=>{change(a=>{const m=b.dataset.mode;a.assistance.mode=m;a.assistance.pitchSnap=m==='greenhouse'?'scale':m==='wild'?'chromatic':'off';a.assistance.timeSnapTicks=m==='zero-gravity'?0:240;});if(b.dataset.mode==='zero-gravity'){brush='ribbon';sync();}});
let titleEditing=false;
on('title','focus',()=>titleEditing=false);
on('title','input',()=>{if(!titleEditing){history.push(asset);titleEditing=true;}asset.title=$('title').value.trim()||'未命名的旋律';scheduleSave();$('undo').disabled=false;});
on('title','change',()=>{if(asset.title!==($('title').value.trim()||'未命名的旋律'))change(a=>a.title=$('title').value.trim()||'未命名的旋律');});
function restoreHistory(next){if(engine.playing&&(!(harmonySettings(next)?.live||melodyGuide?.live())||next.tempoBpm!==asset.tempoBpm||next.lengthTicks!==asset.lengthTicks))engine.pause();asset=next;if(engine.playing&&(harmonySettings(asset)?.live||melodyGuide?.live()))engine.update(asset).catch(e=>message(e.message));selected=[];scheduleSave();sync();}
on('undo','click',()=>restoreHistory(history.undo(asset)));on('redo','click',()=>restoreHistory(history.redo(asset)));
on('play','click',async()=>{if(engine.playing&&!engine.grooveOnly)engine.pause();else {const range=loopRange(),loop=$('loop').getAttribute('aria-pressed')==='true';await engine.play(asset,{from:loop?range.start:engine.positionTick,to:loop?range.end:asset.lengthTicks,loop});}syncTransport();});
function loopRange(){const start=clamp(Math.round((+$('loop-start').value-1)*960),0,asset.lengthTicks-1),end=clamp(Math.round(+$('loop-end').value*960),start+1,asset.lengthTicks);return{start,end};}
on('stop','click',()=>{engine.stop();syncTransport();updatePlayhead();});on('loop','click',()=>{const b=$('loop');b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');if(engine.playing){engine.pause();message('循環設定已更新，按播放繼續。');}});
on('tempo','change',()=>change(a=>a.tempoBpm=+$('tempo').value));on('tempo','input',()=>$('bpm').textContent=$('tempo').value);
on('volume','input',()=>{engine.setVolume(+$('volume').value/100);$('mute').setAttribute('aria-pressed','false');});on('mute','click',()=>{const muted=$('mute').getAttribute('aria-pressed')!=='true';$('mute').setAttribute('aria-pressed',muted);engine.setVolume(muted?0:+$('volume').value/100);});
on('enable-audio','click',async()=>{await engine.unlock();message('聲音已啟用。畫一筆，或按播放。');});on('audition-patch','click',()=>engine.audition(64,currentPatch()));
on('advanced','click',()=>{$('advanced-panel').hidden=!$('advanced-panel').hidden;$('advanced').setAttribute('aria-expanded',!$('advanced-panel').hidden);});on('raw','click',()=>{raw=!raw;$('raw').setAttribute('aria-pressed',raw);draw();});
$('scale').add(new Option('匯入的自訂色票',-1));scales.forEach((s,i)=>$('scale').add(new Option(s[0],i)));['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'].forEach((s,i)=>$('root').add(new Option(s,i)));
on('scale','change',()=>{if(+$('scale').value>=0)change(a=>a.assistance.scaleIntervals=clone(scales[+$('scale').value][1]));});on('root','change',()=>change(a=>a.assistance.rootPitchClass=+$('root').value));
on('pitch-snap','change',()=>change(a=>a.assistance.pitchSnap=$('pitch-snap').value));on('time-snap','change',()=>change(a=>a.assistance.timeSnapTicks=+$('time-snap').value));
on('preview-scale','click',async()=>{const a=blank('色票試聽');a.lengthTicks=7680;a.tempoBpm=120;a.patches=clone(asset.patches);a.tracks[0].patchId=currentPatch().id;const values=[60,64,67,69,65,62,60];a.notes=values.map((p,i)=>({id:uid(),trackId:'lead',startTick:i*480,durationTicks:400,pitch:snapPitch(p,asset.assistance),velocity:.65}));await engine.play(a);});
on('bars','change',()=>{const length=+$('bars').value*3840;if(asset.notes.some(n=>n.startTick+n.durationTicks>length))confirmAction('縮短片段？','超出結尾的音符與筆跡會被裁切，可以復原。',()=>resizeClip(length));else resizeClip(length);});
function resizeClip(length){change(a=>{a.lengthTicks=length;a.notes=a.notes.map(n=>sliceNote(n,0,length)).filter(Boolean);a.strokes=(a.strokes??[]).filter(s=>s.endTick<=length);const ids=new Set(a.strokes.map(s=>s.id));a.notes.forEach(n=>{if(n.sourceStrokeId&&!ids.has(n.sourceStrokeId))delete n.sourceStrokeId;});});$('loop-end').value=length/960;}
on('range','change',()=>{low=+$('range').value;draw();});on('zoom','change',()=>{zoom=+$('zoom').value;resize();});
on('metronome','change',()=>engine.metro=$('metronome').checked);on('metro-volume','input',()=>engine.metroGain=+$('metro-volume').value/100);
on('clear','click',()=>confirmAction('清空這張畫布？','清空可編輯的旋律；鎖定伴奏保留。可以用復原找回。',()=>change(a=>{a.notes=a.notes.filter(n=>locked(a,n.trackId));a.strokes=(a.strokes??[]).filter(s=>locked(a,s.trackId));})));
on('add-track','click',()=>{const id=uid('track');change(a=>{const patch=presets[(a.tracks.length*3)%presets.length];if(!a.patches.some(p=>p.id===patch.id))a.patches.push(clone(patch));a.tracks.push({id,name:`第 ${a.tracks.length+1} 層`,patchId:patch.id,gain:.7});});trackId=id;sync();});
on('note-list','change',()=>{selected=$('note-list').value?[$('note-list').value]:[];const n=asset.notes.find(n=>n.id===selected[0]);if(n)trackId=n.trackId;syncEditor();draw();});
on('apply-note','click',()=>{const id=selected[0];change(a=>{const n=a.notes.find(n=>n.id===id),duration=Math.round(+$('note-duration').value*960),start=Math.round(+$('note-start').value*960);if(!Number.isFinite(duration)||duration<1||start<0||start+duration>a.lengthTicks)throw Error('音符時間超出片段範圍');const ratio=duration/n.durationTicks;if(n.pitchCurve){const map=new Map(n.pitchCurve.map(p=>[Math.round(p.tickOffset*ratio),p.semitones]));n.pitchCurve=[...map].map(([tickOffset,semitones])=>({tickOffset,semitones}));}Object.assign(n,{startTick:start,durationTicks:duration,pitch:+$('note-pitch').value,velocity:+$('note-velocity').value/100});});});
on('listen-note','click',async()=>{const n=asset.notes.find(n=>n.id===selected[0]);if(!n)return;const a=clone(asset);a.notes=[{...clone(n),startTick:0}];a.lengthTicks=n.durationTicks;await engine.play(a);});
on('delete-note','click',()=>change(a=>a.notes=a.notes.filter(n=>!selected.includes(n.id))));on('deselect','click',()=>{selected=[];syncEditor();draw();});on('all-track','click',()=>{selected=asset.notes.filter(n=>n.trackId===trackId).map(n=>n.id);syncEditor();draw();});
on('copy-notes','click',()=>{const ns=asset.notes.filter(n=>selected.includes(n.id));const span=Math.max(...ns.map(n=>n.startTick+n.durationTicks))-Math.min(...ns.map(n=>n.startTick));if(ns.some(n=>n.startTick+span+n.durationTicks>asset.lengthTicks))throw Error('後方留白不足；請先延長片段。');change(a=>a.notes.push(...ns.map(n=>({...clone(n),id:uid(),startTick:n.startTick+span}))));});
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function modal(title,description=''){engine.endPreview();$('dialog').dataset.tone=/刪除|清空|縮短/.test(title)?'caution':'default';$('dialog').setAttribute('aria-labelledby','dialog-title');const box=$('dialog-content');const heading=el('h2',title);heading.id='dialog-title';box.replaceChildren(heading);$('dialog').removeAttribute('aria-describedby');if(description){const desc=el('p',description);desc.id='dialog-description';box.append(desc);$('dialog').setAttribute('aria-describedby',desc.id);}if(!$('dialog').open)$('dialog').showModal();return box;}
function closeModal(){if(variation){engine.stop();variation=null;syncTransport();}$('dialog').close();}
on('close-dialog','click',closeModal);$('dialog').addEventListener('cancel',()=>{if(variation){engine.stop();variation=null;syncTransport();}});
function action(parent,label,fn,cls=''){const b=el('button',label,cls);b.addEventListener('click',safe(fn));parent.append(b);return b;}
function confirmAction(title,text,fn){const box=modal(title,text),row=el('div',undefined,'dialog-actions');box.append(row);action(row,'確認',async()=>{closeModal();await fn();},'dark');const cancelButton=action(row,'取消',()=>{$('dialog').close();sync();});queueMicrotask(()=>cancelButton.focus());}
function trackSettings(t){const box=modal('圖層設定','各層音量會保存在 WMF；音量設為 0 的圖層仍保留所有音符。');const name=el('input');name.value=t.name;name.maxLength=200;name.setAttribute('aria-label','圖層名稱');const label=el('label','圖層音量 '),gain=el('input');gain.type='range';gain.min=0;gain.max=100;gain.value=t.gain*100;label.append(gain);box.append(name,label);const mute=el('input'),solo=el('input');mute.type=solo.type='checkbox';mute.checked=!!t.extensions?.['codex.mix']?.mute;solo.checked=!!t.extensions?.['codex.mix']?.solo;const ml=el('label',' 靜音 '),sl=el('label',' 獨奏 ');ml.prepend(mute);sl.prepend(solo);box.append(ml,sl);const row=el('div',undefined,'dialog-actions');box.append(row);action(row,'套用',()=>{change(a=>{const track=a.tracks.find(x=>x.id===t.id);(track.extensions??={})['codex.mix']={mute:mute.checked,solo:solo.checked};track.name=name.value.trim()||'圖層';track.gain=+gain.value/100;});closeModal();},'dark');}
on('tracks','contextmenu',e=>{e.preventDefault();trackSettings(currentTrack());});
const layerSettings=el('button','圖層設定');layerSettings.id='track-settings';layerSettings.onclick=()=>trackSettings(currentTrack());$('add-track').after(layerSettings);
on('help','click',()=>{const box=modal('你的第一筆旋律','橫向是時間，縱向是音高。每次抬筆之間的空白，會成為真正的休止。');const list=el('ul');['鉛筆把線條變成音符；水平線延成長音。毛筆保留滑音；噴槍留下有疏密的短顆粒。','溫室靠齊色票，野生保留半音，無重力保留小數音高。切換只改下一筆。','選取／移動：點聲音或拖出範圍。拖曳移動、拖右端改長短，也可在下方輸入數值。','鍵盤：畫布方向鍵移動游標、Enter 加音。選取模式 Tab 輪選音符、方向鍵微移、Delete 刪除。Space 播放，Esc 停止。','點上方時間列可定位。雙擊圖層名稱或按圖層設定調音量。一般編輯會暫停；勾選「邊播邊畫」則在後續循環聽新筆畫。','同一層的重疊筆觸會局部覆蓋舊音；其他圖層不變。原始筆跡可在「筆跡」疊圖查看。','WMF 保留可編輯作品。WAV 保留聲音。MIDI 保留近似音符，無法保存完整滑音與音色。'].forEach(s=>list.append(el('li',s)));box.append(list);});
on('library','click',showLibrary);
async function showLibrary(){await persist();const box=modal('你的作品庫','作品只存在本機瀏覽器。匯入會另存一份，原本作品會先保存。');const row=el('div',undefined,'dialog-actions');box.append(row);action(row,'＋ 新作品',async()=>{await replace(blank());closeModal();});action(row,'複製目前作品',async()=>{const a=clone(asset);a.id=uid('work');a.title+=' · 副本';await replace(a);closeModal();});action(row,'匯入 WMF',()=>$('file-input').click());if(!db){box.append(el('p','本機儲存目前不可用；請匯出 WMF 備份。'));return;}
 const projects=(await listProjects(db)).sort((a,b)=>b.updated-a.updated);
 for(const project of projects){const r=el('div',undefined,'project-row'),title=el('span',project.asset.title);title.append(el('small',`${project.asset.notes.length} 個聲音 · ${new Date(project.updated).toLocaleString('zh-TW')}`));r.append(title);action(r,'開啟',async()=>{validateAsset(project.asset,schema);await replace(project.asset,project.key);closeModal();});action(r,'刪除',()=>confirmAction('刪除這份作品？',project.asset.title,async()=>{await deleteProject(db,project.key);if(project.key===projectKey){projectKey=uid('local');asset=blank();history=new History();selected=[];trackId='lead';sync();}await showLibrary();}));box.append(r);}
}
on('file-input','change',async()=>{const file=$('file-input').files[0];$('file-input').value='';if(!file)return;if(file.size>10*1024*1024)throw Error('檔案超過 10 MiB');const next=importWild(await file.text(),schema);if(Object.keys(next.extensions??{}).some(k=>/groove|drum|rhythm/i.test(k)&&k!=='codex.groove'))message('此檔有額外鼓點設定，目前無法還原；旋律可正常播放，原設定會保留。');const box=modal('匯入預覽',`${next.title} · ${next.notes.length} 個聲音 · ${next.tracks.length} 個圖層 · ${ticksToSeconds(next.lengthTicks,next.tempoBpm).toFixed(2)} 秒`);box.append(el('p','使用檔案的可攜加法音色播放；其他實作的豐富音色效果可能近似。原始筆觸與所有 extensions 都會保留。'));const row=el('div',undefined,'dialog-actions');box.append(row);action(row,'另存並開啟',async()=>{await replace(next);closeModal();},'dark');action(row,'取消',closeModal);});
function download(bytes,name,type){const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type});const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
let exportRendering=false;
const filename=()=>asset.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,100)||'melody';
on('export','click',()=>{const box=modal('把旋律帶走','每一種檔案，都保留作品不同的可能。音訊匯出所有圖層，依各層音量與固定保守總增益渲染，不含節拍參考；監聽音量不改輸出。');const melodyCheck=el('input');melodyCheck.type='checkbox';const scopeLabel=el('label','只匯出旋律（排除伴奏） ');scopeLabel.append(melodyCheck);box.append(scopeLabel);const output=()=>melodyCheck.checked?melodyOnly(asset):asset;
 const include=el('input');include.type='checkbox';include.id='include-groove';const label=el('label','包含目前鼓點（預設不含；節拍器永不匯出） ');label.append(include);box.append(label);const summary=el('p');const updateScope=()=>{const a=output();summary.textContent='匯出聲部：'+a.tracks.map(t=>t.name).join('、')+'；WAV '+(include.checked?'含目前鼓點':'不含鼓點')+'。WMF 保留原鼓點設定供之後編輯；MIDI 不含鼓點。';};melodyCheck.onchange=include.onchange=updateScope;updateScope();box.append(summary);const row=el('div',undefined,'export-options');box.append(row);
 const format=(title,desc,fn)=>{const b=action(row,'',fn);b.append(el('strong',title),el('span',desc));return b;};
 format('WMF','完整筆觸、音符與滑音。可重新編輯。',()=>{validateAsset(output(),schema);download(exportWild(output()),filename()+'.wild.json','application/json');message('已下載可編輯的 WMF');});
 format('WAV','真正可聆聽的聲音。44.1 kHz / 16-bit 單聲道。',async()=>{if(exportRendering){message('聲音正在渲染中，請稍候。');return;}exportRendering=true;try{engine.stop();message('正在離線渲染聲音…');const snap=clone(output()),name=filename(),r=await renderAsync(snap,{includeGroove:include.checked});download(wavBytes(r),name+'.wav','audio/wav');message(`WAV 已完成 · ${r.duration.toFixed(2)} 秒 · peak ${r.peak.toFixed(3)}`);}finally{exportRendering=false;}});
 format('MIDI','所有旋律軌；靜音／獨奏不套用。音色與連續滑音會近似。',()=>{const run=()=>download(midiBytes(output()),filename()+'.mid','audio/midi');if(midiLoss(output()))confirmAction('匯出近似 MIDI？','小數音高會取最近半音，滑音曲線與合成音色不會保留。原作品不變；WMF 與 WAV 可保留完整曲線。',run);else run();});
});
on('examples','click',()=>{const box=modal('借一點靈感，繼續畫','這些都是可拆解、修改、另存的新素材。開啟前會先保存目前作品。');for(const [i,a]of examples().entries()){const row=el('div',undefined,'project-row'),span=el('span',a.title);span.append(el('small',['琥珀琴 · 動機與留白','雙圖層 · 切分與轉折','自由音高 · 連續滑音'][i]));row.append(span);action(row,'開啟',async()=>{await replace(a);closeModal();});box.append(row);}});
on('variation','click',()=>{if(!selected.length)return;const original=clone(asset),box=modal('比較一個局部變化','只改選取的聲音。先聽，喜歡才套用；取消會保留原作。');variation={candidate:clone(asset)};const select=el('select');select.id='variation-method';select.setAttribute('aria-label','變化方法');[['up','往上兩階'],['down','往下兩階'],['mirror','上下倒影'],['soft','放輕力道'],['h-hold','跟著和聲走：保持原音'],['h-near','跟著和聲走：貼近色帶'],['h-glide','跟著和聲走：連續滑動']].forEach(([v,t])=>select.add(new Option(t,v)));box.append(select);const make=()=>{variation.candidate=select.value.startsWith('h-')?followHarmonyNotes(original,selected,select.value==='h-hold'?'hold':select.value==='h-glide'?'glide':'near'):{...clone(original),notes:transformNotes(original.notes,selected,select.value)};validateAsset(variation.candidate,schema);};make();select.onchange=safe(make);const row=el('div',undefined,'dialog-actions');box.append(row);action(row,'聽原作',()=>engine.play(original));action(row,'聽變化',()=>engine.play(variation.candidate));action(row,'套用變化',()=>{make();const a=variation.candidate;engine.stop();variation=null;commit(a);closeModal();},'dark');action(row,'取消',closeModal);});
canvas.addEventListener('keyup',e=>harmonyUI?.recordKey(e,cursor.pitch,true));
canvas.addEventListener('keydown',safe(e=>{
 if(harmonyUI?.recordKey(e,cursor.pitch))return;
 if(e.key==='Tab'&&tool==='select'&&asset.notes.length){if(e.shiftKey)return;e.preventDefault();const ns=asset.notes.filter(n=>n.trackId===trackId);if(!ns.length)return;const i=ns.findIndex(n=>n.id===selected[0]);selected=[ns[(i+1)%ns.length].id];syncEditor();draw();return;}
 const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'];if(!keys.includes(e.key))return;e.preventDefault();
 if(locked(asset,trackId)){message('請選旋律圖層；伴奏鎖定中。');return;}
 if(tool==='select'&&selected.length&&e.key!=='Enter'){
  change(a=>{for(const n of a.notes.filter(n=>selected.includes(n.id))){if(e.key==='ArrowLeft'||e.key==='ArrowRight')n.startTick=clamp(n.startTick+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?240:30),0,a.lengthTicks-n.durationTicks);else n.pitch+= (e.key==='ArrowUp'?1:-1)*(e.shiftKey?.1:1);}});return;
 }
 if(e.key==='ArrowLeft')cursor.tick=clamp(cursor.tick-240,0,asset.lengthTicks-1);if(e.key==='ArrowRight')cursor.tick=clamp(cursor.tick+240,0,asset.lengthTicks-1);if(e.key==='ArrowUp')cursor.pitch=clamp(cursor.pitch+(e.shiftKey?.1:1),0,127);if(e.key==='ArrowDown')cursor.pitch=clamp(cursor.pitch-(e.shiftKey?.1:1),0,127);
 if(e.key==='Enter'){const n={id:uid(),trackId,startTick:cursor.tick,durationTicks:Math.min(240,asset.lengthTicks-cursor.tick),pitch:guidePitch(asset,cursor.pitch,cursor.tick),velocity:+$('velocity').value/100};change(a=>{a.notes=eraseRange(a.notes,trackId,n.startTick,n.startTick+n.durationTicks).concat(n);});engine.audition(n.pitch,currentPatch()).catch(e=>message(e.message));}
 draw();
}));
document.addEventListener('keydown',e=>{
 if(document.querySelector('.quick-dice[open]'))return;const typing=e.target.matches('input,textarea,select')||e.target.isContentEditable;if(typing)return;if(e.code==='Space'&&e.target.closest('button,a,summary'))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click();return;}
 if(e.key==='Escape'){cancelGesture();engine.stop();syncTransport();return;}
 if($('dialog').open)return;
 if(e.code==='Space'){e.preventDefault();$('play').click();}
 if((e.key==='Delete'||e.key==='Backspace')&&selected.length){e.preventDefault();$('delete-note').click();}
});
canvas.addEventListener('focus',draw);canvas.addEventListener('blur',draw);
function updatePlayhead(){const tick=engine.position(),d=dims();$('playhead').style.display=engine.playing||tick>0?'block':'none';$('playhead').style.left=xAt(tick,d)+'px';const sec=ticksToSeconds(tick,asset.tempoBpm);$('time-display').textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(Math.floor(sec%60)).padStart(2,'0')}`;}
let lastHarmonyRegion=null;function frame(){const g=harmonySettings(asset);const region=g?.currentOnly?g.regions.find(r=>engine.position()>=r.startTick&&engine.position()<r.endTick):null;if(region!==lastHarmonyRegion){lastHarmonyRegion=region;draw();}updatePlayhead();harmonyUI?.frame();melodyGuide?.frame();requestAnimationFrame(frame);}requestAnimationFrame(frame);
new ResizeObserver(resize).observe($('canvas').parentElement.parentElement);
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelGesture();if(engine.playing)engine.pause();persist().catch(()=>{});syncTransport();}});
window.addEventListener('pagehide',()=>engine.stop());
try{db=await openStore();const projects=(await listProjects(db)).sort((a,b)=>b.updated-a.updated);if(projects.length){validateAsset(projects[0].asset,schema);asset=projects[0].asset;projectKey=projects[0].key;trackId=asset.tracks[0].id;}$('save-state').textContent='已存於本機';}catch(e){$('save-state').textContent='儲存不可用 · 請下載 WMF';message(e.message);}
creativeUI=installCreative({get:()=>asset,commit,engine,message,draw,overlay:d=>{creativeOverlay=d;$('empty-hint').hidden=!!d||asset.notes.length>0;draw();},cursor:()=>engine.positionTick||0,track:()=>trackId,reference:()=>asset.notes.filter(n=>selected.includes(n.id))});
harmonyUI=installHarmony({get:()=>asset,commit,replace,persist,engine,message,modal,action,closeModal,draw,schema,canvas,selectTrack:id=>{trackId=id;selected=[];sync();},pointPitch:p=>low+24-p.y*24});
melodyGuide=await installMelodyGuide({get:()=>asset,key:()=>projectKey,commit,replace,persist,engine,schema,message,canvas,modal,action,closeModal,
 track:()=>trackId,selectTrack:id=>{if(asset.tracks.some(t=>t.id===id)&&!locked(asset,id)){trackId=id;selected=[];sync();}},cancelGesture,
 captureView:()=>({zoom,low,tool}),restoreView:view=>{guideFocus=null;guideOverlay=null;if(view){zoom=view.zoom;low=view.low;tool=view.tool;}sync();},
 focusRange:(range,id)=>{guideFocus=range;if(id&&asset.tracks.some(t=>t.id===id)&&!locked(asset,id)){trackId=id;selected=[];}tool='draw';if(range){const maxZoom=Math.max(1,8192/(Math.max(1,canvas.parentElement.parentElement.clientWidth)*(window.devicePixelRatio||1)));zoom=Math.min(maxZoom,32,Math.max(1,asset.lengthTicks/range.duration));cursor.tick=range.start;const ns=asset.notes.filter(n=>n.trackId===trackId&&n.startTick>=range.start&&n.startTick<range.start+range.duration);if(ns.length){const center=ns.reduce((v,n)=>v+n.pitch,0)/ns.length;low=clamp(Math.floor(center/12)*12-12,0,103);cursor.pitch=clamp(center,low,low+24);}}else zoom=1;sync();const d=dims();document.querySelector('.canvas-scroll').scrollLeft=range?Math.max(0,xAt(range.start,d)-35):0;},
 overlay:c=>{guideOverlay=c?{notes:c.next.notes.filter(n=>!locked(c.next,n.trackId))}:null;draw();},
 recording:()=>harmonyUI.recordState(),captureTake:()=>harmonyUI.captureTake(),restoreTake:value=>harmonyUI.restoreTake(value),finishRecording:()=>harmonyUI.finishRecording(),
 download:(text,name)=>download(text,name,'application/json')
});
$('loop-start').value=1;$('loop-end').value=asset.lengthTicks/960;sync();if(db)await persist();

const handoff=new URL(location.href).searchParams.get('handoff');if(handoff){try{const incoming=await receiveAsset(handoff,'melody');validateAsset(incoming,schema);harmonyUI.receive(incoming);window.history.replaceState(null,'',location.pathname+location.hash);}catch(error){message(error.message+'；仍可使用 WMF 檔案匯入。');}}
installChoiceControls({stopPreview:()=>{engine.stop();syncTransport();message('參考試聽已結束，作品未改。');},preview:async(id,value)=>{
 engine.stop();
 if(id==='creative-patch'){const p=presets.find(p=>p.id===value);if(p)await engine.audition(64,p);}
 else if(id==='groove-choice'){const a=clone(asset);a.notes=[];(a.extensions??={})['codex.groove']={...clone(visualGrooves.find(g=>g.id===value)),version:1,enabled:true,volume:.35};await engine.play(a,{from:0,to:Math.min(a.lengthTicks,3840)});}
 else if(id==='metro-voice'){await engine.unlock();const prior=engine.metroVoice;engine.metroVoice=value;engine.click(engine.ctx.currentTime);engine.metroVoice=prior;}
 else {const a=clone(asset);let options={seed:777,trackId,anchor:60,lengthTicks:Math.min(3840,a.lengthTicks)};if(id==='dice-character')options.character=+value;if(id==='stamp-choice')options.stamp=visualStamps.find(s=>s.id===value);if(id==='scale')a.assistance.scaleIntervals=clone(scales[+value][1]);const d=makeVisualCandidate(a,options),sample=adoptVisualCandidate(a,d);sample.notes=clone(d.notes);if(sample.extensions)delete sample.extensions['codex.groove'];await engine.play(sample,{from:0,to:Math.min(3840,sample.lengthTicks)});}

}});

installQuickDice({notify:message,melody:true,anchor:'#melody-guide-open',beforeOpen:()=>{const r=harmonyUI.recordState();if(r.recording||r.pending)throw Error('先留下或丟掉目前的即興 take，再開快速骰子。');},beforeAdopt:()=>melodyGuide.close(),preview:a=>engine.play(a,{loop:false}),stop:()=>engine.stop(),validate:d=>validateAsset(d.asset,schema),adopt:async d=>{await replace(d.asset);if(!await persist())throw Error('請下載 WMF 備份，本機保存不可用。');}});

installCollageLink({host:document.querySelector('.topbar nav'),get:()=>clone(asset),persist,notify:message});

installCurator({schema,base:'./',host:document.querySelector('.topbar nav'),notify:message,beforeOpen:()=>{const r=harmonyUI.recordState();if(r.recording||r.pending)throw Error('先留下或放下目前的即興錄音，再探索素材。');},stop:()=>{engine.stop();creativeUI?.cancel();},persist,download:(text,name)=>download(text,name,'application/json'),adoptLabel:e=>['stamp','dice'].includes(e.type)?'把完整素材加入目前圖層':e.type==='groove'?'讓這組鼓點陪目前作品':e.type==='tone'?'將此音色用在目前圖層':e.type==='sketch'?'留下這張創作底稿':'另開伴奏新作（原作先保存）',adopt:async(e,{seed})=>{if(['stamp','dice'].includes(e.type)){if(locked(asset,trackId))throw Error('伴奏已鎖定，請先選自己的旋律圖層');commit(stampInto(asset,e,{trackId,startTick:Math.floor((engine.positionTick||0)/960)*960,seed}));}else if(e.type==='groove'){const a=clone(asset);(a.extensions??={})['codex.groove']={...clone(e.material),version:1,enabled:true,volume:.28,swing:0};commit(a);}else if(e.type==='tone'){if(locked(asset,trackId))throw Error('伴奏音色已鎖定，請先選旋律圖層');const a=clone(asset),patch=clone(e.material);if(a.patches.some(p=>p.id===patch.id&&JSON.stringify(p)!==JSON.stringify(patch)))patch.id=uid('library-tone');if(!a.patches.some(p=>p.id===patch.id))a.patches.push(patch);a.tracks.find(t=>t.id===trackId).patchId=patch.id;commit(a);}else if(e.type==='sketch'){const a=clone(asset);(a.extensions??={})['codex.sketch']={id:e.new?String(8+Number(e.id.slice(-2))-1):e.id.replace('legacy-','')};a.extensions['codex.librarySketch']={version:1,id:e.id,labels:e.material.labels??e.description.split(' → '),density:e.material.density??[.6,.2,.8,.4]};commit(a);}else{const source=entryAsset(e,{seed}),ids=source.tracks.filter(t=>source.notes.some(n=>n.trackId===t.id)).map(t=>t.id),a=libraryBackdrop(asset,source,ids,{newWork:true});a.assistance={...a.assistance,mode:'greenhouse',pitchSnap:'scale',timeSnapTicks:240,scaleIntervals:[0,2,4,7,9]};await replace(a);trackId=a.tracks.at(-1).id;sync();}}});

await installRhythmBridge({host:document.querySelector('#groove-panel')??document.querySelector('.topbar nav'),target:'01',base:'./',get:()=>({groove:asset.extensions?.['codex.groove'],backing:clone(asset)}),set:groove=>{const a=clone(asset);(a.extensions??={})['codex.groove']=groove;commit(a);},notify:message,persist});

const rhythmMelodyTicket=new URL(location.href).searchParams.get('rhythmMelody');if(rhythmMelodyTicket)try{const incoming=await receiveAsset(rhythmMelodyTicket,'rhythm-melody-01');validateAsset(incoming,schema);const box=modal('節奏長出的旋律',incoming.notes.length+' 個可編輯音符。保留原始離格起音；原作品先保存。');action(box,'另開並接著畫',async()=>{await replace(incoming);closeModal();},'dark');action(box,'取消',closeModal);window.history.replaceState(null,'',location.pathname+location.hash);}catch(e){message(e.message+'；也可匯入 WMF。');}

await installGardenBridge({host:document.querySelector('.topbar nav'),get:()=>asset,set:commit,replace,persist,notify:message,schema,target:'01',base:'./',selected:()=>selected});
