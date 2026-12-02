export const PREF_KEY='wild-composer-codex-library-preferences-v1';
export const marks=['最愛','喜歡','有意思','暫不確定','不喜歡'];
export const emptyPreferences=()=>({format:'codex-library-preferences',version:1,items:{}});
export function validatePreferences(p){if(!p||p.format!=='codex-library-preferences'||p.version!==1||!p.items||Array.isArray(p.items)||typeof p.items!=='object'||Object.keys(p.items).length>10000||new TextEncoder().encode(JSON.stringify(p)).length>2*1024*1024)throw Error('不是有效的私人策展備份');for(const [id,v]of Object.entries(p.items)){if(!id.includes('/')||id.length>220||!v||typeof v!=='object'||(v.mark!==undefined&&!marks.includes(v.mark))||(v.hidden!==undefined&&typeof v.hidden!=='boolean')||!Array.isArray(v.tags)||v.tags.length>24||v.tags.some(s=>typeof s!=='string'||!s.trim()||s.length>40))throw Error('偏好標記或私人分類格式錯誤');}return p;}
export function setPreference(p,key,update){const out=structuredClone(p);out.items[key]={tags:[],...out.items[key],...update};validatePreferences(out);return out;}
export function mergePreferences(current,incoming){validatePreferences(incoming);validatePreferences(current);return {...structuredClone(current),items:{...structuredClone(incoming.items),...structuredClone(current.items)}};}
export function readPreferences(storage){try{const raw=storage.getItem(PREF_KEY);return raw?validatePreferences(JSON.parse(raw)):emptyPreferences();}catch(e){return {error:e.message,value:emptyPreferences()};}}
export function writePreferences(storage,p){validatePreferences(p);storage.setItem(PREF_KEY,JSON.stringify(p));}
