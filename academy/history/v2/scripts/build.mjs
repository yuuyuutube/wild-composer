import {rm,mkdir,cp} from 'node:fs/promises';
const root=new URL('../',import.meta.url),dist=new URL('../dist/',import.meta.url);
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
for(const file of ['index.html','style.css','favicon.svg','src','vendor','docs','README.md'])await cp(new URL(file,root),new URL(file,dist),{recursive:true});
console.log('Academy built: dist/ — self-contained, relative paths, no network dependencies.');
