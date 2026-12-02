const DB='wild-composer-codex-collage-v1';
export function openStore(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('本機儲存不可用，請下載完整備份'));return;}const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{req.result.createObjectStore('projects',{keyPath:'id'});req.result.createObjectStore('settings');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export function run(db,store,mode,fn){return new Promise((resolve,reject)=>{if(!db){reject(Error('本機儲存不可用'));return;}const tx=db.transaction(store,mode);let result;try{const r=fn(tx.objectStore(store));r.onsuccess=()=>result=r.result;}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('未能完成儲存'));});}
export async function save(db,p){const copy=structuredClone(p);await run(db,'projects','readwrite',s=>s.put(copy));await run(db,'settings','readwrite',s=>s.put(p.id,'last'));}
export const list=db=>run(db,'projects','readonly',s=>s.getAll());
export async function last(db){const id=await run(db,'settings','readonly',s=>s.get('last'));return id?run(db,'projects','readonly',s=>s.get(id)):null;}
// Explicit user-invoked, read-only adapter. Never upgrades or writes 01/02 stores.
export async function localSources(){
 const names=globalThis.indexedDB?.databases?await indexedDB.databases():[];const results=[];
 for(const name of ['wild-composer-codex-v1','wild-composer-codex-harmony-v1']){
  if(!names.some(n=>n.name===name))continue;
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onupgradeneeded=()=>{r.transaction.abort();reject(Error('來源資料庫尚未建立'));};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  try{if(!db.objectStoreNames.contains('projects'))continue;const rows=await run(db,'projects','readonly',s=>s.getAll());for(const row of rows){const a=row.asset;if(row.key==='_blueprint-library'&&a?.format==='codex-blueprint-library'){for(const item of a.items??[])if(item.snapshot?.format==='codex-harmony-project')results.push({name:item.name,tool:'02 私人配方',project:item.snapshot});continue;}if(row.key?.startsWith('_')&&row.key!=='_session')continue;if(a?.format==='wild-music')results.push({name:a.title,tool:'01',snapshot:a});else if(a?.format==='codex-harmony-project')results.push({name:a.title,tool:'02',project:a});}}finally{db.close();}
 }return results;
}
