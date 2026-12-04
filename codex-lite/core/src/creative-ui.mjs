import {settings as harmonySettings,melodyOnly} from './harmony-context.mjs?v=1.3.2-6114aaafbe80';
import {allCharacters as characters,allStamps as stamps,allSketches as sketches,candidate,acceptCandidate,fingerprint} from './creative.mjs?v=1.3.2-6114aaafbe80';
import {allGrooves as grooves} from './groove.mjs?v=1.3.2-6114aaafbe80';
import {clone,allPresets as presets} from './domain.mjs?v=1.3.2-6114aaafbe80';
export function installCreative(api){
 const {get,commit,engine,message,overlay,draw}=api;
 const panel=document.createElement('section');panel.className='creative-panel';panel.innerHTML=`<div class="creative-entry"><button id="inspire-open">給我靈感</button><button id="stamp-open">蓋個印章</button><button id="groove-open">律動夥伴</button><label>音樂底稿 <select id="sketch-choice"><option value="">不顯示</option></select></label></div>
 <div id="creative-tools" hidden><p class="caption">候選尚未加入作品。可先聽，喜歡才留下；預聽會暫停原播放，結束後請按播放繼續。</p><div class="settings-grid">
 <label>性格<select id="dice-character"></select></label><label>印章<select id="stamp-choice"><option value="">使用骰子</option></select></label><label>用途<select id="creative-intent"><option>靈感</option><option>接續</option><option>回應</option><option>裝飾</option><option>變奏</option></select></label>
 </div><details><summary>位置、音色與搭配設定</summary><div class="settings-grid"><label>開始（拍）<input id="creative-start" type="number" min="0" step=".01" value="0"></label><label>長度<select id="creative-length"><option value="1920">半小節</option><option value="3840" selected>一小節</option><option value="7680">兩小節</option></select></label><label>高低錨點<input id="creative-anchor" type="number" min="12" max="100" step=".1" value="60"></label><label>音色<select id="creative-patch"><option value="">依圖層</option></select></label><label>力道<input id="creative-velocity" type="range" min="20" max="120" value="100"></label>
 <label class="check"><input id="creative-harmony" type="checkbox" checked>隨和聲適配（關閉比較原型）</label><label class="check"><input id="creative-magnet" type="checkbox" checked>語境磁力（音域／疏密）</label><label>放置方式<select id="creative-mode"><option>疊加</option><option>取代</option></select></label></div>
 </details><p id="candidate-state" role="status">按「再來一筆」產生候選</p><div class="dialog-actions"><button id="creative-reroll">再來一筆</button><button id="creative-solo">只聽這一筆</button><button id="creative-together">放進作品聽</button><button id="creative-accept" class="dark">留下這一筆</button><button id="creative-cancel">取消候選</button></div></div>
 <div id="groove-tools" hidden><p class="caption">鼓點是參考聲，與旋律共用時鐘；切換設定會暫停，請重新播放。局部循環從區域起點重新起拍。</p><div class="settings-grid"><label>鼓點<select id="groove-choice"></select></label><label class="check"><input id="groove-enabled" type="checkbox">加入律動</label><label>鼓點音量<input id="groove-gain" type="range" min="0" max="70" value="35"></label><label>鬆緊<input id="groove-swing" type="range" min="0" max="40" value="0"></label><button id="groove-only">只聽鼓點／繪畫待機</button><button id="melody-only">只聽旋律</button><label class="check"><input id="creative-metro" type="checkbox">開啟節拍器</label><label>節拍聲<select id="metro-voice"><option value="electronic">電子短音</option><option value="wood">木質敲擊</option><option value="heart">柔和心跳</option><option value="visual">無聲視覺</option></select></label><output id="beat-light" aria-label="目前拍點">待機</output></div></div>`;
 document.querySelector('.workspace').before(panel);const $=id=>panel.querySelector('#'+id);let draft=null,seed=1,snapshot='',sketch='';
 const safe=fn=>async()=>{try{await fn();}catch(e){message(e.message);}};
 const on=(id,fn,event='click')=>$(id).addEventListener(event,safe(fn));
 const options=(id,items)=>items.forEach(([value,text])=>$(id).add(new Option(text,value)));
 options('dice-character',characters.map((s,i)=>[i,s]));options('stamp-choice',stamps.map(s=>[s.id,`${s.role} · ${s.name}`]));options('creative-patch',presets.map(p=>[p.id,p.name]));options('groove-choice',grooves.map(p=>[p.id,p.name]));options('sketch-choice',sketches.map((s,i)=>[i,s[0]]));
 const invalidate=()=>{if(draft){draft=null;overlay(null);if(!harmonySettings(get())?.live)engine.stop();$('candidate-state').textContent='作品或設定已變更，請重新產生候選。';}};
 function cancel(){draft=null;engine.stop();overlay(null);$('candidate-state').textContent='候選已取消，原作品未改。';}
 function generate(reroll=true){if(reroll||!draft)seed=crypto.getRandomValues(new Uint32Array(1))[0];engine.stop();draft=candidate(get(),{seed,character:+$('dice-character').value,stamp:stamps.find(s=>s.id===$('stamp-choice').value),startTick:Math.round(+$('creative-start').value*960),lengthTicks:+$('creative-length').value,anchor:+$('creative-anchor').value,trackId:api.track(),patchId:$('creative-patch').value||null,magnet:$('creative-magnet').checked,velocity:+$('creative-velocity').value/100,intent:$('creative-intent').value,reference:api.reference(),harmony:$('creative-harmony').checked});snapshot=fingerprint(get());overlay(draft);$('candidate-state').textContent=`預覽：${draft.name} · ${draft.role} · ${draft.notes.length} 個音 · ${draft.newTrack?'會新增「'+draft.role+'」圖層':'目前圖層'} · ${draft.patch.name}`;}
 on('inspire-open',()=>{$('creative-tools').hidden=false;$('stamp-choice').value='';$('creative-start').value=Math.floor(api.cursor()/960);generate();});
 on('stamp-open',()=>{$('creative-tools').hidden=false;$('stamp-choice').value=stamps[0].id;generate();});
 on('creative-reroll',()=>generate());
 for(const id of ['dice-character','stamp-choice','creative-intent','creative-start','creative-length','creative-anchor','creative-patch','creative-velocity','creative-magnet','creative-harmony'])on(id,()=>generate(false),'change');
 const audition=async solo=>{if(!draft)throw Error('先產生一筆候選');let a=acceptCandidate(get(),draft,$('creative-mode').value);if(solo)a.notes=clone(draft.notes);await engine.play(a,{from:0,to:a.lengthTicks});};
 on('creative-solo',()=>audition(true));on('creative-together',()=>audition(false));
 on('creative-accept',()=>{if(!draft)throw Error('先產生候選');const result=acceptCandidate(get(),draft,$('creative-mode').value);draft=null;overlay(null);commit(result);$('candidate-state').textContent='已留下，可直接選取音符修改，或復原。';});on('creative-cancel',cancel);
 on('groove-open',()=>{$('groove-tools').hidden=!$('groove-tools').hidden;loadSettings();});
 function settings(){const p=grooves.find(p=>p.id===$('groove-choice').value);return {...clone(p),version:1,enabled:$('groove-enabled').checked,volume:+$('groove-gain').value/100,swing:+$('groove-swing').value/100};}
 function saveSettings(){if(engine.playing)engine.pause();const a=clone(get());(a.extensions??={})['codex.groove']=settings();commit(a);}
 function loadSettings(){$('sketch-choice').value=get().extensions?.['codex.sketch']?.id??'';const s=get().extensions?.['codex.groove'];$('groove-choice').value=grooves.some(g=>g.id===s?.id)?s.id:grooves[0].id;$('groove-enabled').checked=!!s?.enabled;$('groove-gain').value=(s?.volume??.35)*100;$('groove-swing').value=(s?.swing??0)*100;}
 for(const id of ['groove-choice','groove-enabled','groove-gain','groove-swing'])on(id,saveSettings,'change');
 on('groove-only',async()=>{$('groove-enabled').checked=true;saveSettings();await engine.play(get(),{loop:true,grooveOnly:true});message('只有鼓點在播放；可以繼續畫，按整體播放聽旋律。');});
 on('melody-only',async()=>{const a=melodyOnly(get());delete a.extensions?.['codex.groove'];await engine.play(a);});
 on('creative-metro',()=>{engine.metro=$('creative-metro').checked;document.getElementById('metronome').checked=engine.metro;},'change');
 on('metro-voice',()=>engine.metroVoice=$('metro-voice').value,'change');
 on('sketch-choice',()=>{sketch=$('sketch-choice').value;const a=clone(get());(a.extensions??={})['codex.sketch']={id:sketch};commit(a);draw();},'change');
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&draft)cancel();});
 // Candidate invalidation is driven by actual project changes, never by playback.
 let signature=fingerprint(get());document.addEventListener('paint:change',()=>{const next=fingerprint(get());if(next!==signature){signature=next;if(draft&&snapshot!==next)invalidate();loadSettings();}});loadSettings();setInterval(()=>{if(engine.playing)$('beat-light').textContent=`第 ${Math.floor(engine.position()/960)%4+1} 拍`;else $('beat-light').textContent='待機';},200);
 return {sketch(){const id=get().extensions?.['codex.sketch']?.id;return id!==undefined&&id!==''?sketches[+id]:null;},cancel};
}
