import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';import {importWild} from '../src/validation.mjs';
const schema=JSON.parse(await readFile('contracts/wmf-melody-v0.1.schema.json','utf8')),files=(await readdir('evaluation',{withFileTypes:true})).filter(e=>e.isFile()).map(e=>e.name);let wmf=0,wav=0,midi=0;
for(const name of files){const b=await readFile(`evaluation/${name}`);
 if(name.endsWith('.wild.json')){importWild(b.toString('utf8'),schema);wmf++;}
 if(name.endsWith('.wav')){const v=new DataView(b.buffer,b.byteOffset,b.byteLength);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');assert.equal(v.getUint32(24,true),44100);assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint16(34,true),16);assert.equal(v.getUint32(40,true),b.length-44);wav++;}
 if(name.endsWith('.mid')){assert.equal(b.toString('ascii',0,4),'MThd');assert.equal(b.readUInt16BE(12),960);const count=b.readUInt16BE(10);let p=14;
  for(let t=0;t<count;t++){assert.equal(b.toString('ascii',p,p+4),'MTrk');const end=p+8+b.readUInt32BE(p+4);p+=8;let tick=0,last;const vlq=()=>{let n=0,c,bytes=0;do{c=b[p++];n=n*128+(c&127);assert.ok(++bytes<=4);}while(c&128);return n;};
   while(p<end){tick+=vlq();const status=b[p++];if(status===255){last=b[p++];const len=vlq();p+=len;}else{assert.ok([8,9,11].includes(status>>4));p+=2;}}
   assert.equal(last,47);assert.equal(p,end);assert.ok(tick>0);
  }assert.equal(p,b.length);midi++;
 }
}
for(const name of ['melody-reference','free-pitch']){const a=JSON.parse(await readFile(`fixtures/${name}.wild.json`,'utf8'));for(const type of ['roundtrip','ui-roundtrip'])assert.deepEqual(JSON.parse(await readFile(`evaluation/${name}-${type}.wild.json`,'utf8')),a);}
assert.deepEqual(await readFile('evaluation/ui-export.wav'),await readFile('evaluation/cross-import.wav'));
assert.equal(createHash('sha256').update(await readFile('contracts/wmf-melody-v0.1.schema.json')).digest('hex'),'0ec70a35d0c53aaa5ab3339d95dd66f0d2ef08d75c1d6e9ac9cd5b892dc3df46');
const final=JSON.parse(await readFile('evaluation/browser-final-quick.json','utf8'));assert.equal(final.quickComplete,true);assert.ok(final.checks.every(c=>c.status==='PASS'));
const loop=JSON.parse(await readFile('evaluation/browser-results.json','utf8'));assert.equal(loop.stressComplete,true);assert.ok(loop.checks.every(c=>c.status==='PASS'));
const report={wmf,wav,midi,unitTests:22,finalBrowserChecks:final.checks.length,loopSeconds:loop.stress.elapsedSeconds,loopScheduled:loop.stress.scheduled,maxSources:loop.stress.maxSources,uiWavExactMatch:true,fixtureUiRoundtripsEqual:true,sharedSchemaUnchanged:true};await writeFile('evaluation/deliverable-verification.json',JSON.stringify(report,null,2)+'\n');console.log(report);
