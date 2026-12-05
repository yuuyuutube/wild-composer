import {pitchLabel} from './music.mjs';
export const icons = {
  play:'<path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
  book:'<path d="M12 6c-3-3-7-3-10-1v14c3-2 7-2 10 1 3-3 7-3 10-1V5c-3-2-7-2-10 1Z"/><path d="M12 6v14"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  sound:'<path d="m11 4-5 4H2v8h4l5 4ZM15 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14"/>',
  flask:'<path d="M8 3h8m-6 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  reset:'<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>',
};
export const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.book}</svg>`;
export function notesDiagram(type='major', {blind=false,count=3}={}){
  const pitches=[60,type==='minor'?63:64,67], colors=['#2f45c9','#e5482f','#11806a'];
  return `<svg class="notes-diagram" viewBox="0 0 500 260" role="img" aria-label="${blind?'三個音，中間的音只差半音':pitches.slice(0,count).map(pitchLabel).join('、')}">
  <path d="M35 30V224H470" fill="none" stroke="#d8cfc0"/>
  ${[0,1,2,3,4,5,6,7].map(i=>`<path d="M35 ${224-i*26}H470" stroke="#e6dfd2" ${i%2?'stroke-dasharray="3 5"':''}/>`).join('')}
  ${pitches.map((p,i)=>{const y=224-(p-60)*26;return `<g opacity="${i<count?1:.13}"><rect x="${82+i*105}" y="${y-13}" width="90" height="26" rx="13" fill="${colors[i]}"/><text x="${127+i*105}" y="${y+5}" text-anchor="middle" fill="#fff" font-size="14" font-weight="600">${blind?['低','中','高'][i]:pitchLabel(p)}</text>${!blind?`<text x="${127+i*105}" y="253" text-anchor="middle" fill="#625a50" font-size="13">${['根音','三音','五音'][i]}</text>`:''}</g>`;}).join('')}
  ${!blind?`<path d="M51 224v-${(pitches[1]-60)*26}m-4 0h8m-8 ${(pitches[1]-60)*26}h8" stroke="#e5482f" fill="none"/><text x="46" y="${216-(pitches[1]-60)*13}" text-anchor="middle" fill="#b8321f" font-size="13">${pitches[1]-60}</text>`:''}
  </svg>`;
}
export function timeline(mode='sequence'){
  return `<svg viewBox="0 0 650 215" class="timeline" role="img" aria-label="${mode==='single'?'C 單音':mode==='sequence'?'C、E、G 依序響起':'C、E、G 同時響起'}">
  ${[60,64,67].map((p,i)=>`<text x="10" y="${176-i*60}" fill="#625a50" font-size="14">${pitchLabel(p)}</text><path d="M60 ${170-i*60}H620" stroke="#ddd5c8"/>`).join('')}
  ${[60,64,67].slice(0,mode==='single'?1:3).map((p,i)=>`<rect x="${85+(mode==='sequence'?i*175:0)}" y="${155-i*60}" width="${mode==='sequence'?140:480}" height="30" rx="6" fill="${['#2f45c9','#e5482f','#11806a'][i]}"/>`).join('')}
  <text x="60" y="211" fill="#625a50" font-size="13">開始</text><text x="620" y="211" fill="#625a50" font-size="13" text-anchor="end">時間</text></svg>`;
}
export function melodyDiagram(){
 return `<svg viewBox="0 0 640 160" class="melody" role="img" aria-label="不變的原創短句 G5、G5、C6、G5"><path d="M40 45h560M40 105h560" stroke="#ddd5c8"/><text x="0" y="50" fill="#625a50" font-size="13">C6</text><text x="0" y="110" fill="#625a50" font-size="13">G5</text>${[105,105,45,105].map((y,i)=>`<rect x="${65+i*135}" y="${y-12}" width="98" height="24" rx="12" fill="#2f45c9"/>`).join('')}<text x="320" y="155" text-anchor="middle" fill="#625a50" font-size="13">主旋律 · 四個音，兩個音高</text></svg>`;
}
