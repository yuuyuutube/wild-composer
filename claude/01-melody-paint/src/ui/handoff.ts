/**
 * 01 side of the one-click hand-over to / from 02 (see storage/handoff.ts).
 * Sending saves the work first and never changes it; receiving always opens a
 * NEW work (the earlier one stays in 作品), so nothing finished is overwritten.
 */
import { clearHandoffHash, handoffFromHash, putHandoff, siblingUrl, takeHandoff, toolUrl } from '../storage/handoff';
import { harmonyOf } from '../harmony/model';
import { suggestRoles } from '../harmony/importBacking';
import { download, type Studio } from './studio';
import { beginFrom02 } from './wizard';
import { openIn04, returnInfoOf } from '../storage/collageReturn';
import { isLockedTrack } from '../harmony/backings';
import { grooveWrfText, openIn03, rhythmFromHandoff } from '../storage/rhythmLink';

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

/** 「帶去 05 育種旋律」: the work opens in 05 MELODY GARDEN (melody → a seed, the rest → its world). */
export async function sendTo05(s: Studio) {
  await s.saveNow();
  const f = s.exportWildFile('all');
  const url = DEV ? null : toolUrl('05');
  if (url) {
    try {
      const h = putHandoff({ from: '01', title: s.project.title, wmf: await f.blob.text(), intent: 'free', back: { tool: '01', key: s.settings.lastProjectKey, workId: s.project.id, title: s.project.title } });
      location.assign(`${url}#handoff=${h.id}`);
      return;
    } catch { /* storage full or blocked: fall back to the file */ }
  }
  download(f.name, f.blob);
  s.say('已存成 .wild.json：在 05 旋律花園按「匯入」打開它', 'info', 6000);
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
  if (h.from === '03' && !h.wrf) { await receiveMelodyFrom03(s, p); return true; }
  if (h.from === '03') { await receiveRhythm(s, h, p); return true; }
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

/** 「在 03 編輯」: the work (unchanged) and what its groove plays now open in 03 RHYTHM STAMP. */
export async function editRhythmIn03(s: Studio) {
  await s.saveNow();
  const f = s.exportWildFile('all');
  const g = grooveWrfText(s.grooveCfg, s.project.tempoBpm, s.project.title);
  const wmf = await f.blob.text();
  if (openIn03({ from: '01', title: s.project.title, wmf, wrf: g?.text, intent: 'free', back: { tool: '01', key: s.settings.lastProjectKey, workId: s.project.id, title: s.project.title } }, DEV)) return;
  download(f.name, f.blob);
  if (g) download(g.name, new Blob([g.text], { type: 'application/json' }));
  s.say('已存成檔案：在 03 按「匯入」打開 .wild.json（伴奏）和 .wild-rhythm.json（節奏）', 'info', 7000);
}

/**
 * A rhythm made in 03 comes back. If the same work is still open here it only replaces the groove
 * (one Undo step); otherwise the work opens as a NEW work with that rhythm (nothing is overwritten).
 */
async function receiveRhythm(s: Studio, h: import('../storage/handoff').Handoff, p: import('../domain/types').Project) {
  const rr = rhythmFromHandoff(h, s.project.tempoBpm);
  if (!rr || !rr.ok) { s.say(`節奏沒有帶回來：${rr && !rr.ok ? rr.errors[0] : '沒有節奏資料'}`, 'error', 6000); return; }
  const same = h.back?.workId === s.project.id && (!h.back?.key || h.back.key === s.settings.lastProjectKey);
  if (!same) await s.loadAsNew(p);
  s.setRhythm(rr.rhythm, '換上 03 的節奏');
  s.say(same ? `已換上 03 的「${rr.rhythm.title}」：旋律沒有改變，按復原可回到原本的鼓點` : `已用 03 的「${rr.rhythm.title}」開成一首新作品，原本那首還在`, 'info', 7000);
}

/**
 * RHYTHM FIRST: 03 grew a melody from a rhythm. It opens as a NEW work: the music it came with
 * (if any) is locked as the backing, the grown melody is the voice you keep drawing on, and the
 * rhythm stays as the groove. Nothing already here changes.
 */
async function receiveMelodyFrom03(s: Studio, p: import('../domain/types').Project) {
  const ext = p.extensions?.['claude.wild-composer.rhythm-first'] as { trackId?: string } | undefined;
  const rfId = ext?.trackId && p.tracks.some((t) => t.id === ext.trackId) ? ext.trackId : p.tracks[p.tracks.length - 1]?.id;
  const others = p.tracks.filter((t) => t.id !== rfId).map((t) => t.id);
  if (rfId && others.length) await s.importBacking(p, { backing: others, melody: [rfId] }, 'new');
  else await s.loadAsNew(p);
  const t = s.project.tracks.find((x) => x.id === rfId) ?? s.project.tracks.find((x) => !isLockedTrack(s.project, x.id));
  if (t) s.setActiveTrack(t.id);
  s.say(others.length ? '從 03 帶來了：節奏長出的旋律可以繼續畫，音樂鎖成伴奏，鼓點也在' : '從 03 帶來了：節奏長出的旋律，接著畫下去', 'info', 7000);
}
