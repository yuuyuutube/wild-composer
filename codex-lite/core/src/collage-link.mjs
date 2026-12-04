import {sendAsset} from './exchange.mjs?v=1.3.2-6114aaafbe80';
import {returnInfo} from '../04-music-collage/exchange.mjs?v=1.3.2-6114aaafbe80';
// Small UI adapter only. Existing editor commands and databases stay unchanged.
export function installCollageLink({host,get,persist,notify,base='./',buttonClass=''}){
 const send=document.createElement('button');send.type='button';send.className=buttonClass;send.textContent='帶到 04 拼成作品';host.append(send);
 send.addEventListener('click',async()=>{try{await persist();const a=get(),id=await sendAsset(a,'collage');location.href=base+'04-music-collage/?handoff='+id+'#guide';}catch(e){notify(e.message+'；也可匯出 WMF，再到 04 匯入。');}});
 const back=document.createElement('button');back.type='button';back.className=buttonClass;back.textContent='帶回 04 原段落';back.hidden=true;host.append(back);
 const dock=document.createElement('aside');dock.className='collage-return-dock';dock.hidden=true;
 const note=document.createElement('span');note.textContent='正在為 04 的一幕創作';
 const returnButton=document.createElement('button');returnButton.type='button';returnButton.textContent='返回 04 繼續拼貼';dock.append(note,returnButton);document.querySelector('main')?.prepend(dock);
 const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./collage-link.css?v=1.3.2-6114aaafbe80',import.meta.url);document.head.append(link);
 const guideDock=dock.cloneNode(true),guideButton=guideDock.querySelector('button');document.getElementById('guide-dialog')?.append(guideDock);
 const refresh=()=>{const m=returnInfo(get());back.hidden=dock.hidden=guideDock.hidden=!m;};refresh();document.addEventListener('paint:change',refresh);document.addEventListener('click',()=>queueMicrotask(refresh));
 const returnToCollage=async()=>{try{await persist();const a=get(),m=returnInfo(a);if(!m)throw Error('沒有原段落資訊，請在 04 手動指定目標');(a.extensions??={})['codex.collageReturn']=m;const id=await sendAsset(a,'collage');location.href=base+'04-music-collage/?return='+id+'#guide';}catch(e){notify(e.message+'；可用 WMF 檔案帶回原段落。');}};
 for(const b of [back,returnButton,guideButton])b?.addEventListener('click',returnToCollage);
 return {refresh};
}
