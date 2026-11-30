import {groupHomepage} from './homepage.mjs';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const project=fileURLToPath(new URL('../',import.meta.url));
process.chdir(project);
const git=(args,cwd=project)=>execFileSync('git',['-c','credential.helper=','-c','credential.helper=!gh auth git-credential',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim();
const remote=git(['remote','get-url','origin']);
const author=git(['config','user.name']),email=git(['config','user.email']);
await import('./build-pages.mjs');
const checkout=await mkdtemp(join(tmpdir(),'wild-composer-pages-'));
try{
 const exists=git(['ls-remote','--heads',remote,'gh-pages']);
 if(exists)git(['clone','--quiet','--depth','1','--branch','gh-pages',remote,checkout]);
 else{git(['init','--quiet','-b','gh-pages'],checkout);git(['remote','add','origin',remote],checkout);}
 git(['config','user.name',author],checkout);git(['config','user.email',email],checkout);
 await rm(join(checkout,'codex'),{recursive:true,force:true});
 await cp(join(project,'_site/codex'),join(checkout,'codex'),{recursive:true});
 // Preserve other tracks; add the authorized Codex entrances to the current shared homepage.
 try{await readFile(join(checkout,'index.html'));}catch(e){if(e.code!=='ENOENT')throw e;await cp(join(project,'_site/index.html'),join(checkout,'index.html'));}
 const homepage=join(checkout,'index.html');let home=await readFile(homepage,'utf8');
 home=groupHomepage(home);
 await writeFile(homepage,home);
 await writeFile(join(checkout,'.nojekyll'),'');
 git(['add','--','codex','index.html','.nojekyll'],checkout);
 if(git(['status','--porcelain'],checkout)){const source=git(['rev-parse','--short','HEAD']);git(['commit','--quiet','-m',`deploy: publish Codex Melody Paint (${source})`],checkout);git(['push','origin','HEAD:gh-pages'],checkout);}
 console.log('Published static files: https://yuuyuutube.github.io/wild-composer/codex/');
}finally{await rm(checkout,{recursive:true,force:true});}
