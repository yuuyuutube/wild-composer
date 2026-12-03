/** STORYBOARD: big section cards first (not a dense DAW). Drag to reorder, or use the arrow buttons. */
import { useRef, useState } from 'preact/hooks';
import { collage, useCollage } from '../app/store';
import { coverage, layout, transitionAfter } from '../model/song';
import { SECTION_COLORS, type Transition, type TransitionKind } from '../model/types';
import { IBtn, Icon } from './icons';
import { barsText, ROLE_COLOR, secText } from './util';

/** A seam's name as shown (a bridge says its chord). */
export const seamName = (t: Transition | null) => (t ? `${TRANSITION_NAMES[t.kind]}${t.kind === 'bridge' && t.chord ? ` ${t.chord}` : ''}` : '直接');

export const TRANSITION_NAMES: Record<TransitionKind, string> = {
  direct: '直接', breath: '留一口氣', fadein: '漸漸浮現', fadeout: '回聲退場', hush: '突然安靜', fill: '鼓手過門', preview: '下一幕預告', falseend: '假結局', reunion: '重逢', bridge: '和聲橋梁',
};

export function Storyboard() {
  const s = useCollage();
  const song = s.song;
  const lay = layout(song);
  const [drag, setDrag] = useState<{ id: string; x: number; to: number } | null>(null);
  const row = useRef<HTMLDivElement>(null);

  const dropIndex = (clientX: number) => {
    const cards = Array.from(row.current?.querySelectorAll<HTMLElement>('.scard') ?? []);
    let to = cards.length - 1;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i].getBoundingClientRect();
      if (clientX < r.left + r.width / 2) { to = i; break; }
    }
    return to;
  };

  return (
    <div class="story" aria-label="段落分鏡">
      <div class="story-row" ref={row}>
        {song.sections.map((sec, i) => {
          const sp = lay[i];
          const sel = s.sel.sectionId === sec.id;
          const t = transitionAfter(song, sec.id);
          const lanes = song.lanes.filter((l) => song.clips.some((c) => c.sectionId === sec.id && c.laneId === l.id));
          const from = drag && drag.id === sec.id;
          return (
            <>
              <div
                class={`scard${sel ? ' is-sel' : ''}${from ? ' is-drag' : ''}${drag && drag.to === i && drag.id !== sec.id ? ' is-drop' : ''}`}
                style={{ '--sc': SECTION_COLORS[sec.color % SECTION_COLORS.length], '--tilt': `${((i * 37) % 5 - 2) * 0.35}deg` }}
                data-section={sec.id}
              >
                <button
                  type="button" class="scard-main" aria-pressed={sel} aria-label={`段落 ${i + 1}：${sec.title}`}
                  onClick={() => collage.selectSection(sec.id)}
                  onPointerDown={(e) => {
                    if (e.button > 0) return;
                    const x0 = e.clientX;
                    const el = e.currentTarget as HTMLElement;
                    let moved = false;
                    const onMove = (ev: PointerEvent) => {
                      if (!moved && Math.abs(ev.clientX - x0) < 8) return;
                      if (!moved) { moved = true; el.setPointerCapture?.(e.pointerId); }
                      setDrag({ id: sec.id, x: ev.clientX - x0, to: dropIndex(ev.clientX) });
                    };
                    const onUp = (ev: PointerEvent) => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                      if (moved) {
                        const to = dropIndex(ev.clientX);
                        setDrag(null);
                        if (to !== i) collage.moveSectionTo(sec.id, to);
                        el.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true });
                      }
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                >
                  <span class="scard-no">{i + 1}</span>
                  <span class="scard-title">{sec.title}</span>
                  <span class="scard-meta">{barsText(sec.lengthTicks)}・{secText(sec.lengthTicks, song.tempoBpm)}</span>
                  <span class="scard-lanes" aria-label={lanes.length ? `${lanes.length} 位樂手` : '留白'}>
                    {lanes.length ? lanes.map((l) => {
                      const cv = coverage(song, l.id, sp.start, sp.end, lay);
                      const on = Math.max(0, cv.present - cv.erased);
                      return <span class="scard-lane" title={`${l.name}${on < 0.05 ? '（休息）' : ''}`} style={{ '--lc': ROLE_COLOR[l.role], '--on': on.toFixed(2) }} />;
                    }) : <span class="scard-rest">留白</span>}
                  </span>
                  {sec.gain !== 1 && <span class="scard-gain">{sec.gain < 1 ? '較小聲' : '較大聲'}</span>}
                </button>
                {sel && (
                  <div class="scard-tools">
                    <IBtn icon="left" label="往前移" size="sm" disabled={i === 0} onClick={() => collage.moveSection(sec.id, -1)} data="sec-left" />
                    <IBtn icon="right" label="往後移" size="sm" disabled={i === song.sections.length - 1} onClick={() => collage.moveSection(sec.id, 1)} data="sec-right" />
                    <IBtn icon="copy" label="複製這段" size="sm" onClick={() => collage.duplicateSection(sec.id)} data="sec-dup" />
                    <IBtn icon="split" label="從播放頭（或中間）分成兩段" size="sm" onClick={() => collage.splitSection(sec.id)} data="sec-split" />
                    <IBtn icon="minus" label="短一小節" size="sm" disabled={sec.lengthTicks <= 960} onClick={() => void collage.resizeSection(sec.id, Math.max(0.25, sec.lengthTicks / 3840 - 1))} data="sec-shorter" />
                    <IBtn icon="plus" label="長一小節" size="sm" onClick={() => void collage.resizeSection(sec.id, sec.lengthTicks / 3840 + 1)} data="sec-longer" />
                    <IBtn icon="trash" label="刪除這段" size="sm" onClick={() => void collage.deleteSection(sec.id)} data="sec-del" />
                  </div>
                )}
              </div>
              {i < song.sections.length - 1 && (
                <button type="button" class={`seam${t ? ' has-t' : ''}${s.candidate?.kind === 'transition' && s.sel.sectionId === sec.id ? ' is-open' : ''}`}
                  onClick={() => { collage.selectSection(sec.id); collage.transitionCandidate(sec.id, t?.beats ?? 2); }}
                  aria-label={`第 ${i + 1}、${i + 2} 段的接縫：${t ? seamName(t) : '直接接上'}`} data-seam={sec.id}>
                  <Icon name="seam" size={18} />
                  <span>{t ? TRANSITION_NAMES[t.kind] : '接縫'}</span>
                </button>
              )}
            </>
          );
        })}
        <div class="story-add">
          <button type="button" class="btn btn-sm" onClick={() => collage.addEmptySection()} data-act="add-section"><Icon name="plus" size={16} /><span>空段落</span></button>
          <button type="button" class="btn btn-sm" onClick={() => collage.addRest(1)} data-act="add-rest"><Icon name="rest" size={16} /><span>留白</span></button>
        </div>
      </div>
    </div>
  );
}
