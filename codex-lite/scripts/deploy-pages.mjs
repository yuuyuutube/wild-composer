import {cp,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';import {execFileSync} from 'node:child_process';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
import {groupHomepage} from '../../codex/scripts/homepage.mjs';
const project=fileURLToPath(new URL('../',import.meta.url));process.chdir(project);
const git=(args,cwd=project)=>execFileSync('git',['-c','credential.helper=','-c','credential.helper=!gh auth git-credential',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim();
await import('./build.mjs');const remote=git(['remote','get-url','origin']),source=git(['rev-parse','--short','HEAD']),checkout=await mkdtemp(join(tmpdir(),'wild-composer-lite-pages-'));
try{
 git(['clone','--quiet','--depth','1','--branch','gh-pages',remote,checkout]);git(['config','user.name',git(['config','user.name'])],checkout);git(['config','user.email',git(['config','user.email'])],checkout);
 for(let attempt=0;attempt<3;attempt++){
  const base=git(['rev-parse','HEAD'],checkout);
  await rm(join(checkout,'codex-lite'),{recursive:true,force:true});await cp(join(project,'dist'),join(checkout,'codex-lite'),{recursive:true});
  const homepage=join(checkout,'index.html');await writeFile(homepage,groupHomepage(await readFile(homepage,'utf8')));await writeFile(join(checkout,'.nojekyll'),'');
  git(['add','--','codex-lite','index.html','.nojekyll'],checkout);if(!git(['status','--porcelain'],checkout))break;
  git(['commit','--quiet','-m','deploy: publish Codex Lite ('+source+')'],checkout);
  try{git(['push','origin','HEAD:gh-pages'],checkout);break;}
  catch(error){if(attempt===2)throw error;git(['fetch','--quiet','--depth','1','origin','gh-pages'],checkout);if(git(['rev-parse','FETCH_HEAD'],checkout)===base)throw error;git(['reset','--hard','FETCH_HEAD'],checkout);console.log('Another track published; preserving newest files and retrying.');}
 }
 console.log('Published: https://yuuyuutube.github.io/wild-composer/codex-lite/');
}finally{await rm(checkout,{recursive:true,force:true});}
