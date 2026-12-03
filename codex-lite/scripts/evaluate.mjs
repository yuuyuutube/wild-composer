import {readFile,writeFile,mkdir} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import {create,prepare,adopt,back,validate} from '../state.mjs';import {generate,preview,song,selection,C,BAR} from '../composer.mjs';
import {renderCollage,wavBytes} from '../../codex/04-music-collage/render.mjs';import {matchPreview} from '../../codex/src/library/preview.mjs';import {poster,escape} from '../art.mjs';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));await mkdir('evaluation',{recursive:true});
const schema=JSON.parse(await readFile('../codex/contracts/wmf-melody-v0.1.schema.json')),manifest={date:'2026-12-04',source:'Original core composition, authored parameter choices and isolated UI tests; no private user work',humanListening:'NOT TESTED',cases:[]};
async function output(id,p,project,options={},description=''){
 const raw=renderCollage(project,options),matched=options.startTick!==undefined,listen=matched?matchPreview(raw,{maxBoost:2.5}):{...raw,previewMatch:{gain:1,policy:'original full-song dynamics'}};const files={wav:id==='ui-guided-render'?'ui-guided.wav':id+'.wav',listen:matched?id+'-listen.wav':id==='ui-guided-render'?'ui-guided.wav':id+'.wav',collage:id+'.collage.json'};
 if(id!=='ui-guided-render')await writeFile('evaluation/'+files.wav,wavBytes(raw));if(matched)await writeFile('evaluation/'+files.listen,wavBytes(listen));await writeFile('evaluation/'+files.collage,JSON.stringify(project,null,2));
 manifest.cases.push({id,description,files,seconds:raw.duration,peak:raw.peak,rms:raw.rms,options,previewMatch:listen.previewMatch});
}
for(let mood=0;mood<3;mood++){
 let p=prepare(create(83117+mood*713));for(let step=0;step<6;step++)p=adopt(p,p.batch[step===0?mood:(step+mood)%3]);p.title=['日光慢慢靠岸','夜裡的一封回信','雲與雲之間'][mood];validate(p,schema);
 await writeFile('evaluation/mood-'+mood+'.lite.json',JSON.stringify(p,null,2));await writeFile('evaluation/mood-'+mood+'.svg',poster(p,selection(p,2).asset.notes));await output('mood-'+mood,p,song(p),{},'Full32-bar composition: '+p.choices.map(c=>c.label).join(' / '));
 for(const i of [0,2,3])await writeFile('evaluation/mood-'+mood+'-part-'+i+'.wild.json',JSON.stringify(selection(p,i).asset,null,2));await writeFile('evaluation/mood-'+mood+'.wild-rhythm.json',JSON.stringify(selection(p,1).rhythm,null,2));
 if(mood===1){
  const b=back(p,2);for(const [i,c]of generate(b).entries())await output('melody-'+i,p,preview(b,c),{startTick:0,endTick:4*BAR},'Same harmony, drums and lead sound; only melodic candidate differs.');
  const e=back(p,5);for(const [i,c]of generate(e).entries())await output('ending-'+i,p,c.data.project,{startTick:30*BAR,endTick:32*BAR},'Same song; final two bars compare landing / actual fade / shared stop.');
 }
}
for(const name of ['guided','quick','assisted']){
 const path='evaluation/ui-'+name+'.lite.json';try{const p=JSON.parse(await readFile(path));validate(p,schema);if(name==='guided')await output('ui-'+name+'-render',p,song(p),{},'Actual UI WAV download; native backup separately supplied.');}catch(e){if(e.code!=='ENOENT')throw e;}
}
await writeFile('evaluation/manifest.json',JSON.stringify(manifest,null,2));
await writeFile('evaluation/index.html',`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Codex Lite · 聽測室</title><link rel="stylesheet" href="../style.css"><main style="max-width:1000px;margin:40px auto;padding:24px"><a href="../">回到 Codex Lite</a><h1 style="margin:25px 0">一點喜歡，幾種走法。</h1><p>三種氣氛的完整作品，同伴奏的旋律比較，以及同一首的三種收尾。先聽，再展開看這次改了什麼。</p><p style="margin:18px 0"><a href="REPORT.md">驗收與未測範圍</a> · <a href="playback.html">實際播放驗證頁</a> · <a href="harmony-fix/">旋律合拍修正對照</a></p><div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(250px,1fr))">${manifest.cases.map((c,i)=>`<article class="record" style="padding:22px"><h2 style="font-size:20px;margin-bottom:15px">試聽 ${i+1}</h2><audio controls preload="none" src="${c.files.listen}" style="width:100%"></audio><details style="margin:15px 0"><summary>這次怎麼變</summary><p style="font-size:14px;line-height:1.8;margin-top:10px">${escape(c.description)}</p></details><p style="font-size:14px"><a href="${c.files.wav}">原始 WAV</a> · <a href="${c.files.collage}">04 編排</a></p></article>`).join('')}</div><p style="margin-top:20px;font-size:14px">試聽提供有限 RMS 音量近似匹配，原始 WAV 另列。音訊檢查不代替真人審美或學習效果驗證。</p></main></html>`);
console.log(JSON.stringify({cases:manifest.cases.length,wav:new Set(manifest.cases.flatMap(c=>[c.files.wav,c.files.listen])).size,maxPeak:Math.max(...manifest.cases.map(c=>c.peak))}));
