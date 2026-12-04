import {rockPatch,rockRhythm,rockBacking,rockMelody,rockDevelopment,rockOrchestration,rockEnding} from './rock.mjs?v=1.3.2-6114aaafbe80';
import {CATALOG,materialAt,catalogHarmony,developPhrase,applyBassFeel,CATALOG_VERSION} from './catalog.mjs?v=1.3.2-6114aaafbe80';
import {clearLeadPatch} from './lead-tone.mjs?v=1.3.2-6114aaafbe80';
import {fitMelody,FIT_VERSION} from './harmony-fit.mjs?v=1.3.2-6114aaafbe80';
import {blank, clone, random, uid, allPresets} from './core/src/domain.mjs?v=1.3.2-6114aaafbe80';
import {GENRES,genreById,GENRE_VERSION,profileFor,phraseStyle,stampGenre} from './genres.mjs?v=1.3.2-6114aaafbe80';
import {templateProject} from './core/02-chord-palette/blueprints.mjs?v=1.3.2-6114aaafbe80';
import {compose, moveRegion} from './core/02-chord-palette/harmony.mjs?v=1.3.2-6114aaafbe80';
import {attachBackdrop, melodyOnly} from './core/src/harmony-context.mjs?v=1.3.2-6114aaafbe80';
import {candidate, acceptCandidate} from './core/src/creative.mjs?v=1.3.2-6114aaafbe80';
import {allGrooves, fromGroove, candidate as rhythmVariation} from './core/src/rhythm/model.mjs?v=1.3.2-6114aaafbe80';
import {rhythmWmf} from './core/src/rhythm/adapters.mjs?v=1.3.2-6114aaafbe80';
import {importedEnvironment} from './core/src/garden/environment.mjs?v=1.3.2-6114aaafbe80';
import {grow, evolve} from './core/src/garden/variation.mjs?v=1.3.2-6114aaafbe80';
import {cutAsset} from './core/src/garden/music.mjs?v=1.3.2-6114aaafbe80';
import * as C from './core/04-music-collage/model.mjs?v=1.3.2-6114aaafbe80';
import {layoutProject, transitionChoice} from './core/04-music-collage/arrangement.mjs?v=1.3.2-6114aaafbe80';

export const BAR = 3840;
export const STEPS = [
  {name:'氣氛', title:'今天，想待在哪一種聲音裡？', subtitle:'先聽一小段。喜歡哪裡，就從哪裡出發。', note:'背景先出現了。接著，替它找到步伐。'},
  {name:'步伐', title:'讓這片風景，動起來。', subtitle:'同一個背景，換一種步伐。聽聽身體想跟著哪一個。', note:'有了節奏，音樂開始往前走。'},
  {name:'主題', title:'哪一句，讓你想再聽？', subtitle:'這三句都長在你選的伴奏上。找一個喜歡的主角。', note:'這一句，會成為整首曲子的記憶。'},
  {name:'另一句', title:'接下來，它想說什麼？', subtitle:'先聽原句的尾音，再聽新的回答。它們會一起成為你的作品。', note:'熟悉加上一點不同，故事就能繼續。'},
  {name:'故事', title:'把一點喜歡，變成一首。', subtitle:'先聽故事片段，也可以聽完整首。選一條想走完的路。', note:'開始、發展、回歸，已經連成一首作品。'},
  {name:'收尾', title:'最後，想怎麼說再見？', subtitle:'這次只聽最後一段。選好後，就能從頭聽完整首。', note:'每一首作品，都可以有自己的句點。'},
  {name:'完成', title:'這首，是你的。', subtitle:'從第一個選擇，到最後一點餘韻。現在，完整聽一次。'}
];
const MOODS = [
  {id:'sun', label:'暖暖的，像午後', hint:'明亮的和聲，柔軟地展開。', recipes:['P01','P02','P04','P06'], bpm:96, shape:'disc', color:'#e5533d'},
  {id:'night', label:'有點甜，也有點想念', hint:'藏一點轉彎，讓聲音更有表情。', recipes:['P11','P10','P16','P18'], bpm:88, shape:'square', color:'#f0b43c'},
  {id:'cloud', label:'輕輕的，像在漂浮', hint:'拉開距離，多留一點空氣。', recipes:['P34','P35','P36','P40'], bpm:80, shape:'tri', color:'#232b3a'}
];
const choose = (xs, rng) => xs[Math.floor(rng()*xs.length)];
const seedAt = (p, step, round=0) => (p.seed + (GENRES.findIndex(g=>g.id===p.genre)+1)*10000019 + Math.imul(step+1, 2654435761) + Math.imul(round+1, 2246822519)) >>> 0;
const wrap = (step, seed, i, label, hint, data, extra={}) => ({id:`lite-v${FIT_VERSION}-${step}-${seed}-${i}`, generationVersion:FIT_VERSION, step, seed, label, hint, shape:['disc','square','tri'][i], color:['#e5533d','#f0b43c','#232b3a'][i], data, ...extra});
export const selection = (p, step) => p.choices[step]?.data;

function harmonyChoices(p, seed) {
  const rng=random(seed),g=genreById(p.genre);
  return MOODS.map((m,i)=>{
    const entry=materialAt(p,0,i),recipe=g?null:choose(m.recipes,rng), performance=g?g.performances[i]:i===2?'breath':choose(['held','flow','ripple'],rng);
    const options={tempo:g?g.bpm[i]:m.bpm,performance,seed:seed+i,prefix:`lite-h-${seed}-${i}`};
    const project=entry?catalogHarmony(entry,g,options):templateProject(recipe,options);
    const asset=stampGenre(compose(project,{harmonyOnly:true}),p.genre);
    if(asset.lengthTicks!==4*BAR)throw Error('這張氣氛卡長度不一致');
    return wrap(0,seed,i,entry?.name??m.label,entry?.hint??m.hint,{mood:m.id,project,asset},{shape:m.shape,color:m.color});
  });
}
function rhythmChoices(p,seed) {
  const h=selection(p,0), rng=random(seed), g=genreById(p.genre),pools=[[1,3,6,8,22],[0,5,11,16,27],[2,7,9,10,21]];
  return pools.map((pool,i)=>{
    const entry=materialAt(p,1,i),groove=entry??allGrooves[choose(pool,rng)];
    let rhythm=entry?.rock?rockRhythm(entry,h.asset.tempoBpm):fromGroove(groove,4,h.asset.tempoBpm);
    if(i===0&&!entry)rhythm=rhythmVariation(rhythm,'sparse');
    if(g&&(p.rounds[1]??0)>=3)rhythm=rhythmVariation(rhythm,['accent','soft','response'][Math.floor(p.rounds[1]/3)%3]);
    rhythm.extensions['codex.rhythmKit']={id:g?g.kit:h.mood==='cloud'?'glass':'velvet'};
    if(entry)rhythm.extensions['codex.liteMaterial']={id:entry.id,version:CATALOG_VERSION,swing:entry.swingFeel,bassFeel:entry.bassFeel,...(entry.rock?{rockPulse:entry.pulse,rockFeel:entry.feel}:{})};
    stampGenre(rhythm,p.genre);for(const v of rhythm.voices)v.gain*=g?.id==='rock'?.68:.52;
    return wrap(1,seed,i,entry?.name??['輕輕搖','穩穩走','有點跳'][i],entry?.hint??['空氣多一點，輕輕跟上。','讓每一步，都有落腳的地方。','加一點切分，腳尖也想動。'][i],{rhythm});
  });
}
function melodyChoices(p,seed) {
  const h=selection(p,0), rng=random(seed),g=profileFor(p);
  return [8,4,0].map((character,i)=>{
    const entry=materialAt(p,2,i);let base=attachBackdrop(blank(),h.asset,h.asset.tracks.map(t=>t.id),{newWork:true});
    base.assistance={...base.assistance,mode:'greenhouse',pitchSnap:'scale',timeSnapTicks:120,rootPitchClass:0,scaleIntervals:[0,2,4,5,7,9,11]};
    const lead=base.tracks.at(-1), patch=clearLeadPatch(g?.id==='rock'?rockPatch('lead'):allPresets.find(x=>x.id===(g?g.lead:h.mood==='cloud'?'codex-glass':'codex-wood')));
    base.patches.push(clone(patch));lead.patchId=patch.id;lead.gain=.66;
    const anchor=choose([64,67,69],rng);
    for(let bar=0;g?.id!=='rock'&&bar<4;bar++){
      const c=candidate(base,{...(entry?{stamp:bar===3?{...entry,pitches:[entry.pitches[0],1,0],times:[0,1440,2880]}:entry}:{}),seed:(seed+i*1009+(bar===2?0:bar*13))>>>0,character:bar===3?8:character,anchor:anchor+(bar===1?2:0),trackId:lead.id,startTick:bar*BAR,lengthTicks:BAR,velocity:.95,harmony:true});
      base=acceptCandidate(base,c);
    }
    const asset=fitMelody(phraseStyle(entry?.rock?rockMelody(melodyOnly(base),entry,h.project):melodyOnly(base),g,i),h.project);asset.id=`lite-theme-${seed}-${i}`;asset.notes.forEach((n,j)=>n.id=asset.id+'-note-'+j);asset.title='我的第一句';
    return wrap(2,seed,i,entry?.name??['少少的，就很好','像水一樣流動','有一點小跳步'][i],entry?.hint??['幾個音，也能留下記憶。','高低起伏，輕輕連成一條線。','短短的動機，回來打個招呼。'][i],{asset});
  });
}
function nextChoices(p,seed) {
  const a=selection(p,2).asset,h=selection(p,0),env=importedEnvironment(h.asset);
  const g=profileFor(p);return ['restate','answer','turn'].map((fallback,i)=>{
    const entry=materialAt(p,3,i),direction=entry&&['restate','answer','turn'].includes(entry.operation)?entry.operation:fallback;
    let source=a;
    // Distinct bounded mutations change only the new phrase; A remains exact.
    if(!entry?.rock&&(seed+i)%3)source=evolve(a,i===1?'quiet':i===2?'dance':'sing',{seed:seed+i,amount:'sister',environment:env}).asset;
    const full=entry?.rock?null:grow(source,direction,{lengthTicks:4*BAR,environment:env,guide:'flow'});
    const asset=fitMelody(phraseStyle(entry?.rock?rockDevelopment(a,entry.operation):developPhrase(cutAsset(full,4*BAR,8*BAR),entry?.operation),g,i),h.project,{previousPitch:[...a.notes].sort((x,y)=>x.startTick-y.startTick).at(-1).pitch});asset.id=`lite-second-${seed}-${i}`;asset.title='我的另一句';
    return wrap(3,seed,i,entry?.name??['再靠近一點','像有人輕輕回答','轉個彎，再往前'][i],entry?.hint??['留住熟悉的輪廓，換一點呼吸。','另一句回話，讓主題有了陪伴。','保留你的主題，找一個新方向。'][i],{asset,direction});
  });
}
export function combined(p, melody=null, {cadence=false}={}) {
  const h=selection(p,0);let harmony=h.asset;
  if(cadence){
    const hp=clone(h.project),first=clone(hp.regions[0]),lastStart=3*BAR;
    hp.regions=hp.regions.filter(r=>r.startTick<lastStart).map(r=>moveRegion(r,r.startTick,Math.min(r.durationTicks,lastStart-r.startTick)));
    const delta=lastStart-first.startTick;first.id+='-landing';first.startTick=lastStart;first.durationTicks=BAR;
    first.notes=first.notes.filter(n=>n.startTick<first.startTick-delta+BAR).map(n=>({...n,id:n.id+'-landing',startTick:n.startTick+delta,durationTicks:Math.min(n.durationTicks,lastStart+BAR-(n.startTick+delta))}));
    hp.regions.push(first);harmony=compose(hp,{harmonyOnly:true});
  }
  const a=p.genre==='rock'?rockBacking(harmony,selection(p,1)?.rhythm):applyBassFeel(clone(harmony),selection(p,1)?.rhythm);a.id=uid('lite-mix');a.title='我的音樂片段';
  if(melody){const m=clone(melody);a.tracks.push(...m.tracks.map(t=>({...t,extensions:{...t.extensions,'codex.collage':{role:'melody'}}})));a.patches.push(...m.patches);a.notes.push(...m.notes);}
  const r=selection(p,1)?.rhythm;if(r)a.extensions={...a.extensions,...rhythmWmf(r).extensions};
  return a;
}
function piece(asset,title='我的小段落') {
  let out=C.createProject(title);out.tempoBpm=asset.tempoBpm;out.masterGain=.48;
  const block=C.makeBlock(asset,{sourceTool:'Codex Lite'});out.assets.push(block);out=C.addSection(out,{title,lengthTicks:asset.lengthTicks});
  return C.addBlock(out,block.id,out.sections[0].id);
}
function storyChoices(p,seed) {
  const a=selection(p,2).asset,b=selection(p,3).asset;
  const g=profileFor(p);return ['film','wave','pop-form'].map((layout,i)=>{
    const entry=materialAt(p,4,i);
    let base=C.createProject('我的第一首');base.tempoBpm=selection(p,0).asset.tempoBpm;base.masterGain=.48;
    const c=fitMelody(phraseStyle(evolve(a,'quiet',{seed,amount:'cousin',environment:importedEnvironment(selection(p,0).asset)}).asset,g,1),selection(p,0).project);
    base.assets=[a,b,c].map((m,j)=>C.makeBlock(combined(p,m),{sourceTool:'Codex Lite',name:['熟悉的主題','另一句','留白的主題'][j]}));
    let project;if(entry){project=base;for(let j=0;j<entry.order.length;j++){project=C.addSection(project,{title:'發展',lengthTicks:4*BAR});project=C.addBlock(project,base.assets[entry.order[j]].id,project.sections.at(-1).id);}}else project=layoutProject(base,base.assets.map(x=>x.id),layout);
    const names=i===0?['遠遠的光','走近','熟悉的主題','打開','另一片海','回應','再見到你','慢慢靠岸']:i===1?['起浪','向前','退後','再靠近','熟悉的光','新的浪','回來','岸邊']:['開場','第一句','抬頭','展開','再走一次','轉彎','最亮的地方','尾聲'];
    project.sections.forEach((s,j)=>{s.title=names[j];s.gain=entry?entry.gains[j]*(g?.energy[j]??1):[.65,.82,.9,1,.73,.9,1,.68][j];});
    // A quiet entrance and a real, audible pause before the final return.
    for(const clip of entry?.rock?[]:project.clips){const role=project.tracks.find(t=>t.id===clip.trackId).role,index=project.sections.findIndex(s=>s.id===clip.sectionId);if(index===0&&['rhythm','melody'].includes(role))clip.muted=true;if(index===4&&role==='rhythm')clip.gates=[{start:0,end:BAR}];}
    if(entry?.rock)project=rockOrchestration(project,entry);
    project=transitionChoice(project,project.sections[6].id,'hush',g?.id==='anime'?240:480).next;
    return wrap(4,seed,i,entry?.name??['慢慢長大','像海浪，來來回回','出發，再回到喜歡的地方'][i],entry?.hint??['從遠處的和聲，走到整片風景。','主題交替出現，有靠近，也有退後。','讓熟悉的一句，成為每一次重逢。'][i],{project,layout:entry?.id??layout});
  });
}
function endingChoices(p,seed) {
  const story=selection(p,4).project,g=genreById(p.genre),landingOffsets=g?.id==='jazz'?[0,320,640]:g?.id==='city-pop'?[240,480,720]:[120,240,480];
  return [0,1,2].map(slot=>{
    const entry=materialAt(p,5,slot),operation=entry?.operation??['land','fade','stop'][slot],i=operation==='fade'?1:operation==='stop'?2:0;
    let project=clone(story);const variant=(seed>>>4)%3,last=project.sections.at(-1),melody=clone(selection(p,2).asset);
    if(i!==1){
      melody.notes=melody.notes.filter(n=>n.startTick<3*BAR);
      const h=selection(p,0).project.regions[0],pcs=h.pitches.map(n=>((n%12)+12)%12),old=selection(p,2).asset.notes.at(-1)?.pitch??64;
      const target=Array.from({length:25},(_,j)=>j+55).filter(n=>pcs.includes(n%12)).sort((a,b)=>Math.abs(a-old)-Math.abs(b-old))[variant];
      melody.notes.push({id:`landing-${seed}-${i}`,trackId:melody.tracks[0].id,startTick:3*BAR+(i===2?0:landingOffsets[variant]),durationTicks:i===2?[480,720,960][variant]:[2880,2640,2400][variant],pitch:target,velocity:i===2?.65:.55});
      if(entry&&['echo','hold','solo','reprise','breath','tag'].includes(operation)){
        melody.notes=melody.notes.filter(n=>n.startTick<3*BAR);
        const times=operation==='echo'?[0,960,1920]:operation==='reprise'?[0,960,1920]:operation==='tag'?[0,720,1680,2880]:[operation==='solo'||operation==='breath'?480:0];
        times.forEach((tick,j)=>melody.notes.push({id:`ending-${seed}-${operation}-${j}`,trackId:melody.tracks[0].id,startTick:3*BAR+tick,durationTicks:Math.min(BAR-tick,operation==='hold'?BAR:operation==='echo'?480:operation==='tag'?480:operation==='reprise'?(j===2?1440:480):2400),pitch:operation==='reprise'?selection(p,2).asset.notes[j%selection(p,2).asset.notes.length].pitch:target+(operation==='tag'?[0,2,4,0][j]:0),velocity:operation==='echo'?[.55,.34,.18][j]:.55}));
      }
      const block=C.makeBlock(combined(p,fitMelody(melody,combined(p,null,{cadence:true}),{reference:selection(p,0).project}),{cadence:true}),{sourceTool:'Codex Lite',name:'最後的落點'});project.assets.push(block);
      project.clips=project.clips.filter(c=>c.sectionId!==last.id);project=C.addBlock(project,block.id,last.id);
      if(i===2)for(const c of project.clips.filter(c=>c.sectionId===last.id))c.gates.push({start:3*BAR+[720,960,1200][variant],end:4*BAR});
    }
    if(operation==='solo')for(const clip of project.clips.filter(c=>c.sectionId===last.id&&project.tracks.find(t=>t.id===c.trackId).role!=='melody'))clip.gates.push({start:3*BAR,end:4*BAR});
    if(operation==='breath')for(const clip of project.clips.filter(c=>c.sectionId===last.id))clip.gates.push({start:2*BAR,end:3*BAR});
    project.sections.at(-1).gain=i===2?.9:i===1?[.6,.66,.72][variant]:.72;
    if(i===1){project.transitions.push({id:uid('fade'),rightId:last.id,operation:'fade-out',durationTicks:[BAR,2*BAR,3*BAR][variant],trackIds:project.tracks.map(t=>t.id),atEnd:true});}
    if(entry?.rock)project=rockEnding(project,operation);
    return wrap(5,seed,slot,entry?.name??['輕輕落在岸上','像浪一樣，慢慢退去','最後，一起停下來'][i],entry?.hint??['旋律與和聲，一起找到落腳處。','一位一位告別，讓聲音漸漸遠去。','最後一次相遇，再留下一點安靜。'][i],{project});
  });
}
export function generate(p,step=p.step,round=p.rounds[step]??0) {
  if(!Number.isInteger(step)||step<0||step>5)throw Error('找不到這一步');
  if(p.choices.slice(0,step).some(c=>!c))throw Error('先完成前面的一小步');
  const seed=seedAt(p,step,round);p={...p,rounds:p.rounds.map((r,i)=>i===step?round:r)};
  return [harmonyChoices,rhythmChoices,melodyChoices,nextChoices,storyChoices,endingChoices][step](p,seed).map((c,slot)=>{
    if(p.genre){const entry=materialAt(p,step,slot);c.materialId=entry.id;c.catalogVersion=CATALOG_VERSION;c.id+='-'+p.genre;c.genreId=p.genre;c.generationVersion=GENRE_VERSION;for(const key of ['asset','rhythm'])if(c.data[key]){stampGenre(c.data[key],p.genre);c.data[key].extensions['codex.liteMaterial']={...c.data[key].extensions['codex.liteMaterial'],id:entry.id,version:CATALOG_VERSION};}}
    return c;
  });
}
export function preview(p,c=null) {
  const step=c?.step??6, copy=clone(p);if(c)copy.choices[step]=c;
  if(step>=4)return clone((c??p.choices[5]).data.project);
  const melody=step>=2?selection(copy,2).asset:null;
  let project=piece(combined(copy,melody));
  if(step===3){const block=C.makeBlock(combined(copy,selection(copy,3).asset),{sourceTool:'Codex Lite'});project.assets.push(block);project=C.addSection(project,{title:'另一句',lengthTicks:4*BAR});project=C.addBlock(project,block.id,project.sections[1].id);}
  return project;
}
export function duration(p){return C.length(p)*60/p.tempoBpm/960;}
export function song(p){const out=preview(p);out.title=p.title;return out;}
export function musicalKey(c){
  const a=c.data.asset;if(a)return JSON.stringify(a.notes.map(n=>[n.startTick,n.durationTicks,n.pitch,n.velocity]));
  const r=c.data.rhythm;if(r)return JSON.stringify(r.hits.map(h=>[r.voices.find(v=>v.id===h.voiceId).role,h.tick,h.velocity]));
  const plan=C.renderPlan(c.data.project);return JSON.stringify({notes:plan.notes.map(e=>[e.note.startTick,e.note.durationTicks,e.note.pitch,e.gain]),drums:plan.drums.map(h=>[h.tick,h.voiceId,h.gain]),fades:plan.fades.map(f=>({start:f.start,end:f.end,direction:f.direction}))});
}
export {C};
