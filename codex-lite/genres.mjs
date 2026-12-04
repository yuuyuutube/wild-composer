import {FIT_VERSION} from './harmony-fit.mjs?v=1.1.0-0617b6332b65';
// Authored style profiles; existing works without a genre keep the original generator.
export const GENRE_VERSION='genre-1';
export const GENRES=[
 {id:'jazz',name:'輕柔 Jazz',hint:'柔軟琴鍵、三連輕拍，像一段自在的對話。',color:'#4b9790',shape:'disc',bpm:[88,84,80],recipes:[['P19','P21'],['P20','P22'],['P23','l01-recipe-05']],performances:['l01-late-comp','alternate','space'],grooves:['groove-1','l01-groove-03','l01-groove-17'],kit:'paper',upper:'l01-felt-keys',bass:'l01-round-bass',lead:'l01-soft-reed',characters:[8,4,8],grid:320,swing:true,directions:['restate','answer','turn'],layouts:['film','wave','pop-form'],energy:[.68,.78,.86,.9,.72,.84,.95,.65]},
 {id:'city-pop',name:'夜晚 City Pop',hint:'銀亮琴鍵、切分低音，走進溫暖的夜色。',color:'#e5533d',shape:'square',bpm:[104,100,96],recipes:[['P25','P11'],['P11','P12'],['P26','l01-recipe-03']],performances:['l01-sidewalk','cut','l01-anticipation'],grooves:['l01-groove-07','l01-groove-18','groove-2'],kit:'velvet',upper:'l01-wire-keys',bass:'l01-round-bass',lead:'l01-round-lead',characters:[4,0,4],grid:240,swing:false,directions:['restate','answer','turn'],layouts:['pop-form','wave','film'],energy:[.6,.82,.92,1,.72,.88,1,.65]},
 {id:'anime',name:'明亮動漫流行',hint:'清楚的主題、向前的鼓點，慢慢走到盛開的一段。',color:'#f0b43c',shape:'tri',bpm:[120,116,112],recipes:[['P08','P13'],['P10','P08'],['P13','P09']],performances:['flow','ripple','l01-upper-sparks'],grooves:['l01-groove-05','l01-groove-06','l01-groove-21'],kit:'velvet',upper:'l01-felt-keys',bass:'l01-reed-bass',lead:'l01-prism-pluck',characters:[0,4,0],grid:240,swing:false,directions:['answer','restate','turn'],layouts:['pop-form','film','wave'],energy:[.55,.75,.88,1,.7,.87,1,.6]}
];
export const genreById=id=>GENRES.find(g=>g.id===id)??null;
export const generationFor=p=>p.genre?GENRE_VERSION:FIT_VERSION;
export function stampGenre(asset,id){if(id)(asset.extensions??={})['codex.liteGenre']={id,version:1};return asset;}
// Preserve contour while shaping rhythm; harmonic fitting follows this operation.
export function phraseStyle(asset,g,index=0){
 if(!g)return asset;
 const out=structuredClone(asset),notes=out.notes.sort((a,b)=>a.startTick-b.startTick);
 for(let i=0;i<notes.length;i++){
  const n=notes[i],oldEnd=n.startTick+n.durationTicks;
  let tick=Math.round(n.startTick/g.grid)*g.grid;
  if(g.swing&&tick%960===320)tick+=320;
  n.startTick=Math.min(out.lengthTicks-120,Math.max(0,tick));
  n.durationTicks=Math.max(120,Math.min(oldEnd-n.startTick,out.lengthTicks-n.startTick));
  if(g.id==='city-pop')n.durationTicks=Math.min(n.durationTicks,index===0?720:480);
  if(g.id==='anime'){n.velocity=Math.min(.88,n.velocity*1.08);if(n.startTick%3840<480)n.durationTicks=Math.max(n.durationTicks,720);}
 }
 // Quantization can collide two notes: retain one expressive, monophonic event.
 out.notes=notes.filter((n,i)=>i===notes.length-1||n.startTick!==notes[i+1].startTick);
 for(let i=0;i<out.notes.length;i++){const n=out.notes[i],next=out.notes[i+1];n.durationTicks=Math.min(n.durationTicks,(next?.startTick??out.lengthTicks)-n.startTick);}
 return stampGenre(out,g.id);
}
