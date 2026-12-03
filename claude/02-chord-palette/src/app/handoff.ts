/**
 * 02 side of the one-click hand-over (shared logic in @core/storage/handoff).
 * Sending saves first and never changes this work; receiving always opens a
 * NEW work, so the one you came from stays exactly as it was.
 */
import { clearHandoffHash, handoffFromHash, putHandoff, siblingUrl, takeHandoff, type HandoffIntent } from '@core/storage/handoff';
import { harmonyOf } from '@core/harmony/model';
import { download, type Palette } from './palette';
import { melodyNotes } from './ops';
import { openIn04, returnInfoOf } from '@core/storage/collageReturn';

const DEV = import.meta.env.DEV;

/** 「帶去 01 畫旋律」 (free canvas over the backing) or 「…一步步寫旋律」 (01's guided route). */
export async function sendTo01(pal: Palette, intent: HandoffIntent = 'free') {
  pal.stop();
  await pal.saveNow();
  const f = pal.exportMerged();
  const url = DEV ? null : siblingUrl('01');
  if (url) {
    try {
      const h = putHandoff({ from: '02', title: pal.project.title, wmf: await f.blob.text(), intent });
      location.assign(`${url}#handoff=${h.id}${intent === 'guide' ? '&guide' : ''}`);
      return;
    } catch { /* storage full or blocked: fall back to the file */ }
  }
  download(f.name, f.blob);
  pal.say('已存成 .wild.json：在 01 的「和聲底色 → 從 02 帶進來」打開它', 'info');
}

/** Called once after start-up: opens what 01 handed over, if this page was opened for it. */
export async function receiveHandoff(pal: Palette): Promise<boolean> {
  const want = handoffFromHash();
  if (!want) return false;
  clearHandoffHash();
  const h = takeHandoff(want.id);
  if (!h) { pal.say('沒有收到作品（可能已經打開過了）。也可以用「匯入」。', 'warn'); return true; }
  const r = pal.inspectImport(h.wmf);
  if (!r.ok || !r.project) { pal.say(`不能開啟：${r.errors.slice(0, 2).join('；')}`, 'error'); return true; }
  await pal.openImported(r.project);
  const hasMel = melodyNotes(pal.project).length > 0;
  if (want.intent === 'guide' && hasMel) { await pal.startWizard('mymelody'); return true; }
  if (hasMel) {
    // the first thing she wants here: other harmonies under this melody
    pal.bp.setLibTab('recipes');
    await pal.bp.drawCards('melody');
  }
  if (h.from === '04' && returnInfoOf(r.project)) { pal.say('從 04 帶來了：挑好和聲後按上方「帶回 04」，只會換掉那一段的和聲', 'info'); return true; }
  pal.say(harmonyOf(r.project) ? '從 01 帶回來了：旋律不會被改。左邊有三組別的和聲可以試，原本的和聲還在' : '從 01 帶來了：左邊是替這段旋律找的三組和聲', 'info');
  return true;
}

/** 「帶回 04」: the work goes back; 04 takes only the harmony and bass voices from it. */
export async function sendBackTo04(pal: Palette) {
  pal.stop();
  await pal.saveNow();
  if (!harmonyOf(pal.project)) { pal.say('還沒有和聲：先點一格配上和聲再帶回去', 'warn'); return; }
  const f = pal.exportMerged();
  if (openIn04('02', pal.project.title, await f.blob.text(), DEV)) return;
  download(f.name, f.blob);
  pal.say('已存成 .wild.json：在 04 按「匯入」打開它，會問你要放回哪裡', 'info');
}
