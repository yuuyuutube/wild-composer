import {waveFrame} from './water.mjs?v=1.3.2-6114aaafbe80';
export const themeFor=genre=>genre==='jazz'?'wine':genre==='anime'?'arcane':'ocean';
export function sceneFrame(theme,W,H,shift=0,tick=0,strength=1){
 if(!Number.isFinite(W)||!Number.isFinite(H)||W<=0||H<=0)throw Error('Invalid scene dimensions');
 if(!['wine','arcane'].includes(theme))return waveFrame(W,H,shift,tick,strength);
 const a=Math.max(0,Math.min(1,Number.isFinite(strength)?strength:0)),t=Number.isFinite(tick)?tick:0,phase=t/3840*Math.PI*2,n=x=>+x.toFixed(2),s=(i,scale)=>(Math.sin(phase+i)-Math.sin(i))*scale*a;
 if(theme==='wine'){
  const dy=s(.3,H*.035),swirl=s(1.1,W*.035);
  return {layers:[
   `M${n(W*.3)} ${n(H*.43+dy)}C${n(W*.49+swirl)} ${n(H*.30-dy)} ${n(W*.7)} ${n(H*.57+dy)} ${n(W*.99)} ${n(H*.42-dy)}V${H}H${n(W*.3)}Z`,
   `M${n(W*.3)} ${n(H*.54-dy)}C${n(W*.48)} ${n(H*.78+dy)} ${n(W*.74+swirl)} ${n(H*.32-dy)} ${n(W*.99)} ${n(H*.57+dy)}V${H}H${n(W*.3)}Z`,
   `M${n(W*.31)} ${n(H*.7+dy)}C${n(W*.55-swirl)} ${n(H*.47-dy)} ${n(W*.76)} ${n(H*.88+dy)} ${n(W*.99)} ${n(H*.64-dy)}V${H}H${n(W*.31)}Z`],foam:`M${n(W*.42)} ${n(H*.5+dy)}C${n(W*.56)} ${n(H*.65-dy)} ${n(W*.7+swirl)} ${n(H*.39+dy)} ${n(W*.87)} ${n(H*.51-dy)}`,transforms:{garnish:`rotate(${n(Math.sin(phase)*6*a)})`,drop:`translate(0 ${n(-Math.sin(phase*2)*H*.018*a)})`}};
 }
 const drift=s(.4,W*.04),lift=s(1.1,H*.04);
 return {layers:[
  `M0 ${H}C${n(W*.02)} ${n(H*.54)} ${n(W*.48+drift)} ${n(H*.82)} ${n(W*.67)} ${n(H*.08+lift)}C${n(W*.95)} ${n(H*.5)} ${n(W*.5-drift)} ${n(H*.7)} ${n(W*.62)} ${H}Z`,
  `M${n(W*.08)} ${H}C${n(W*.38+drift)} ${n(H*.85)} ${n(W*.04)} ${n(H*.4+lift)} ${n(W*.71)} ${n(H*.16)}C${n(W*.38)} ${n(H*.57-lift)} ${n(W*.64-drift)} ${n(H*.64)} ${n(W*.42)} ${H}Z`,
  `M${n(W*.15)} ${H}C${n(W*.24)} ${n(H*.68+lift)} ${n(W*.62+drift)} ${n(H*.66)} ${n(W*.75)} ${n(H*.26)}C${n(W*.68)} ${n(H*.81-lift)} ${n(W*.36-drift)} ${n(H*.82)} ${n(W*.34)} ${H}Z`],foam:`M${n(W*.24)} ${n(H*.92)}C${n(W*.19+drift)} ${n(H*.61+lift)} ${n(W*.65)} ${n(H*.63-lift)} ${n(W*.74)} ${n(H*.3)}`,transforms:{orbit:`rotate(${a? n(((t%15360)+15360)%15360/15360*360):0})`,gem:`translate(0 ${n(-Math.sin(phase)*H*.018*a)})`}};
}
function lemon(radius){
 const wedges=Array.from({length:8},(_,i)=>{const t=i*Math.PI/4+.07,u=(i+1)*Math.PI/4-.07;return `<path d="M0 0L${Math.cos(t)*radius*.78} ${Math.sin(t)*radius*.78}A${radius*.78} ${radius*.78} 0 0 1 ${Math.cos(u)*radius*.78} ${Math.sin(u)*radius*.78}Z" fill="${i%2?'#f7cc41':'#efd354'}"/>`;}).join('');
 return `<circle r="${radius}" fill="#ddb22b"/><circle r="${radius*.91}" fill="#fff2b9"/>${wedges}<circle r="${radius*.1}" fill="#fff6d1"/>`;
}
export function themedArtwork({theme,W,H,seed,shape,hero,notes=[],sections=null}){
 const prefix=`${theme}-${seed}-${hero}-${shape}`,shift=(seed%17)-8,frame=sceneFrame(theme,W,H,shift),points=notes.slice(0,50),span=Math.max(1,...points.map(n=>n.startTick+n.durationTicks)),lo=Math.min(48,...points.map(n=>n.pitch)),hi=Math.max(76,...points.map(n=>n.pitch));
 const common=`class="sea-art ${hero?'hero-art':''} scene-${theme}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" data-theme="${theme}" data-wave-width="${W}" data-wave-height="${H}" data-wave-shift="${shift}" fill="none" aria-hidden="true"`;
 const grain=`<pattern id="grain-${prefix}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="2" r=".4" fill="${theme==='wine'?'#672639':'#a5bbeb'}" opacity=".12"/></pattern>`;
 const pathLayers=colors=>frame.layers.map((d,i)=>`<path class="wave-layer" data-layer="${i}" d="${d}" fill="${colors[i]}"/>`).join('');
 const texture=`<rect width="${W}" height="${H}" fill="url(#grain-${prefix})"/>`;
 if(theme==='wine'){
  const bowl=`M${W*.37} ${H*.28}C${W*.39} ${H*.95} ${W*.92} ${H*.95} ${W*.94} ${H*.28}Z`;
  const bubbles=points.map(n=>`<circle cx="${W*(.43+.43*n.startTick/span)}" cy="${H*(.65-.14*(n.pitch-lo)/(hi-lo))}" r="${Math.max(1.2,H*.008)}" fill="#fbe5c9" opacity=".55"/>`).join('');
  const measures=sections?.map((s,i)=>`<circle cx="${W*(.44+.42*i/Math.max(1,sections.length-1))}" cy="${H*.58}" r="${H*(.008+s.gain*.014)}" fill="#edb2ac" opacity=".65"/>`).join('')??bubbles;
  return `<svg ${common}><defs>${grain}<clipPath id="bowl-${prefix}"><path d="${bowl}"/></clipPath></defs><rect width="${W}" height="${H}" fill="#f5e2d9"/><path d="M${W*.78} 0H${W}V${H}H${W*.82}Q${W*.66} ${H*.5} ${W*.78} 0" fill="#ecd0c4"/><ellipse cx="${W*.65}" cy="${H*.95}" rx="${W*.23}" ry="${H*.025}" fill="#8c2548" opacity=".12"/><g class="wine-vessel"><path d="${bowl}" fill="#fff6ef" fill-opacity=".6"/><g clip-path="url(#bowl-${prefix})">${pathLayers(['#bb586a','#902945','#5b1834'])}<path class="wave-foam" d="${frame.foam}" stroke="#f9c0ad" stroke-width="${hero?4:1.5}" opacity=".7"/>${measures}</g><path d="${bowl}" stroke="#ba8990" stroke-width="${hero?4:1.5}"/><ellipse cx="${W*.655}" cy="${H*.28}" rx="${W*.285}" ry="${H*.045}" stroke="#c19397" stroke-width="${hero?4:1.5}"/><path d="M${W*.655} ${H*.79}V${H*.94}M${W*.51} ${H*.95}H${W*.8}" stroke="#a66d7c" stroke-width="${hero?5:2}" stroke-linecap="round"/><path d="M${W*.405} ${H*.4}Q${W*.43} ${H*.65} ${W*.52} ${H*.7}" stroke="#fff8ec" stroke-width="${hero?7:2.5}" stroke-linecap="round" opacity=".6"/></g><g transform="translate(${W*.19} ${H*.27})"><g class="scene-motion lemon-slice" data-motion="garnish">${lemon(H*.19)}<path d="M${H*.12} -${H*.17}Q${H*.34} -${H*.3} ${H*.29} -${H*.05}Q${H*.16} -${H*.02} ${H*.12} -${H*.17}" fill="#697a47"/></g></g><g transform="translate(${W*.22} ${H*.65})"><g class="scene-motion" data-motion="drop"><path d="M0 -${H*.07}C-${H*.07} ${H*.01} -${H*.03} ${H*.08} 0 ${H*.08}C${H*.05} ${H*.08} ${H*.07} ${H*.01} 0 -${H*.07}Z" fill="#902945"/></g></g>${texture}</svg>`;
 }
 const stars=points.map(n=>`<circle cx="${W*(.13+.74*n.startTick/span)}" cy="${H*(.7-.48*(n.pitch-lo)/(hi-lo))}" r="${Math.max(1.1,H*.006)}" fill="#e7e2ff" opacity=".7"/>`).join('');
 const r=H*.23,ring=Array.from({length:12},(_,i)=>`<path d="M0 -${r*.98}V-${r*1.08}" transform="rotate(${i*30})" stroke="#cbb7ff" stroke-width="${hero?4:1.5}"/>`).join(''),size=H*.16;
 const bands=sections?.map((s,i)=>`<path d="M0 -${H*.014+s.gain*H*.018}L${H*.014} 0L0 ${H*.014+s.gain*H*.018}L-${H*.014} 0Z" transform="translate(${W*(.14+.7*i/Math.max(1,sections.length-1))} ${H*.79})" fill="#c9afff" opacity=".65"/>`).join('')??stars;
 return `<svg ${common}><defs>${grain}<linearGradient id="mana-${prefix}" x1="0" y1="1" x2=".7" y2="0"><stop stop-color="#443b91"/><stop offset=".6" stop-color="#6c66c4"/><stop offset="1" stop-color="#8be3d6"/></linearGradient></defs><rect width="${W}" height="${H}" fill="#17162f"/><path d="M${W*.93} 0L${W*.1} ${H}" stroke="#5b4d82" opacity=".3" stroke-width="${hero?3:1}"/><circle cx="${W*.86}" cy="${H*.74}" r="${H*.2}" stroke="#514274" opacity=".35"/>${pathLayers(['#30265c','#58469a',`url(#mana-${prefix})`])}<path class="wave-foam" d="${frame.foam}" stroke="#b0efe2" stroke-width="${hero?4:1.3}" opacity=".75"/><g transform="translate(${W*.23} ${H*.65})"><g class="scene-motion magic-circle" data-motion="orbit"><circle r="${r}" stroke="#a18cdb" stroke-width="${hero?3:1.1}"/><circle r="${r*.77}" stroke="#b6d7e7" stroke-dasharray="${r*.08} ${r*.06}"/><path d="M0 -${r*.62}L${r*.54} ${r*.31}H-${r*.54}ZM0 ${r*.62}L-${r*.54} -${r*.31}H${r*.54}Z" stroke="#cfbef8" stroke-width="${hero?3:1}"/>${ring}<circle r="${r*.12}" fill="#c5baf6"/></g></g>${bands}<g transform="translate(${W*.74} ${H*.26})"><g class="scene-motion magic-gem" data-motion="gem"><path d="M0 -${size}L${size*.64} 0L0 ${size}L-${size*.64} 0Z" fill="#b7f2df"/><path d="M0 -${size}V${size}L-${size*.64} 0Z" fill="#6c9cda"/><path d="M0 -${size}L${size*.28} 0L0 ${size}L-${size*.24} 0Z" fill="#e1f9ef"/><path d="M-${size*.64} 0H${size*.64}" stroke="#fff9e7" stroke-opacity=".6"/></g></g><path d="M${W*.9} ${H*.13}v${H*.08}m-${H*.04} -${H*.04}h${H*.08}" stroke="#cbb7ff" stroke-width="${hero?3:1.5}"/>${texture}</svg>`;
}
