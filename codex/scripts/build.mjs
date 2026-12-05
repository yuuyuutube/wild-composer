import {mkdir,cp,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist');
for(const path of ['assets','index.html','style.css','src','contracts','evaluation','fixtures','02-chord-palette','03-rhythm-stamp','04-music-collage','05-melody-garden'])await cp(path,`dist/${path}`,{recursive:true});
console.log('Static build ready: dist/ (relative URLs, no network dependencies)');
