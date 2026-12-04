import {CATALOG} from './catalog.mjs?v=1.3.2-6114aaafbe80';
import {FIT_VERSION} from './harmony-fit.mjs?v=1.3.2-6114aaafbe80';
// Authored style profiles; existing works without a genre keep the original generator.
export const GENRE_VERSION='genre-3';
export const GENRES=[
 {id:'jazz',name:'輕柔 Jazz',scene:'餐酒館',color:'#4b9790',shape:'disc',bpm:[88,84,80],performances:['l01-late-comp','alternate','space'],kit:'paper',upper:'l01-felt-keys',bass:'l01-round-bass',lead:'l01-soft-reed',grid:320,swing:true,energy:[.68,.78,.86,.9,.72,.84,.95,.65]},
 {id:'city-pop',name:'夜晚 City Pop',scene:'海岸公路',color:'#e5533d',shape:'square',bpm:[104,100,96],performances:['l01-sidewalk','cut','l01-anticipation'],kit:'velvet',upper:'l01-wire-keys',bass:'l01-round-bass',lead:'l01-round-lead',grid:240,swing:false,energy:[.6,.82,.92,1,.72,.88,1,.65]},
 {id:'anime',name:'明亮動漫流行',scene:'異世界',color:'#f0b43c',shape:'tri',bpm:[120,116,112],performances:['flow','ripple','l01-upper-sparks'],kit:'velvet',upper:'l01-felt-keys',bass:'l01-reed-bass',lead:'l01-prism-pluck',grid:240,swing:false,energy:[.55,.75,.88,1,.7,.87,1,.6]},
 {id:'rock',name:'Festival Rock',scene:'音樂祭',color:'#e5533d',shape:'square',bpm:[124,120,116],performances:['held','ripple','flow'],kit:'paper',upper:'lite-rock-guitar-v1',bass:'lite-rock-bass-v1',lead:'lite-rock-lead-v1',grid:240,swing:false,energy:[.72,.86,.95,1,.72,.9,1,.82]}
];
for(const g of GENRES){const c=CATALOG[g.id];g.recipes=[0,1,2].map(i=>c.harmonies.slice(i*3,i*3+3).map(x=>x.id));g.grooves=c.grooves.map(x=>x.id);g.directions=c.developments.map(x=>x.operation);g.layouts=c.arrangements.map(x=>x.id);g.grid=240;}
export function profileFor(p){const g=genreById(p.genre);if(!g)return null;const feel=p.choices[1]?.data.rhythm.extensions?.['codex.liteMaterial'];return {...g,swing:feel?.swing??g.swing};}
export const genreById=id=>GENRES.find(g=>g.id===id)??null;
// UI visibility/order is separate from the stable music catalog and its seeded IDs.
export const DESTINATIONS=['jazz','rock','anime'].map(genreById);
export const generationFor=p=>p.genre?GENRE_VERSION:FIT_VERSION;
export function stampGenre(asset,id){if(id)(asset.extensions??={})['codex.liteGenre']={id,version:1};return asset;}
// Preserve contour while shaping rhythm; harmonic fitting follows this operation.
export function phraseStyle(asset,g,index=0){
 if(!g)return asset;
 const out=structuredClone(asset),notes=out.notes.sort((a,b)=>a.startTick-b.startTick);
 for(let i=0;i<notes.length;i++){
  const n=notes[i],oldEnd=n.startTick+n.durationTicks;
  let tick=Math.round(n.startTick/g.grid)*g.grid;
  if(g.swing&&tick%960===480)tick+=160;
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
