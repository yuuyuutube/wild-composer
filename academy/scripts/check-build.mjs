import {readFile,stat} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(fileURLToPath(new URL('../dist/',import.meta.url))),seen=new Set();
async function check(path){
 path=resolve(path);if(!path.startsWith(root+sep))throw Error('Dependency escapes build: '+path);if(seen.has(path))return;seen.add(path);await stat(path);const text=await readFile(path,'utf8');
 if(path.endsWith('.mjs'))for(const m of text.matchAll(/\b(?:import|export)\s+(?:[^'";]*?\s+from\s*)?['"]([^'"]+)['"]/g)){if(!m[1].startsWith('.'))throw Error('External module: '+m[1]);await check(resolve(dirname(path),m[1]));}
 if(path.endsWith('.html'))for(const m of text.matchAll(/(?:src|href)="(\.[^"]+)"/g))await check(resolve(dirname(path),m[1]));
}
await check(resolve(root,'index.html'));console.log(`PASS: ${seen.size} built files, all runtime dependencies contained in dist/.`);
