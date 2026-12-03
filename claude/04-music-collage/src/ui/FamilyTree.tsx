/**
 * 家族樹 (P1): every revision of one family, as a tree of who came from whom. Each one can be
 * heard, placed as a new section, or — when the selected clip belongs to this family — put back
 * into that clip (回溯). Nothing here deletes or changes a revision.
 *
 * Relations are only the recorded ones (parentIds). The "same source" list below is a plain fact
 * (same work / file), never a similarity guess.
 */
import { Dialog } from '@core/ui/controls';
import { collage, useCollage } from '../app/store';
import { blockOf } from '../model/song';
import type { Block } from '../model/types';
import { IBtn, Icon } from './icons';
import { barsText, blockColor, BlockThumb } from './util';

export function FamilyTreeDialog() {
  const s = useCollage();
  const b = s.treeFor;
  if (!b) return null;
  const members = collage.familyOf(b);
  const ids = new Set(members.map((m) => m.id));
  const byId = new Map<string, Block>();
  for (const x of [...s.library, ...s.song.blocks]) byId.set(x.id, x);
  const kids = new Map<string, Block[]>();
  const roots: Block[] = [];
  for (const m of members) {
    const p = m.parentIds.find((id) => ids.has(id));
    if (p) kids.set(p, [...(kids.get(p) ?? []), m]);
    else roots.push(m);
  }
  const c = s.selClips[0];
  const cur = c ? blockOf(s.song, c.blockId) : null;
  const canSwap = (m: Block) => !!c && !!cur && cur.familyId === m.familyId && cur.id !== m.id && m.parts.some((p) => p.id === c.partId);
  const inSong = new Set(s.song.clips.map((x) => x.blockId));
  const same = collage.sameSource(b);
  const node = (m: Block, depth: number) => {
    const others = m.parentIds.filter((id) => !ids.has(id) || id !== m.parentIds.find((x) => ids.has(x))).map((id) => byId.get(id)?.name ?? null).filter(Boolean);
    const playing = s.playing && s.auditioning === m.id;
    return (
      <li class="ft-item" data-tree-node={m.id}>
        <div class={`ft-node${cur?.id === m.id ? ' is-current' : ''}`} style={{ '--c': blockColor(m) }}>
          <button type="button" class="bcard-play" aria-label={playing ? '停止' : `試聽「${m.name}」`} onClick={() => void collage.auditionBlock(m)}>
            <Icon name={playing ? 'stop' : 'play'} size={18} />
          </button>
          <div class="ft-main">
            <span class="ft-name">{m.name}</span>
            <span class="ft-meta">
              {depth === 0 ? '最早的一代' : `第 ${depth + 1} 代`}・{m.transform?.label ?? (m.source.tool === '04' ? '在 04 做的' : '原本的素材')}・{barsText(m.lengthTicks)}
              {others.length > 0 && `・也來自「${others.join('」「')}」`}
            </span>
            <BlockThumb b={m} w={180} h={20} />
            <span class="ft-tags">
              {cur?.id === m.id && <span class="ft-tag is-ink">選中的片段用這一版</span>}
              {cur?.id !== m.id && inSong.has(m.id) && <span class="ft-tag">在作品裡</span>}
            </span>
          </div>
          <div class="ft-acts">
            {canSwap(m) && <button type="button" class="btn btn-sm" onClick={() => collage.useRevision(m)} data-act="use-revision"><Icon name="undo" size={16} /><span>換成這一版</span></button>}
            <IBtn icon="plus" label={`把「${m.name}」放成新段落`} size="sm" onClick={() => { void collage.useBlock(m, 'section'); collage.closeTree(); }} />
          </div>
        </div>
        {(kids.get(m.id) ?? []).length > 0 && <ul class="ft-kids">{kids.get(m.id)!.map((k) => node(k, depth + 1))}</ul>}
      </li>
    );
  };
  return (
    <Dialog open title={`「${(roots[0] ?? b).name}」的家族`} wide onClose={() => collage.closeTree()} actions={<button type="button" class="btn" onClick={() => collage.closeTree()} data-autofocus="">關閉</button>}>
      <p class="dlg-text">誰從誰變出來的。每一版都還在：可以先聽，再決定要不要換回去。換版本只改選中的那一個片段，可以復原。</p>
      {!c && <p class="tool-note">想換版本：先在時間軸上點一個這個家族的片段。</p>}
      <ul class="ft" aria-label="家族樹">{roots.map((r) => node(r, 0))}</ul>
      {same.length > 0 && (
        <>
          <h3 class="tool-h">同一個來源的其他素材</h3>
          <p class="tool-note">來自同一個作品或檔案（不是猜它們像不像）。</p>
          <ul class="works">
            {same.map((x) => (
              <li class="work">
                <button type="button" class="bcard-play" aria-label={`試聽「${x.name}」`} onClick={() => void collage.auditionBlock(x)}><Icon name={s.playing && s.auditioning === x.id ? 'stop' : 'play'} size={18} /></button>
                <span class="work-title">{x.name}</span>
                <IBtn icon="plus" label={`把「${x.name}」放成新段落`} size="sm" onClick={() => { void collage.useBlock(x, 'section'); collage.closeTree(); }} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
