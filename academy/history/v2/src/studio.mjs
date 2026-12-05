import {chart,song,bar} from './song.mjs';
import {toolbox} from './course.mjs';
import {icon} from './visuals.mjs';

export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const play=(id,label,extra='')=>`<button class="btn ${extra}" data-action="play" data-demo="${id}" data-key="play-${id}"><span data-play-icon>${icon('play')}</span><span data-play-label>${label}</span></button>`;
const row=(...items)=>`<div class="btn-row">${items.join('')}</div>`;
const heading=(title,hint)=>`<div class="lab-top"><h2>${title}</h2><span>${hint}</span></div>`;
const group=(key,current,items,label)=>`<div class="seg" role="group" aria-label="${label}">${items.map(([id,text])=>`<button class="seg-btn ${current===id?'active':''}" data-action="choose" data-field="${key}" data-value="${id}" data-key="${key}-${id}" aria-pressed="${current===id}">${text}</button>`).join('')}</div>`;
const field=(s,k,label,hint)=>`<label class="note-label" for="${k}">${label}<span>自由記錄 · 僅存此瀏覽器</span></label><textarea id="${k}" data-note="${k}" maxlength="1500" placeholder="${hint}" rows="2">${esc(s[k])}</textarea>`;
const lab=content=>`<div class="lab studio">${content}</div>`;
const tip=text=>`<p class="studio-tip">${text}</p>`;

// Vertical position is pitch. Length and left edge come from actual scheduled events.
function score({coda=false,focus=false}={}){
 const count=coda?4:focus?3:9,from=focus?3:0;
 const melody=song('000',{part:'lead',coda,from,to:from+count});
 return `<div class="phrase" style="--bars:${count}" role="img" aria-label="旋律圖，由左向右播放，位置越高音越高。${coda?'新尾聲四格':focus?'第 4 至 6 格':'前四格重複一次，最後一格收尾'}">
 ${Array.from({length:count},(_,i)=>{
  const m=i+from;
  return `<div data-bar="${m}" class="measure ${!coda&&m===4?'pivot':''}"><span>${m+1}</span><svg viewBox="0 0 100 78" preserveAspectRatio="none" aria-hidden="true">${melody.filter(n=>n.measure===m).map(n=>`<rect x="${(n.at/bar-i)*100}" y="${9+(79-n.pitch)*5.5}" width="${n.hold/bar*100}" height="7" rx="3" />`).join('')}</svg></div>`;
 }).join('')}</div>${!focus&&!coda?'<div class="legend"><span>第一遍</span><span>第二遍</span><span>收尾</span></div>':''}`;
}
function edit(s,coda=false){
 const key=coda?'coda':'mask',slots=coda?[2,3]:[0,4,8];
 return `<div class="edit-strip">${chart(s[key],coda).map((name,i)=>{
  const bit=slots.indexOf(i);
  return bit<0?`<span><small>${i+1}</small>${name}</span>`:`<button class="${name==='Cm'?'changed':''}" data-action="flip" data-field="${key}" data-bit="${bit}" data-key="${key}-bit-${bit}" aria-label="第 ${i+1} 格，目前 ${name}，點擊改成 ${name==='Cm'?'C':'Cm'}"><small>${i+1}</small>${name}<em>${name==='Cm'?'E♭':'E'}</em></button>`;
 }).join('')}</div>`;
}
const instructions=tip('點有顏色的格子，讓 E 和 E♭ 互換。先想像，再按播放。');
function describe(s){
 const old=chart(s.before==='B'?'010':'000');
 const changes=chart(s.mask).flatMap((name,i)=>name===old[i]?[]:[`第 ${i+1} 格從 ${old[i]} 換成 ${name}`]);
 return changes.length?`和課前的 ${s.before} 相比，你讓${changes.join('，')}。旋律、低音和鼓都留在原處。`:
  '你保留了課前的選擇。試改第 5 格再換回去，現在能說出自己為什麼喜歡原來的唱法嗎？';
}
export function studio(page,s,completed){
 switch(page){
 case 'listen':return lab(heading('《再一次》','ACADEMY SONG  ·  01')+score()+
 row(play('fullA','全曲 A','btn-ink'),play('fullB','全曲 B','btn-ink'),play('cutA','接縫 A · 4–6'),play('cutB','接縫 B · 4–6'))+
 tip('每一筆是一個音，越高就唱得越高。第 5 格開始第二遍。聽不清楚，可以只放「接縫」。')+
 group('before',s.before,[['A','我會用 A'],['B','我會用 B'],['','還沒決定']],'課前直覺')+
 field(s,'first','你想保留哪一刻？','可以只寫一個畫面，或你會怎麼唱第二遍。'));
 case 'opening':return lab(heading('《再一次》開頭','先跟唱，再拆開')+row(play('mix','一起聽','btn-ink'),play('top','只聽旋律'),play('bed','只聽背景的琴')));
 case 'bass':return lab(heading('同樣的三個音，換一個站的位置','從下往上看')+
 `<div class="bass-demo">${['C','E'].map((n,i)=>`<div><strong>C　 E　 G</strong><span>上方的琴不動</span><b style="transform:translateY(${i?-10:0}px)">${n}</b>${play('bass'+n,'低音用 '+n,'btn-ink')}</div>`).join('')}</div>`+tip('先唱第一個低音，再往上唱四個半音到 E。若音太低，可以在舒服的高度跟唱。'));
 case 'context':return lab(heading('接縫放大 · 第 4 到 6 格','A 和 B 都從同一處開始')+
 group('part',s.part,[['lead','旋律'],['keys','琴'],['bass','低音'],['drums','鼓'],['all','合起來']],'選一層聲音')+
 score({focus:true})+row(play('focusA','A · 原來的版本','btn-ink'),play('focusB','B · 換一個音','btn-ink'))+
 tip(({lead:'跟唱第 5 格的高、低、高、低。能不能用同一句唱完 A 和 B？',keys:'追琴中間的音。先唱 D，再試著唱 E 或 E♭，最後落到 C。',bass:'只跟最下面的腳步。第 5 格都落到 C。',drums:'只聽鼓點。若兩版聽來相同，正好排除了一個可能。',all:'你還能跟住琴中間的那條線嗎？若被主旋律吸走，就切回「琴」。'})[s.part])+
 row(play('lineA','抽出中間的音 · A'),play('lineB','抽出中間的音 · B'))+
 `<div class="recipe"><b>換你補上缺的音</b><p>先聽上面兩個版本的中間音。這次合奏到第 5 格時，琴會空出中間那個音。你可以哼 E 或 E♭，也可以只在心裡唱。再選「合起來」，播 A 或 B 對照。</p></div>`+row(play('imagine','合奏 · 空出第 5 格的三音','btn-ink')));
 case 'counter':return lab(heading('每次都彈 C、E♭、G','用手跟著四拍輕敲')+
 [['plain','原來的四下'],['rhythm','只改節奏'],['tone','只換音色']].map(([id,label])=>`<div class="pulse-row">${play(id,label,id==='plain'?'btn-ink':'')}<div class="pulses ${id}" aria-hidden="true">${(id==='rhythm'?[0,.75,2,2.75]:[0,1,2,3]).map(t=>`<i style="left:${t*25}%"></i>`).join('')}</div></div>`).join('')+tip('每條直線是一拍的起點，短條標出何時按下琴鍵。比較第二、三列時，先回第一列重聽。'));
 case 'create':return lab(heading('《再一次》改寫台','開頭 · 第二遍 · 收尾')+group('mask',s.mask,[['000','照舊'],['010','只改第 5 格'],['011','改第 5、9 格']],'試一種安排')+score()+edit(s)+instructions+
 row(play('fullA','原版 A'),play('songEdit','聽我的版本','btn-ink'),play('editCut','只聽我的接縫'),play('editEnd','只聽我的收尾'))+
 field(s,'reason','你想讓聽的人在哪一格察覺變化？','我把第 … 格改成 …，因為我希望 …'));
 case 'toolbox':{
 const t=toolbox[s.recipe];
 return lab(heading('作曲家的處方箋',"COMPOSER’S TOOLBOX")+group('recipe',s.recipe,toolbox.map((t,i)=>[String(i),t.title]),'選一個創作問題')+tip(t.test)+row(...t.pair.map((id,i)=>play(id,t.labels[i],i?'':'btn-ink')))+`<div class="recipe"><b>CHORD PALETTE</b><p>${t.tool}</p></div>`+row('<button class="btn" data-action="resource" data-tab="toolbox">搜尋其他處方</button>',s.recipe==='2'?'<button class="btn" data-action="go" data-index="5">回去比較低音</button>':'<button class="btn" data-action="go" data-index="8">回改寫台試試</button>'));
 }
 case 'transfer':return lab(heading('另一個結尾','新旋律 · 四格')+score({coda:true})+edit(s,true)+instructions+row(play('codaOriginal','原來的結尾'),play('codaEdit','聽我的結尾','btn-ink'))+field(s,'transfer','最後一個長音，你選擇讓它靠在哪一組聲音上？','先不看音名，寫下兩種收尾給你的感覺。'));
 case 'closing':return lab(heading('課前與現在','同一首歌 · 同一個問題')+
 `<div class="memory"><b>課前　${s.before||'沒有指定版本'}</b><p>${esc(s.first)||'當時沒有留筆記，也可以直接重聽。'}</p></div>`+
 (s.before?row(play('before','回聽課前的 '+s.before)):row(play('fullA','重聽 A'),play('fullB','重聽 B')))+
 score()+edit(s)+instructions+
 tip(s.before?describe(s):'沒有課前版本也沒關係。先聽 A，再改一格試試。')+row(play('after','聽現在的版本','btn-ink'),play('editCut','重聽接縫'),play('editEnd','重聽收尾'))+
 field(s,'reason','現在，你會怎樣解釋自己的選擇？','選擇可以一樣。你聽見哪個音在動？換一個位置還有同樣的效果嗎？')+
 `<div class="recipe"><b>可以帶走的做法</b><p>同一句旋律可以有兩種襯法。C 和 G 留在原處，E 降半音，下面的距離縮小，上面的距離拉開。先重複讓人認得，再決定哪裡偏離、哪裡回來。</p><p>打開 CHORD PALETTE，複製一格 C，在「野生」只把第二格的 E 降一次。換回去聽，留下你想唱的版本。</p></div>`+
 row('<button class="btn" data-action="json">下載作品與筆記 JSON</button>','<button class="btn" data-action="wav">下載九格全曲 WAV</button>',`<button class="btn btn-ink" data-action="complete">${completed?'已記錄完成':'記下我讀完了'}</button>`));
 }
}
