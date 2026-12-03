const DB='wild-composer-codex-rhythm-v1';
export function openStore(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('本機儲存不可用，請下載完整備份'));return;}const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{req.result.createObjectStore('projects',{keyPath:'id'});req.result.createObjectStore('settings');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export function run(db,store,mode,fn){return new Promise((resolve,reject)=>{if(!db){reject(Error('本機儲存不可用'));return;}const tx=db.transaction(store,mode);let result;try{const r=fn(tx.objectStore(store));r.onsuccess=()=>result=r.result;}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('未能完成儲存'));});}
export async function save(db,p){const copy=structuredClone(p);await run(db,'projects','readwrite',s=>s.put(copy));await run(db,'settings','readwrite',s=>s.put(p.id,'last'));}
export const list=db=>run(db,'projects','readonly',s=>s.getAll());
export async function last(db){const id=await run(db,'settings','readonly',s=>s.get('last'));return id?run(db,'projects','readonly',s=>s.get(id)):null;}
