import {cp,mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);const version=JSON.parse(await readFile('package.json')).version,sourceCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cacheKey=version+'-'+sourceCommit.slice(0,12);await rm('dist',{recursive:true,force:true});await mkdir('dist',{recursive:true});
for(const f of await readdir('.'))if(/\.(html|mjs|css|svg)$/.test(f)){
 let content=await readFile(f,'utf8');if(f.endsWith('.mjs'))content=content.replaceAll('../codex/','./core/');await writeFile(join('dist',f),content);
}
for(const f of await readdir('.'))if(/\.(png|ico)$/.test(f))await cp(f,join('dist',f));
// Package a snapshot of existing ESM engines, preserving their relative imports and workers.
const digest=createHash('sha256');let coreFiles=0;
async function core(dir){await mkdir(join('dist/core',dir),{recursive:true});for(const f of await readdir(join('../codex',dir),{withFileTypes:true})){const p=join(dir,f.name);if(f.isDirectory())await core(p);else if(f.name.endsWith('.mjs')){const data=await readFile(join('../codex',p));digest.update(p);digest.update(data);coreFiles++;await cp(join('../codex',p),join('dist/core',p));}}}
for(const dir of ['src','02-chord-palette','04-music-collage'])await core(dir);
await cp('../codex/contracts','dist/core/contracts',{recursive:true});
await cp('evaluation','dist/evaluation',{recursive:true});
// A refreshed page must not combine cached v1 modules with the new repair API.
async function versionAssets(dir){for(const f of await readdir(dir,{withFileTypes:true})){const path=join(dir,f.name);if(f.isDirectory())await versionAssets(path);else if(/\.(html|mjs)$/.test(f.name)){let source=await readFile(path,'utf8');source=source.replace(/(['"])(\.{1,2}\/[^'"\s<>]+\.(?:mjs|css))\1/g,(_,quote,url)=>quote+url+'?v='+cacheKey+quote);await writeFile(path,source);}}}
await versionAssets('dist');
await writeFile('dist/build-info.json',JSON.stringify({version,sourceCommit,cacheKey,coreFiles,coreSha256:digest.digest('hex')},null,2));
console.log('Codex Lite ready: dist/ (self-contained engine snapshot; original tools preserved)');
