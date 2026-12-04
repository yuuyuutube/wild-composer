import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {GENRES} from '../genres.mjs';import * as S from '../state.mjs';import {song,BAR} from '../composer.mjs';
import {renderCollage,wavBytes} from '../../codex/04-music-collage/render.mjs';import {matchPreview} from '../../codex/src/library/preview.mjs';
const dir=new URL('../evaluation/genres/',import.meta.url);await mkdir(dir,{recursive:true});
const schema=JSON.parse(await readFile(new URL('../../codex/contracts/wmf-melody-v0.1.schema.json',import.meta.url))),manifest=[];
for(const g of GENRES){const p=S.quick(713,g.id);p.title=g.name+'・曲風試聽';S.validate(p,schema);const project=song(p),raw=renderCollage(project,{startTick:4*BAR,endTick:12*BAR}),audio=matchPreview(raw,{maxBoost:2});
 await writeFile(new URL(g.id+'.wav',dir),wavBytes(audio));await writeFile(new URL(g.id+'.lite.json',dir),JSON.stringify(p,null,2));await writeFile(new URL(g.id+'.collage.json',dir),JSON.stringify(project,null,2));
 for(const [key,i]of [['harmony',0],['melody',2],['response',3]])await writeFile(new URL(g.id+'-'+key+'.wild.json',dir),JSON.stringify(p.choices[i].data.asset,null,2));await writeFile(new URL(g.id+'.wild-rhythm.json',dir),JSON.stringify(p.choices[1].data.rhythm,null,2));
 manifest.push({id:g.id,name:g.name,seed:713,bpm:project.tempoBpm,bars:8,seconds:audio.duration,rawPeak:raw.peak,rawRms:raw.rms,previewMatch:audio.previewMatch,humanListening:'NOT TESTED'});
}
await writeFile(new URL('manifest.json',dir),JSON.stringify(manifest,null,2));
await writeFile(new URL('index.html',dir),`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>三種曲風試聽</title><link rel="stylesheet" href="../../style.css"><main style="max-width:860px;margin:40px auto;padding:24px"><a href="../../#start">回到創作</a><h1 style="margin:25px 0">三種曲風，三種開始。</h1><p>同一個種子，各取開場後八小節。速度、配方、音色和樂句一起配合曲風；試聽做有限音量匹配。下載 Lite 備份可匯入聆聽完整作品。</p>${manifest.map(g=>`<article style="margin:28px 0"><h2>${g.name}</h2><audio controls preload="none" src="${g.id}.wav" style="width:100%;margin:15px 0"></audio><p><a href="${g.id}.lite.json">完整 Lite 作品</a> · <a href="${g.id}.collage.json">04 編排</a> · <a href="${g.id}-melody.wild.json">旋律 WMF</a> · <a href="${g.id}-harmony.wild.json">和聲 WMF</a> · <a href="${g.id}.wild-rhythm.json">節奏 WRF</a></p></article>`).join('')}<p>素材為系統原創合成器樂。音訊數值檢查不代表真人聽感驗收。</p></main></html>`);
console.log(JSON.stringify(manifest));
