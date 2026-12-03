const DB='wild-composer-codex-v1';
export async function openStore(){
 if(!globalThis.indexedDB)throw Error('瀏覽器無法使用本機儲存，請下載 WMF 備份');
 return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'key'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
export async function transact(db,mode,run){return new Promise((resolve,reject)=>{const tx=db.transaction('projects',mode),s=tx.objectStore('projects');let result;try{const r=run(s);if(r)r.onsuccess=()=>result=r.result;}catch(e){reject(e);return;}tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('儲存已中止'));});}
export const saveProject=(db,key,asset)=>transact(db,'readwrite',s=>s.put({key,updated:Date.now(),asset}));
export const listProjects=db=>transact(db,'readonly',s=>s.getAll());
export const deleteProject=(db,key)=>transact(db,'readwrite',s=>s.delete(key));
