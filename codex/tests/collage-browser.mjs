import {AudioEngine} from '../src/audio.mjs';
import {clone} from '../src/domain.mjs';
import {exampleProject} from '../04-music-collage/reference.mjs';
import {layoutProject,addGroove} from '../04-music-collage/arrangement.mjs';
import {duplicateSection,length,renderPlan,sections} from '../04-music-collage/model.mjs';
import {renderAsync} from '../04-music-collage/render.mjs';
import {grooves} from '../src/groove.mjs';
const $=id=>document.getElementById(id),schema=await fetch('../contracts/wmf-melody-v0.1.schema.json').then(r=>r.json());
let report={environment:navigator.userAgent,started:null,observations:[],errors:[],finished:false},timer;
const engine=new AudioEngine(text=>{$('state').textContent=text;},renderAsync);engine.setVolume(.4);
function show(){$('result').textContent=JSON.stringify(report,null,2);}
function record(label){report.observations.push({label,wallMs:performance.now(),clock:engine.ctx?.currentTime,positionTick:engine.position(),playing:engine.playing,sources:engine.sources.size,scheduled:engine.scheduled,maxSources:engine.maxSources});show();}
function base(){const p=exampleProject(schema);let song=layoutProject(p,p.assets.map(a=>a.id),'awakening');song=addGroove(song,song.sections[2].id,grooves[0]);return song;}
async function startShort(){clearInterval(timer);report={environment:navigator.userAgent,kind:'non-loop',started:Date.now(),observations:[],errors:[],finished:false};const p=base();report.musicSeconds=length(p)/960*60/p.tempoBpm;await engine.play({...p,lengthTicks:length(p)},{loop:false});record('start');timer=setInterval(()=>{record('tick');if(!engine.playing){clearInterval(timer);report.finished=true;report.endState=$('state').textContent;record('stopped naturally');}},1000);}
async function startLong(){clearInterval(timer);report={environment:navigator.userAgent,kind:'64-bar-183s',started:Date.now(),observations:[],errors:[],finished:false};let p=base();for(let i=0;i<12;i++)p=duplicateSection(p,p.sections[i%4].id);report.bars=length(p)/3840;report.events=renderPlan(p).notes.length;await engine.play({...p,lengthTicks:length(p)},{loop:true});const began=performance.now(),clock=engine.ctx.currentTime;record('start');let seeked=false,paused=false,resumed=false;
 timer=setInterval(async()=>{try{const elapsed=(performance.now()-began)/1000;record('tick '+elapsed.toFixed(1));if(elapsed>35&&!seeked){seeked=true;await engine.play({...p,lengthTicks:length(p)},{from:32*3840,to:length(p),loop:true});record('seek to bar 33');}if(elapsed>70&&!paused){paused=true;engine.pause();record('pause');}if(elapsed>72&&!resumed){resumed=true;await engine.play({...p,lengthTicks:length(p)},{from:engine.positionTick,to:length(p),loop:true});record('resume');}if(elapsed>=183){clearInterval(timer);report.elapsedSeconds=elapsed;report.audioClockElapsed=engine.ctx.currentTime-clock;engine.stop();setTimeout(()=>{report.finished=true;record('final stop');},80);}}catch(e){report.errors.push(e.message);clearInterval(timer);engine.stop();show();}},1000);
}
$('short').onclick=()=>startShort().catch(e=>{report.errors.push(e.message);show();});$('long').onclick=()=>startLong().catch(e=>{report.errors.push(e.message);show();});$('stop').onclick=()=>{clearInterval(timer);engine.stop();record('manual stop');};$('save').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='04-browser-playback.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};window.addEventListener('pagehide',()=>engine.dispose());
