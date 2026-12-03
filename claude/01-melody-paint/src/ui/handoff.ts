/**
 * 01 side of the one-click hand-over to / from 02 (see storage/handoff.ts).
 * Sending saves the work first and never changes it; receiving always opens a
 * NEW work (the earlier one stays in 作品), so nothing finished is overwritten.
 */
import { clearHandoffHash, handoffFromHash, putHandoff, siblingUrl, takeHandoff } from '../storage/handoff';
import { harmonyOf } from '../harmony/model';
import { suggestRoles } from '../harmony/importBacking';
import { download, type Studio } from './studio';
import { beginFrom02 } from './wizard';
import { openIn04, returnInfoOf } from '../storage/collageReturn';
import { isLockedTrack } from '../harmony/backings';

const DEV = (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ?? false;

/** 「帶去 02 配和聲」: the whole work (melody + any backing) opens in 02 as a new work. */
export async function sendTo02(s: Studio) {
  await s.saveNow();
  const f = s.exportWildFile('all');
  const url = DEV ? null : siblingUrl('02');
  if (url) {
    try {
      const h = putHandoff({ from: '01', title: s.project.title, wmf: await f.blob.text(), intent: 'free' });
      location.assign(`${url}#handoff=${h.id}`);
      return;
    } catch { /* storage full or blocked: fall back to the file */ }
  }
  download(f.name, f.blob);
  s.say('已存成 .wild.json：在 02 按「匯入」打開它', 'info', 6000);
}

/** Called once after start-up: opens what 02 handed over, if this page was opened for it. */
export async function receiveHandoff(s: Studio): Promise<boolean> {
  const want = handoffFromHash();
  if (!want) return false;
  clearHandoffHash();
  const h = takeHandoff(want.id);
  if (!h) { s.say('沒有收到作品（可能已經打開過了）。也可以用檔案匯入。', 'warn', 6000); return true; }
  if (want.intent === 'guide') { await beginFrom02(s, h.wmf); return true; }
  const r = s.readImport(h.wmf);
  if (!r.ok || !r.project) { s.say(`不能開啟：${r.errors.slice(0, 2).join('；')}`, 'error', 6000); return true; }
  const p = r.project;
  if (h.from === '04') {
    // everything 04 sent is the backing to draw over; the drawn melody is what goes back
    await s.importBacking(p, { backing: p.tracks.map((t) => t.id), melody: [] }, 'new');
    // a voice to draw on (everything that came is locked)
    if (s.project.tracks.every((t) => isLockedTrack(s.project, t.id))) { s.addVoice('amber'); await s.saveNow(); }
    s.say(returnInfoOf(p) ? '從 04 帶來了：伴奏鎖住了。畫好旋律後按上方「帶回 04」' : '從 04 帶來了：伴奏鎖住了，直接在上面畫旋律', 'info', 7000);
    return true;
  }
  if (harmonyOf(p)) await s.importBacking(p, suggestRoles(p), 'new');
  else await s.loadAsNew(p);
  s.say(harmonyOf(p) ? '從 02 帶來了：和聲鎖成伴奏，直接在上面畫旋律' : `已開啟「${p.title}」`, 'info', 6000);
  return true;
}

/** 「帶回 04」: the whole work goes back; 04 takes only the voices drawn here (not the backing it sent). */
export async function sendBackTo04(s: Studio) {
  await s.saveNow();
  const f = s.exportWildFile('all');
  if (openIn04('01', s.project.title, await f.blob.text(), DEV)) return;
  download(f.name, f.blob);
  s.say('已存成 .wild.json：在 04 按「匯入」打開它，會問你要放回哪裡', 'info', 7000);
}
