import assert from 'node:assert/strict';import {readFile,stat} from 'node:fs/promises';import {resolve,dirname,sep} from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url)),base=resolve(root),seen=new Set();
async function visit(file){file=resolve(file);assert.ok(file.startsWith(base+sep));if(seen.has(file))return;seen.add(file);assert.ok((await stat(file)).size>0);if(!file.endsWith('.mjs'))return;const source=await readFile(file,'utf8');for(const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*|new URL\(\s*)['"](\.[^'"]+)['"]/g))await visit(resolve(dirname(file),m[1].split('?')[0]));}
await visit(resolve(base,'app.mjs'));await visit(resolve(base,'render-worker.mjs'));await visit(resolve(base,'evaluation/playback.mjs'));await visit(resolve(base,'evaluation/library/player.mjs'));await stat(resolve(base,'style.css'));await stat(resolve(base,'core/contracts/wmf-melody-v0.1.schema.json'));const info=JSON.parse(await readFile(resolve(base,'build-info.json')));assert.equal(info.coreSha256.length,64);
const html=await readFile(resolve(base,'index.html'),'utf8');
for(const [file,width,height]of [['og-image.png',1200,630],['favicon-32.png',32,32],['apple-touch-icon.png',180,180]]){
 const png=await readFile(resolve(base,file));assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),width);assert.equal(png.readUInt32BE(20),height);assert.ok(html.includes(file));
}
for(const file of ['favicon.svg','favicon.ico']){assert.ok((await stat(resolve(base,file))).size>0);assert.ok(html.includes(file));}
assert.match(html,/<meta property="og:image" content="https:\/\/yuuyuutube\.github\.io\/wild-composer\/codex-lite\/og-image\.png">/);
assert.match(html,/name="twitter:card" content="summary_large_image"/);
console.log(JSON.stringify({reachableLocalResources:seen.size,selfContained:true,coreFiles:info.coreFiles,ogImage:'1200×630 PNG',faviconFormats:['SVG','PNG','ICO','Apple touch']}));
