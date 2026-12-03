/** A thin bar shown in 01 / 02 while the open work came from 04 MUSIC COLLAGE. */
import { returnInfoOf } from '../storage/collageReturn';
import type { Project } from '../domain/types';
import { Icon } from './icons';

export function ReturnTo04Bar({ project, onSend, what }: { project: Project; onSend: () => void; what: string }) {
  const r = returnInfoOf(project);
  if (!r) return null;
  return (
    <div class="rt04-bar" role="region" aria-label="來自 04 音樂拼貼">
      <span class="rt04-from">來自 04「{r.songTitle}」・{r.sectionTitle}</span>
      <button type="button" class="btn rt04-send" onClick={onSend} data-return04><Icon name="reply" size={18} /><span>{what}</span></button>
    </div>
  );
}
