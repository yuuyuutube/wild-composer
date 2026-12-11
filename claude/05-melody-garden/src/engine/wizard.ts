/**
 * The Wizard journey (§12) as plain state, separate from UI and audio so a future
 * story mode can drive the same flow. The Wizard works on the SAME garden as Studio
 * and Laboratory: every decision is a revision / world / journey id in that garden.
 *
 * Going back never silently recomputes what a later step already adopted: changing an
 * earlier decision while later ones exist is reported (`downstream`) and the UI offers
 * to keep the later work as it is (a new branch starts from the new choice).
 */
import { NO_LOCKS, type WizardPath, type WizardState, type WizardStep } from './types';

export const STEP_TEXT: Record<WizardStep, { n: string; title: string; hint: string }> = {
  seed: { n: '1', title: '選一顆想多聽幾次的種子', hint: '少量候選，可以看更多；也可以從空白畫出幾個音。' },
  world: { n: '2', title: '讓它在一個世界裡生長', hint: '選一段伴奏、一個環境，或不要伴奏。先聽，不用設定調性。' },
  evolve: { n: '3', title: '看看它還可以變成什麼', hint: '幾個差異清楚的子代。可以收藏好幾顆，親代會留著。' },
  keep: { n: '4', title: '你想保留什麼？', hint: '節奏、音高、留白，或最喜歡的一小段。可以跳過。' },
  touch: { n: '5', title: '親手改一點點', hint: '選一個音，讓它更高、更低、更長或更安靜。前後都能聽。' },
  next: { n: '6', title: '接下來想怎麼說？', hint: '先安靜想一下、自己畫下一句，或聽幾種接法。原句不會動。' },
  journey: { n: '7', title: '把它長成一段旋律', hint: '把句子排成 4／8／16 小節，安排重複、回歸和結尾。可以提早完成。' },
  home: { n: '8', title: '想讓它在哪裡繼續生活？', hint: '收進標本館、存成私人印章、帶去 01 畫布或 04 作品，或回 02 試和聲。' },
};

export const PATHS: Array<{ id: WizardPath; mood: string; route: string; steps: WizardStep[] }> = [
  { id: 'blank', mood: '我不知道要畫什麼', route: '精選種子 → 伴奏試聽 → 育種 → 小小的手工修改 → 生長', steps: ['seed', 'world', 'evolve', 'keep', 'touch', 'next', 'journey', 'home'] },
  { id: 'melody', mood: '我有一句旋律，但不知道怎麼繼續', route: '匯入／選種 → 保留原句 → 下一句工坊 → 回歸／結尾', steps: ['seed', 'world', 'keep', 'touch', 'next', 'journey', 'home'] },
  { id: 'backing', mood: '我想替自己的伴奏寫旋律', route: '匯入伴奏（可加節奏）→ 種子或手畫 → 在原背景比較 → 帶回去', steps: ['world', 'seed', 'evolve', 'touch', 'next', 'journey', 'home'] },
  { id: 'habit', mood: '我老是想到熟悉的歌', route: '三個音／禁止下一個音／半成品 → 親手創造 → 培育成果', steps: ['seed', 'touch', 'world', 'evolve', 'next', 'journey', 'home'] },
];

export const pathOf = (p: WizardPath) => PATHS.find((x) => x.id === p)!;
export const stepsOf = (s: WizardState) => pathOf(s.path).steps;
export const indexOf = (s: WizardState) => stepsOf(s).indexOf(s.step);

export function startWizard(path: WizardPath, o: { game?: WizardState['game'] } = {}): WizardState {
  return { path, step: pathOf(path).steps[0], seedId: null, envId: null, keptIds: [], locks: { ...NO_LOCKS }, touchedId: null, nextId: null, journeyId: null, game: o.game, skipped: [], compareEnvIds: [], startedAt: Date.now() };
}

/** Steps that may be skipped (the seed — or the world on the backing path — is what the journey is about). */
export function canSkip(s: WizardState, step: WizardStep = s.step): boolean {
  if (step === 'seed') return false;
  if (step === 'world') return s.path !== 'backing';
  return true;
}

/** Whether the current step has what it needs to move on (anything else is optional). */
export function ready(s: WizardState, step: WizardStep = s.step): { ok: boolean; why?: string } {
  switch (step) {
    case 'seed': return s.seedId ? { ok: true } : { ok: false, why: '先選一顆種子，或畫幾個音' };
    case 'world': return s.path === 'backing' && !s.envId ? { ok: false, why: '先帶進你的伴奏（或選一個世界）' } : { ok: true };
    case 'evolve': return s.keptIds.length ? { ok: true } : { ok: true, why: '沒有收藏子代也可以：會繼續用原本的種子' };
    default: return { ok: true };
  }
}

export function goNext(s: WizardState): WizardState {
  const st = stepsOf(s);
  const i = st.indexOf(s.step);
  return i < st.length - 1 ? { ...s, step: st[i + 1] } : s;
}

export function goBack(s: WizardState): WizardState {
  const st = stepsOf(s);
  const i = st.indexOf(s.step);
  return i > 0 ? { ...s, step: st[i - 1] } : s;
}

export function skip(s: WizardState): WizardState {
  if (!canSkip(s)) return s;
  return goNext({ ...s, skipped: [...new Set([...s.skipped, s.step])] });
}

export function goTo(s: WizardState, step: WizardStep): WizardState {
  return stepsOf(s).includes(step) ? { ...s, step } : s;
}

/** Decisions made AFTER `step` in this path (what a change at `step` would leave behind). */
export function downstream(s: WizardState, step: WizardStep): WizardStep[] {
  const st = stepsOf(s);
  const i = st.indexOf(step);
  const has: Record<WizardStep, boolean> = {
    seed: !!s.seedId, world: !!s.envId, evolve: s.keptIds.length > 0, keep: s.locks.pitch !== 'free' || s.locks.rhythm !== 'free' || s.locks.duration !== 'free' || s.locks.protectIds.length > 0 || s.locks.protect.length > 0,
    touch: !!s.touchedId, next: !!s.nextId, journey: !!s.journeyId, home: false,
  };
  return st.slice(i + 1).filter((x) => has[x]);
}

/**
 * The revision the current step works from: the newest adopted thing before it
 * (next ▸ touched ▸ last kept child ▸ seed).
 */
export function workingId(s: WizardState): string | null {
  const st = stepsOf(s);
  const i = st.indexOf(s.step);
  const done = new Set(st.slice(0, i));
  if (done.has('next') && s.nextId) return s.nextId;
  if (done.has('touch') && s.touchedId) return s.touchedId;
  if (done.has('evolve') && s.keptIds.length) return s.keptIds[s.keptIds.length - 1];
  return s.seedId;
}

/** Record a decision. Changing an earlier one clears the later ones in the FLOW only (the garden keeps every revision). */
export function decide(s: WizardState, patch: Partial<Pick<WizardState, 'seedId' | 'envId' | 'keptIds' | 'locks' | 'touchedId' | 'nextId' | 'journeyId' | 'compareEnvIds'>>, clearLater = false): WizardState {
  let n: WizardState = { ...s, ...patch };
  if (clearLater) {
    for (const st of downstream(s, s.step)) {
      if (st === 'evolve') n = { ...n, keptIds: [] };
      if (st === 'keep') n = { ...n, locks: { ...NO_LOCKS } };
      if (st === 'touch') n = { ...n, touchedId: null };
      if (st === 'next') n = { ...n, nextId: null };
      if (st === 'journey') n = { ...n, journeyId: null };
      if (st === 'world' && s.path !== 'backing') n = { ...n, envId: s.envId };
      if (st === 'seed') n = { ...n, seedId: s.seedId };
    }
  }
  return n;
}

export const progress = (s: WizardState) => ({ at: indexOf(s) + 1, of: stepsOf(s).length });
