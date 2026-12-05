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
export function notesDiagram(type='major',{count=3}={}){
 const pitches=[60,type==='minor'?63:64,67].slice(0,count);
 return `<svg class="notes-diagram" viewBox="0 0 470 255" role="img" aria-label="${pitches.map(pitchLabel).join('、')}，同時彈奏">
 ${Array.from({length:8},(_,i)=>`<path d="M44 ${220-i*26}H420" stroke="#ddd5c8" stroke-dasharray="3 4"/>`).join('')}
 ${pitches.map((p,i)=>{
  const y=220-(p-60)*26,d=p-pitches[i-1];
  return `<rect x="133" y="${y-16}" width="204" height="32" rx="8" fill="${['#2f45c9','#e5482f','#11806a'][i]}"/><text x="235" y="${y+6}" text-anchor="middle" fill="white" font-size="17">${pitchLabel(p)}　${['根音','三音','五音'][i]}</text>
  ${i?`<path d="M350 ${y}h14v${d*26}h-14" fill="none" stroke="#8f877c"/><text x="375" y="${y+13*d+5}" font-size="15" fill="#625a50">${d} 半音</text>`:''}`;
 }).join('')}</svg>`;
}
export function timeline(mode='sequence'){
  return `<svg viewBox="0 0 650 215" class="timeline" role="img" aria-label="${mode==='single'?'C 單音':mode==='sequence'?'C、E、G 依序響起':'C、E、G 同時響起'}">
  ${[60,64,67].map((p,i)=>`<text x="10" y="${176-(p-60)*17}" fill="#625a50" font-size="14">${pitchLabel(p)}</text><path d="M60 ${170-(p-60)*17}H620" stroke="#ddd5c8"/>`).join('')}
  ${[60,64,67].slice(0,mode==='single'?1:3).map((p,i)=>`<rect x="${85+(mode==='sequence'?i*175:0)}" y="${155-(p-60)*17}" width="${mode==='sequence'?140:437.5}" height="30" rx="6" fill="${['#2f45c9','#e5482f','#11806a'][i]}"/>`).join('')}
  <text x="60" y="211" fill="#625a50" font-size="13">開始</text><text x="620" y="211" fill="#625a50" font-size="13" text-anchor="end">時間</text></svg>`;
}
