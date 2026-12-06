/**
 * The Wizard (P0, a real way to make a rhythm): seven steps over the SAME work the studio edits.
 * This file is the logic only — what each step says and which options it offers (each option is a
 * whole pattern, auditioned as a candidate before anything changes). The UI is ui/Wizard.tsx.
 *
 *   1 聽     what to start from: your music, its own drums, a library groove, or nothing
 *   2 聲音   a kit, and the few sounds you want in front
 *   3 骨架   the heartbeat: kick + snare/clap (stamps, or play it yourself)
 *   4 層次   small sounds on top: hats, shaker, hands, answers
 *   5 比較   the same rhythm tidied, swung, thinner, fuller — pick by ear
 *   6 家族   quiet / peak / fill / ending versions for the song's sections
 *   7 帶回家  files, or back to 01 / 02 / 04
 */
import { GROOVES, grooveById } from '@core/domain/grooves';
import { kitVoices } from '../model/kits';
import { grooveToPattern } from '../model/library';
import { stampById, stampInto, type Stamp, type StampMode } from '../model/stamps';
import { applySwing, quantize, thicken, thin } from '../model/sculpt';
import type { WrfRole } from '../contracts/wrf';
import type { PadVoice, Pattern, WizardStep, Work } from '../model/types';

export interface WizOption { id: string; label: string; hint: string; pattern: Pattern; voices?: PadVoice[] }

export const WIZ_TEXT: Record<WizardStep, { title: string; say: string }> = {
  listen: { title: '先聽', say: '先決定從哪裡開始：跟著你的音樂、從一個鼓點改起，或從安靜開始。' },
  sounds: { title: '挑聲音', say: '選一組鼓，按按看每個鍵。之後隨時可以換。' },
  skeleton: { title: '心跳', say: '先放大鼓和小鼓：這是節奏的骨架。可以蓋印章，也可以自己敲。' },
  layers: { title: '加層次', say: '在骨架上加一點小聲音：鈸、沙鈴、拍手或回應。' },
  compare: { title: '比比看', say: '同一段節奏的幾種說法。聽聽看，挑你喜歡的那個。' },
  family: { title: '長出家族', say: '一首歌需要不同段落的鼓：安靜版、高潮版、過門和結尾。' },
  home: { title: '帶回家', say: '存檔、匯出，或帶回 01／02／04 完成你的歌。' },
};

/** Repeat a stamp over the whole pattern (every stamp length). */
export function fillWithStamp(p: Pattern, voices: PadVoice[], s: Stamp, mode: StampMode, onlyRoles?: WrfRole[]): Pattern {
  let out = p;
  for (let at = 0; at < p.lengthTicks; at += s.lengthTicks) out = stampInto(out, voices, s, at, mode, onlyRoles).p;
  return out;
}

/** Library grooves that suit a tempo (closest suggested tempo first), a few of each feel. */
export function grooveSuggestions(bpm: number | null, n = 4): string[] {
  const list = [...GROOVES].filter((g) => g.bars <= 2);
  if (bpm) list.sort((a, b) => Math.abs(a.suggestedBpm - bpm) - Math.abs(b.suggestedBpm - bpm));
  return list.slice(0, n).map((g) => g.id);
}

/** Step 1: where to start (each is the first pattern of the work). */
export function startOptions(w: Work): WizOption[] {
  const out: WizOption[] = [];
  const p0 = w.patterns[0];
  const empty = { ...p0, hits: [], takes: [] };
  if (w.accompaniment) {
    out.push({ id: 'music', label: '只有我的音樂', hint: '鼓從零開始，跟著音樂敲', pattern: { ...empty, source: { kind: 'wizard', title: '跟著音樂' } } });
    if (w.accompaniment.groove) {
      const g = w.accompaniment.groove;
      if (g.rhythm) {
        out.push({ id: 'orig', label: '從原本的鼓改起', hint: g.rhythm.title, pattern: p0 });
      } else {
        const preset = grooveById(g.preset);
        if (preset) {
          const r = grooveToPattern(preset, g.variant, w.voices, true, { swing: g.swing, density: g.density, dynamics: g.dynamics });
          out.push({ id: 'orig', label: '從原本的鼓改起', hint: preset.name, pattern: { ...r.pattern, id: p0.id, name: '原版', lengthTicks: r.pattern.lengthTicks }, voices: r.voices });
        }
      }
    }
  }
  for (const id of grooveSuggestions(w.accompaniment ? w.tempoBpm : null, w.accompaniment ? 3 : 4)) {
    const g = grooveById(id)!;
    const r = grooveToPattern(g, 0, kitVoices(w.kitId).map((v) => w.voices.find((x) => x.id === v.id) ?? v), true);
    out.push({ id: `g:${id}`, label: g.name, hint: g.feel, pattern: { ...r.pattern, id: p0.id, name: '原版' }, voices: r.voices });
  }
  if (!w.accompaniment) out.push({ id: 'blank', label: '從安靜開始', hint: '兩小節空白，自己敲', pattern: { ...empty, source: { kind: 'wizard', title: '空白' } } });
  return out;
}

const SKELETONS = ['heart-four', 'heart-one-three', 'heart-lubdub', 'step-walk', 'step-push', 'step-lazy'];
const LAYERS = ['tiny-eights', 'tiny-sixteen', 'tiny-shaker', 'tiny-ghost', 'hand-answer', 'sync-rim', 'talk-woods'];

/** Step 3: skeletons (kick + snare/clap), each filling the whole pattern. */
export function skeletonOptions(w: Work, p: Pattern): WizOption[] {
  return SKELETONS.map((id) => stampById(id)).filter((s): s is Stamp => !!s).map((s) => ({
    id: s.id, label: s.name, hint: s.hint,
    pattern: fillWithStamp(p, w.voices, s, 'replace', ['kick', 'snare', 'clap', 'rim'].filter((r) => s.roles.includes(r as WrfRole)) as WrfRole[]),
  }));
}

/** Step 4: small sounds on top (overlay, nothing of the skeleton is removed). */
export function layerOptions(w: Work, p: Pattern): WizOption[] {
  return LAYERS.map((id) => stampById(id)).filter((s): s is Stamp => !!s).map((s) => ({ id: s.id, label: s.name, hint: s.hint, pattern: fillWithStamp(p, w.voices, s, 'overlay') }));
}

/** Step 5: the same rhythm said differently. */
export function compareOptions(w: Work, p: Pattern): WizOption[] {
  const out: WizOption[] = [{ id: 'mine', label: '我原本的', hint: '一點都不改', pattern: p }];
  if (p.hits.length) {
    out.push({ id: 'tidy', label: '輕微整理', hint: '時間往格子靠一點，還留著手感', pattern: quantize(p, 240, 0.4).p });
    out.push({ id: 'swing', label: '搖擺一點', hint: '八分音符長短交替', pattern: applySwing(p, 480, 0.62) });
    out.push({ id: 'thin', label: '疏一點', hint: '留下骨架，拿掉一些小聲音', pattern: thin(p, w.voices, 0.35).p });
    out.push({ id: 'thick', label: '密一點', hint: '加上有作用的小聲音', pattern: thicken(p, w.voices, 0.45).p });
  }
  return out;
}
