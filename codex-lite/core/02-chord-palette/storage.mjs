import {clone} from '../src/domain.mjs?v=1.3.2-6114aaafbe80';
export const DATABASE='wild-composer-codex-harmony-v1';
export async function openHarmonyStore(){
 if(!globalThis.indexedDB)throw Error('無法使用本機儲存，請立即下載專案備份');
 return new Promise((resolve,reject)=>{const r=indexedDB.open(DATABASE,1);r.onupgradeneeded=()=>{r.result.createObjectStore('projects',{keyPath:'key'});r.result.createObjectStore('swatches',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('資料庫被另一個分頁鎖住，請關閉舊分頁後再試'));});
}
export const stored=(db,store,mode,run)=>new Promise((resolve,reject)=>{if(!db){reject(Error('本機儲存不可用，請下載專案備份'));return;}const tx=db.transaction(store,mode);let result;try{const r=run(tx.objectStore(store));if(r)r.onsuccess=()=>result=r.result;}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve(clone(result));tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('儲存未完成'));});
export function validateSwatch(w){
 if(!w||typeof w.id!=='string'||w.id.length>160||typeof w.name!=='string'||!w.name.trim()||w.name.length>100||!/^#[0-9a-f]{6}$/i.test(w.color)||!Array.isArray(w.fixedPitches)||w.fixedPitches.length>24||w.fixedPitches.some(x=>!Number.isFinite(x)||x<0||x>127)||typeof w.tags!=='string'||w.tags.length>200)throw Error('私人色票格式不正確');return w;
}
