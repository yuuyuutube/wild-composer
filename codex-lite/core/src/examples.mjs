import {blank,uid} from './domain.mjs?v=1.3.2-6114aaafbe80';
export function examples(){
 const one=blank('窗邊的留白');one.tracks[0].patchId='codex-amber';
 one.notes=[[480,480,60,.62],[1080,720,64,.7],[2280,900,67,.58],[4680,480,60,.6],[5280,720,64,.68],[6480,1440,62,.5],[10080,480,67,.5],[10800,1440,64,.45]].map(([s,d,p,v])=>({id:uid(),trackId:'lead',startTick:s,durationTicks:d,pitch:p,velocity:v}));
 const two=blank('折角之後');two.tracks[0].patchId='codex-wood';two.tempoBpm=116;two.tracks.push({id:'reply',name:'回聲',patchId:'codex-glass',gain:.58});
 two.notes=[[240,360,60],[960,240,67],[1320,600,64],[2400,240,60],[2760,720,69],[4200,360,60],[4920,240,67],[5280,600,64],[6360,240,66],[6720,960,62],[8640,360,60],[9360,240,67],[9720,1320,64]].map(([s,d,p],i)=>({id:uid(),trackId:'lead',startTick:s,durationTicks:d,pitch:p,velocity:i%3===0?.82:.57}));
 two.notes.push(...[3840,7680,11520].map((s,i)=>({id:uid(),trackId:'reply',startTick:s,durationTicks:600,pitch:[72,74,71][i],velocity:.4})));
 const three=blank('失重的金屬');three.tracks[0].patchId='codex-orbit';three.assistance={...three.assistance,mode:'zero-gravity',pitchSnap:'off',timeSnapTicks:0};
 three.notes=[{id:uid(),trackId:'lead',startTick:337,durationTicks:3200,pitch:61.25,velocity:.65,pitchCurve:[{tickOffset:0,semitones:0},{tickOffset:900,semitones:4.2},{tickOffset:1900,semitones:-1.6},{tickOffset:3200,semitones:2.35}]},{id:uid(),trackId:'lead',startTick:5301,durationTicks:4400,pitch:66.125,velocity:.55,pitchCurve:[{tickOffset:0,semitones:0},{tickOffset:2200,semitones:-7.35},{tickOffset:4400,semitones:1.25}]},{id:uid(),trackId:'lead',startTick:11771,durationTicks:1800,pitch:63.75,velocity:.4}];
 return [one,two,three];
}
