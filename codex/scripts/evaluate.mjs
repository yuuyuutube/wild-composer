import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {presets,clone,blank,compileStroke} from '../src/domain.mjs';import {renderAsset,wavBytes} from '../src/audio.mjs';import {midiBytes} from '../src/midi.mjs';import {importWild,exportWild,validateAsset} from '../src/validation.mjs';import {examples} from '../src/examples.mjs';
await mkdir('evaluation',{recursive:true});const schema=JSON.parse(await readFile('contracts/wmf-melody-v0.1.schema.json','utf8')),metrics=[];
async function output(name,a,wmf=true){validateAsset(a,schema);const r=renderAsset(a);if(wmf)await writeFile(`evaluation/${name}.wild.json`,exportWild(a));await writeFile(`evaluation/${name}.wav`,wavBytes(r));await writeFile(`evaluation/${name}.mid`,midiBytes(a));metrics.push({file:name,notes:a.notes.length,tracks:a.tracks.length,sampleRate:r.rate,samples:r.samples.length,musicSeconds:r.musicDuration,renderedSeconds:r.duration,peak:r.peak,dbfs:20*Math.log10(r.peak),bytes:44+r.samples.length*2});}
for(const name of ['melody-reference','free-pitch']){const a=importWild(await readFile(`fixtures/${name}.wild.json`,'utf8'),schema);await output(`${name}-roundtrip`,a);}
const reference=JSON.parse(await readFile('fixtures/melody-reference.wild.json','utf8'));
for(const patch of presets){const a=clone(reference);a.title=`音色比較 · ${patch.name}`;a.notes=a.notes.filter(n=>n.trackId==='lead');a.notes.forEach(n=>delete n.sourceStrokeId);a.strokes=[];a.tracks=[{...a.tracks[0],patchId:patch.id}];a.patches=[clone(patch)];await output(`patch-${patch.id.slice(6)}`,a,false);}
for(const brush of ['pencil','ribbon','spray']){
 const a=blank(`筆刷比較 · ${brush}`);a.lengthTicks=7680;a.assistance.pitchSnap='off';a.assistance.timeSnapTicks=0;
 const stroke={id:'brush-demo',trackId:'lead',brushId:brush,startTick:0,endTick:a.lengthTicks,pitchLow:48,pitchHigh:72,points:[{x:.1,y:.7,pressure:.6},{x:.3,y:.35,pressure:.8},{x:.45,y:.35,pressure:.8},{x:.65,y:.55,pressure:.5},{x:.8,y:.2,pressure:.65}],extensions:{'codex.paint':{seed:92}}};
 a.strokes=[stroke];a.seed=92;a.notes=compileStroke(stroke,a.assistance,{seed:92});await output(`brush-${brush}`,a);
}
for(const [i,a]of examples().entries())await output(`example-${i+1}`,a);
try{const a=importWild(await readFile('evaluation/cross-import.wild.json','utf8'),schema);await output('cross-import',a,false);}catch(e){if(e.code!=='ENOENT')throw e;console.log('UI cross-import not yet present; not synthesized.');}
await writeFile('evaluation/audio-metrics.json',JSON.stringify(metrics,null,2)+'\n');console.table(metrics.map(({file,musicSeconds,renderedSeconds,peak})=>({file,musicSeconds,renderedSeconds,peak:peak.toFixed(6)})));
