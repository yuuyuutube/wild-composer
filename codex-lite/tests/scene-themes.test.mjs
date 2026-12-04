import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {scene,poster} from '../art.mjs';
import {sceneFrame} from '../scene-themes.mjs';
import {waveFrame} from '../water.mjs';

test('entry illustration and coastal artwork keep the original ocean',()=>{
 assert.equal(createHash('sha256').update(scene({hero:true,panorama:true,seed:429})).digest('hex'),'2203f32cbf564ff5f9e0d624e2bb0ea7524d037988d0c81a40011198a4704efb');
 assert.equal(scene({genre:'city-pop',seed:18}),scene({seed:18}));
 assert.deepEqual(sceneFrame('ocean',360,210,3,915,.6),waveFrame(360,210,3,915,.6));
});
test('distinct scene silhouettes, clipped wine and complete standalone covers',()=>{
 for(const genre of ['jazz','anime']){
  const art=scene({genre,seed:81});assert.ok(!art.includes('class="rider"'));assert.ok(!/NaN|Infinity/.test(art));
  if(genre==='jazz'){assert.ok(art.includes('wine-vessel'));assert.ok(art.includes('lemon-slice'));const id=art.match(/clip-path="url\(#([^)]*)\)"/)[1];assert.ok(art.includes(`id="${id}"`));}
  else {assert.ok(art.includes('magic-circle'));assert.ok(art.includes('magic-gem'));}
  const cover=poster({genre,seed:81,title:'<海 & 夢>'},[]);assert.ok(cover.includes('xmlns="http://www.w3.org/2000/svg"'));assert.ok(cover.includes('&lt;海 &amp; 夢&gt;'));assert.ok(cover.includes('viewBox="0 0 1200 820"'));assert.ok(!cover.includes('<海'));
 }
});
test('themed motion loops cleanly, stops for reduced motion and stays finite',()=>{
 for(const theme of ['wine','arcane'])for(const [w,h] of [[360,210],[1200,650]]){
  const rest=sceneFrame(theme,w,h,1,0,0);
  assert.deepEqual(sceneFrame(theme,w,h,1,1903,0),rest);
  assert.deepEqual(sceneFrame(theme,w,h,1,15360),sceneFrame(theme,w,h,1,0));
  assert.notDeepEqual(sceneFrame(theme,w,h,1,960),sceneFrame(theme,w,h,1,0));
  for(const t of [0,960,3000,-250,NaN,Infinity])assert.ok(!/NaN|Infinity/.test(JSON.stringify(sceneFrame(theme,w,h,1,t))));
 }
});
