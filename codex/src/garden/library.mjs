import {catalog,entryAsset} from '../library/catalog.mjs';import {clone} from '../domain.mjs';
export const categories=['歌唱性','律動','問句','回答','低音','裝飾','極簡','意外音程'];
const picks=[0,1,12,5,9,18,2,20,23,3,25,27,28,30,31,10,11,36,4,6,42,14,50,57];
export const seeds=picks.map((index,i)=>{const entry=catalog.filter(e=>e.type==='stamp')[index];return {id:'garden-seed-'+String(i+1).padStart(2,'0'),name:entry.name,category:categories[Math.floor(i/3)],entry,source:'既有旋律印章 · '+entry.name,version:1};});
export function seedAsset(seed){const a=entryAsset(seed.entry,{seed:713});a.id=seed.id;a.title=seed.name;if(seed.category==='低音')for(const n of a.notes)n.pitch-=24;const used=new Set(a.notes.map(n=>n.trackId));a.tracks=a.tracks.filter(t=>used.has(t.id));a.patches=a.patches.filter(p=>a.tracks.some(t=>t.patchId===p.id));(a.extensions??={})['codex.gardenSeed']={id:seed.id,source:seed.entry.key,version:1,category:seed.category,reused:true};return clone(a);}
