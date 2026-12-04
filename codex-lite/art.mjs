import {waveFrame} from './water.mjs?v=1.3.2-6114aaafbe80';
import {themeFor,themedArtwork} from './scene-themes.mjs?v=1.3.2-6114aaafbe80';
export const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const icons={play:'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 5L19 12L8 19Z" fill="currentColor"/></svg>',stop:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',dice:'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" stroke-width="1.7"/><g fill="currentColor"><circle cx="8" cy="8" r="1.3"/><circle cx="16" cy="8" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="8" cy="16" r="1.3"/><circle cx="16" cy="16" r="1.3"/></g></svg>',check:'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12L10 17L19 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
function rider(kind,color,x,y,size=30){
 const shape=kind==='square'?`<rect x="-${size/2}" y="-${size/2}" width="${size}" height="${size}" rx="3" fill="${color}"/><rect x="-${size*.3}" y="-${size*.3}" width="${size*.6}" height="${size*.6}" rx="1" fill="none" stroke="#fff5df" opacity=".65"/>`:kind==='tri'?`<path d="M0 -${size*.6}L${size*.55} ${size*.4}H-${size*.55}Z" fill="${color}"/><path d="M0 -3L7 8H-7Z" fill="#f0b43c"/>`:`<circle r="${size*.5}" fill="${color}"/><path d="M-${size*.3} -${size*.36}L${size*.3} ${size*.36}" stroke="#fff5df" stroke-width="${size*.19}" opacity=".4"/>`;
 return `<g transform="translate(${x} ${y})"><g class="rider">${shape}</g></g>`;
}
export function scene({shape='disc',color='#e5533d',notes=[],sections=null,seed=1,hero=false,panorama=false,genre}={}){
 const W=hero?1200:360,H=hero?(panorama?360:650):210,shift=(seed%17)-8;
 const theme=themeFor(genre);if(theme!=='ocean')return themedArtwork({theme,W,H,seed,shape,hero,notes,sections});
 const sunset=genre==='rock';
 const waves=waveFrame(W,H,shift);
 const points=notes.slice(0,50),span=Math.max(1,...points.map(n=>n.startTick+n.durationTicks)),pitches=points.map(n=>n.pitch),lo=Math.min(48,...pitches),hi=Math.max(76,...pitches);
 const dots=points.map(n=>`<ellipse cx="${(28+n.startTick/span*(W-56)).toFixed(1)}" cy="${(H*.67-(n.pitch-lo)/(hi-lo)*H*.2).toFixed(1)}" rx="${Math.max(2,Math.min(11,n.durationTicks/span*W*.6)).toFixed(1)}" ry="2" fill="#fbf3e3" opacity=".65"/>`).join('');
 const bands=sections?sections.map((s,i)=>`<rect x="${25+i*(W-50)/sections.length}" y="${H*.86-s.gain*H*.2}" width="${(W-50)/sections.length-6}" height="${s.gain*H*.2}" rx="3" fill="${['#b7d6cb','#4b9790','#e5533d','#f0b43c'][i%4]}" opacity=".85"/>`).join(''):dots;
 return `<svg class="sea-art${sunset?' scene-sunset':''} ${hero?'hero-art':''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="${panorama?'xMidYMax slice':'xMidYMid meet'}" data-wave-width="${W}" data-wave-height="${H}" data-wave-shift="${shift}" fill="none" aria-hidden="true"><defs><pattern id="grain-${seed}-${hero}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="2" r=".35" fill="#1d5a62" opacity=".13"/><circle cx="5" cy="6" r=".4" fill="#fbf3e3" opacity=".4"/></pattern></defs><rect width="${W}" height="${H}" fill="${sunset?'#e99455':'#f1e6d2'}"/><circle cx="${W*(panorama?.72:.77)}" cy="${H*.32}" r="${H*.22}" fill="${sunset?'#ffe1a3':'#f3c48d'}"/>${waves.layers.map((d,i)=>`<path class="wave-layer" data-layer="${i}" d="${d}" fill="${['#b7d6cb','#4b9790','#1d5a62'][i]}"/>`).join('')}<path class="wave-foam" d="${waves.foam}" stroke="#fbf3e3" stroke-width="${hero?4:2}" opacity=".8"/>${bands}${rider(shape,color,W*.67,H*.46,hero?90:39)}${hero?rider('square','#f0b43c',W*.43,H*.58,62)+rider('tri','#232b3a',W*.28,H*.48,70)+rider('disc','#ef9c94',W*.13,H*.48,32):''}<rect width="${W}" height="${H}" fill="url(#grain-${seed}-${hero})"/></svg>`;
}
export function poster(p,notes){
 const artwork=scene({hero:true,seed:p.seed,notes,genre:p.genre});
 if(themeFor(p.genre)!=='ocean'){
  const dark=p.genre==='anime',background=dark?'#17162f':'#f5e2d9',ink=dark?'#e1f9ef':'#5b1834';
  const inner=artwork.slice(artwork.indexOf('>')+1,artwork.lastIndexOf('</svg>'));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 820" role="img"><rect width="1200" height="820" fill="${background}"/><text x="60" y="65" font-family="Helvetica Neue,sans-serif" font-size="16" letter-spacing="4" fill="${ink}">WILD COMPOSER · LITE</text><text x="60" y="122" font-family="PingFang TC,sans-serif" font-size="32" fill="${ink}">${escape(p.title.slice(0,28))}</text><g transform="translate(0 170)">${inner}</g></svg>`;
 }
 return artwork.replace('aria-hidden="true"','role="img"').replace('</svg>',`<rect x="45" y="35" width="1110" height="130" fill="${p.genre==='rock'?'#e99455':'#f1e6d2'}"/><text x="60" y="72" font-family="Helvetica Neue,sans-serif" font-size="16" letter-spacing="4" fill="#1d5a62">WILD COMPOSER · LITE</text><text x="60" y="126" font-family="PingFang TC,sans-serif" font-size="32" fill="#1f2b2c">${escape(p.title.slice(0,28))}</text></svg>`);
}
