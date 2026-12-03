/**
 * Players × time. Across is time, down are the players that sound together.
 * Clips: click to select (Shift adds, double-click selects the whole ensemble), drag to move
 * (snaps to beats; up/down changes player), or use the keyboard (arrows, Delete).
 * Sculpt brush: click or drag over bar cells to erase / restore — nothing is deleted.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { collage, useCollage } from '../app/store';
import { player } from '../audio/player';
import { blockOf, clipSpan, coverage, layout, sectionAt, songLength } from '../model/song';
import { BAR, BEAT, GROOVE_PART, SECTION_COLORS, type Clip, type Lane, type Song } from '../model/types';
import { IBtn, Icon } from './icons';
import { ROLE_COLOR, RoleDot } from './util';

const BASE_PX = 96 / BAR; // px per tick at zoom 1 (one bar = 96 px)
const HEAD_W = 148;

export function Timeline() {
  const s = useCollage();
  const song = s.song;
  const px = BASE_PX * s.zoom;
  const total = Math.max(songLength(song), 4 * BAR);
  const width = Math.ceil(total * px) + 160;
  const lay = layout(song);
  const scroller = useRef<HTMLDivElement>(null);
  const [paint, setPaint] = useState<{ lane: string; erase: boolean } | null>(null);

  // keep the playhead in view while playing the song
  useEffect(() => {
    if (!s.playing || s.playMode !== 'song') return;
    let raf = 0;
    const loop = () => {
      const el = scroller.current;
      if (el) {
        const x = player.position() * px + HEAD_W;
        if (x > el.scrollLeft + el.clientWidth - 60 || x < el.scrollLeft + HEAD_W) el.scrollLeft = Math.max(0, x - HEAD_W - 40);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [s.playing, s.playMode, px]);

  // a newly selected section scrolls into view (when not following the playhead)
  useEffect(() => {
    const el = scroller.current;
    if (!el || s.playing || !s.sel.sectionId) return;
    const sp = lay.find((x) => x.id === s.sel.sectionId);
    if (!sp) return;
    const x0 = sp.start * px;
    const x1 = sp.end * px;
    const view = el.clientWidth - HEAD_W;
    if (x0 < el.scrollLeft || x1 > el.scrollLeft + view) el.scrollLeft = Math.max(0, x0 - 24);
  }, [s.sel.sectionId]);

  const tickAt = (clientX: number) => {
    const el = scroller.current!;
    const r = el.getBoundingClientRect();
    return Math.max(0, (clientX - r.left + el.scrollLeft - HEAD_W) / px);
  };

  if (!song.sections.length) return <EmptyStage />;

  return (
    <div class="tl-wrap">
      <TimelineBar />
      <div class="tl" ref={scroller} style={{ '--head': `${HEAD_W}px` }}>
        <div class="tl-canvas" style={{ width: `${width + HEAD_W}px` }}>
          <div class="tl-row tl-ruler">
            <div class="tl-head tl-head-ruler"><span>{song.tempoBpm} BPM・4/4</span></div>
            <div class="tl-track" onPointerDown={(e) => { const t = tickAt(e.clientX); collage.seek(collage.snap ? Math.round(t / BEAT) * BEAT : t); const sp = sectionAt(song, t); if (sp) { collage.sel = { sectionId: sp.id, clipIds: [] }; collage.emit(); } }} data-ruler>
              {lay.map((sp, i) => {
                const sec = song.sections[i];
                return (
                  <div class={`tl-sec${s.sel.sectionId === sec.id ? ' is-sel' : ''}`} style={{ left: `${sp.start * px}px`, width: `${(sp.end - sp.start) * px}px`, '--sc': SECTION_COLORS[sec.color % SECTION_COLORS.length] }}>
                    <span>{i + 1}. {sec.title}</span>
                  </div>
                );
              })}
              {lay.filter((sp) => sp.restAfter > 0).map((sp) => <div class="tl-rest" style={{ left: `${sp.end * px}px`, width: `${sp.restAfter * px}px` }} title="留一口氣（休止）" />)}
              {Array.from({ length: Math.ceil(total / BAR) + 1 }, (_, b) => <span class="tl-bar" style={{ left: `${b * BAR * px}px` }}>{b + 1}</span>)}
            </div>
          </div>
          {song.lanes.map((l) => (
            <LaneRow key={l.id} lane={l} song={song} px={px} lay={lay} paint={paint} setPaint={setPaint} tickAt={tickAt} />
          ))}
          <div class="tl-row tl-addlane">
            <div class="tl-head"><AddLane /></div>
            <div class="tl-track" />
          </div>
          <Playhead px={px} />
        </div>
      </div>
    </div>
  );
}

function EmptyStage() {
  return (
    <div class="stage-empty">
      <Icon name="cards" size={40} />
      <p>作品還是空的。在「素材」裡按「新段落」放進來，或用「工具」裡的「構圖」一次排好幾段；也可以按上方「我的第一首作品」一步步做。</p>
    </div>
  );
}

function TimelineBar() {
  const s = useCollage();
  const n = s.sel.clipIds.length;
  return (
    <div class="tl-bar-row" role="toolbar" aria-label="時間軸工具">
      <button type="button" class={`btn btn-sm${s.sculptMode ? ' btn-ink' : ''}`} aria-pressed={s.sculptMode} onClick={() => collage.toggleSculptMode()} data-act="sculpt-brush">
        <Icon name="eraser" size={16} /><span>{s.sculptMode ? '擦／補中：點格子' : '擦／補'}</span>
      </button>
      <button type="button" class={`btn btn-sm${s.snap ? '' : ' is-off'}`} aria-pressed={s.snap} onClick={() => { collage.snap = !collage.snap; collage.emit(); }} title="移動時對齊拍子">
        <Icon name="magnet" size={16} /><span>{s.snap ? '對齊拍子' : '不對齊'}</span>
      </button>
      <IBtn icon="zoomOut" label="縮小" size="sm" disabled={s.zoom <= 0.5} onClick={() => { collage.zoom = Math.max(0.5, collage.zoom / 1.4); collage.emit(); }} />
      <IBtn icon="zoomIn" label="放大" size="sm" disabled={s.zoom >= 4} onClick={() => { collage.zoom = Math.min(4, collage.zoom * 1.4); collage.emit(); }} />
      <span class="tl-sep" />
      {n > 0 ? (
        <>
          <span class="tl-count">選了 {n} 個片段</span>
          <IBtn icon="repeat" label="在後面重複一次" size="sm" onClick={() => collage.repeatSel()} data="clip-repeat" />
          <IBtn icon="scissors" label="從播放頭（或中間）切開" size="sm" onClick={() => collage.sliceSel()} data="clip-slice" />
          <IBtn icon="left" label="往前一拍" size="sm" onClick={() => collage.moveSel(-BEAT)} data="clip-left" />
          <IBtn icon="right" label="往後一拍" size="sm" onClick={() => collage.moveSel(BEAT)} data="clip-right" />
          <IBtn icon="trash" label="刪除片段" size="sm" onClick={() => collage.deleteSel()} data="clip-del" />
        </>
      ) : <span class="tl-hint">{s.sculptMode ? '點或拖過格子：擦掉 ⇄ 恢復' : '點片段選取，拖曳移動；雙擊選整組'}</span>}
    </div>
  );
}

function AddLane() {
  const [open, setOpen] = useState(false);
  return (
    <div class="addlane">
      <button type="button" class="btn btn-sm" onClick={() => setOpen(!open)} aria-expanded={open}><Icon name="people" size={16} /><span>加樂手</span></button>
      {open && (
        <div class="addlane-menu" role="menu">
          {(['melody', 'response', 'harmony', 'bass', 'drums', 'other'] as const).map((r) => (
            <button type="button" role="menuitem" onClick={() => { setOpen(false); collage.addLane(r); }}><RoleDot role={r} />{({ melody: '主旋律', response: '回應', harmony: '和聲', bass: '低音', drums: '鼓', other: '其他聲音' } as const)[r]}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function LaneRow({ lane, song, px, lay, paint, setPaint, tickAt }: {
  lane: Lane; song: Song; px: number; lay: ReturnType<typeof layout>;
  paint: { lane: string; erase: boolean } | null; setPaint: (p: { lane: string; erase: boolean } | null) => void;
  tickAt: (x: number) => number;
}) {
  const s = useCollage();
  const clips = song.clips.filter((c) => c.laneId === lane.id);
  const total = songLength(song);
  const bars = Math.ceil(total / BAR);
  const [rename, setRename] = useState(false);
  const empty = !clips.length;
  return (
    <div class={`tl-row${lane.mute ? ' is-mute' : ''}${lane.locked ? ' is-locked' : ''}`} data-lane={lane.id} style={{ '--lc': ROLE_COLOR[lane.role] }}>
      <div class="tl-head">
        <RoleDot role={lane.role} />
        {rename ? (
          <input class="textfield lane-name-in" aria-label="樂手名字" defaultValue={lane.name} maxLength={30} ref={(el) => el?.focus()}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); if (e.key === 'Escape') setRename(false); }}
            onBlur={(e) => { const v = (e.currentTarget as HTMLInputElement).value.trim(); setRename(false); if (v && v !== lane.name) collage.setLane(lane.id, { name: v }, '樂手改名'); }} />
        ) : <button type="button" class="lane-name" onClick={() => setRename(true)} title="改名字">{lane.name}</button>}
        <span class="lane-btns">
          <button type="button" class={`lane-tg${lane.mute ? ' is-on' : ''}`} aria-pressed={lane.mute} aria-label={`${lane.name} 靜音`} title="靜音" onClick={() => collage.setLane(lane.id, { mute: !lane.mute }, '靜音')} data-act="mute">M</button>
          <button type="button" class={`lane-tg${lane.solo ? ' is-on' : ''}`} aria-pressed={lane.solo} aria-label={`${lane.name} 獨奏`} title="獨奏" onClick={() => collage.setLane(lane.id, { solo: !lane.solo }, '獨奏')} data-act="solo">S</button>
          <button type="button" class={`lane-tg${lane.locked ? ' is-on' : ''}`} aria-pressed={lane.locked} aria-label={`${lane.name} 鎖住`} title={lane.locked ? '鎖住了（減法和轉場不會動它）' : '鎖住'} onClick={() => collage.setLane(lane.id, { locked: !lane.locked }, lane.locked ? '解鎖' : '鎖住')}><Icon name={lane.locked ? 'lock' : 'unlock'} size={14} /></button>
          {empty && <button type="button" class="lane-tg" aria-label={`移除 ${lane.name}`} title="移除這位樂手（沒有片段）" onClick={() => collage.removeLane(lane.id)}><Icon name="close" size={14} /></button>}
        </span>
      </div>
      <div class="tl-track"
        onPointerDown={(e) => {
          if (s.sculptMode || (e.target as HTMLElement).closest('.clip')) return;
          const t = tickAt(e.clientX);
          collage.seek(collage.snap ? Math.round(t / BEAT) * BEAT : t);
          const sp = sectionAt(song, t);
          collage.sel = { sectionId: sp?.id ?? collage.sel.sectionId, clipIds: [] };
          collage.emit();
        }}>
        {lay.map((sp, i) => <div class="tl-secbg" style={{ left: `${sp.start * px}px`, width: `${(sp.end - sp.start) * px}px`, '--sc': SECTION_COLORS[song.sections[i].color % SECTION_COLORS.length] }} />)}
        {clips.map((c) => <ClipView key={c.id} c={c} song={song} px={px} lay={lay} />)}
        {s.sculptMode && !lane.locked && clips.length > 0 && (
          <div class="sculpt-cells"
            onPointerUp={() => setPaint(null)} onPointerLeave={() => setPaint(null)}>
            {Array.from({ length: bars }, (_, b) => {
              const a = b * BAR;
              const e = Math.min(total, a + BAR);
              const cv = coverage(song, lane.id, a, e, lay);
              if (cv.present <= 0) return null;
              const erased = cv.erased >= cv.present * 0.5;
              const act = (erase: boolean) => collage.eraseCell(lane.id, a, e, erase);
              return (
                <button type="button" class={`scell${erased ? ' is-erased' : ''}`} style={{ left: `${a * px}px`, width: `${(e - a) * px}px` }}
                  aria-pressed={erased} aria-label={`${lane.name} 第 ${b + 1} 小節：${erased ? '已擦掉，點一下恢復' : '出聲中，點一下擦掉'}`}
                  onPointerDown={(ev) => { ev.preventDefault(); (ev.currentTarget as HTMLElement).releasePointerCapture?.(ev.pointerId); setPaint({ lane: lane.id, erase: !erased }); act(!erased); }}
                  onPointerEnter={() => { if (paint && paint.lane === lane.id && paint.erase !== erased) act(paint.erase); }}
                  onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(!erased); } }}
                  onClick={(ev) => { if (ev.detail === 0) act(!erased); }}
                  data-cell={`${lane.id}:${b}`} />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function ClipView({ c, song, px, lay }: { c: Clip; song: Song; px: number; lay: ReturnType<typeof layout> }) {
  const s = useCollage();
  const b = blockOf(song, c.blockId);
  const span = clipSpan(song, c, lay);
  const sp = lay.find((x) => x.id === c.sectionId)!;
  const sel = s.sel.clipIds.includes(c.id);
  const dur = span.end - span.start;
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const spill = span.end > sp.end;
  if (!b) return null;
  const part = b.parts.find((p) => p.id === c.partId);
  const drums = c.partId === GROOVE_PART;
  const ns = drums ? [] : b.snapshot.notes.filter((n) => n.trackId === c.partId && n.startTick < c.offset + c.length && n.startTick + n.durationTicks > c.offset);
  const lo = ns.length ? Math.min(...ns.map((n) => n.pitch)) : 60;
  const hi = ns.length ? Math.max(...ns.map((n) => n.pitch)) : 72;
  const range = Math.max(10, hi - lo);
  const w = Math.max(6, dur * px);

  const onDown = (e: PointerEvent) => {
    if (e.button > 0 || s.sculptMode) return;
    e.stopPropagation();
    if (e.shiftKey) { collage.selectClips([c.id], true); return; }
    if (!collage.sel.clipIds.includes(c.id)) collage.selectClips([c.id]);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const el = e.currentTarget as HTMLElement;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!moved) { moved = true; el.setPointerCapture?.(e.pointerId); }
      setDrag({ dx: ev.clientX - x0, dy: ev.clientY - y0 });
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDrag(null);
      if (!moved) return;
      const grid = collage.snap ? BEAT : 30;
      const startAbs = Math.max(0, Math.round((span.start + (ev.clientX - x0) / px) / grid) * grid);
      const target = sectionAt(song, startAbs + 1) ?? lay[lay.length - 1];
      const laneEl = document.elementsFromPoint(ev.clientX, ev.clientY).map((x) => (x as HTMLElement).closest?.('[data-lane]') as HTMLElement | null).find(Boolean);
      const laneId = laneEl?.dataset.lane;
      collage.moveSelTo(target.id, startAbs - target.start, laneId && laneId !== c.laneId ? laneId : undefined);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <button type="button"
      class={`clip${sel ? ' is-sel' : ''}${drums ? ' is-drums' : ''}${spill ? ' is-spill' : ''}${drag ? ' is-drag' : ''}`}
      style={{ left: `${span.start * px}px`, width: `${w}px`, transform: drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined }}
      aria-pressed={sel}
      aria-label={`${b.name}・${part?.name ?? ''}${spill ? '（超出段落的部分不會發聲）' : ''}`}
      title={`${b.name}・${part?.name ?? ''}${c.scale !== 1 ? `（放慢 ×${c.scale}）` : ''}${spill ? '：超出段落的部分不會發聲' : ''}`}
      onPointerDown={onDown}
      onDblClick={() => collage.selectGroup(c.id)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); if (!sel) collage.selectClips([c.id]); collage.moveSel((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? BAR : BEAT)); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (!sel) collage.selectClips([c.id]); collage.deleteSel(); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (e.shiftKey) collage.selectClips([c.id], true); else collage.selectClips([c.id]); }
      }}
      data-clip={c.id}
    >
      <svg class="clip-notes" width={w} height="100%" viewBox={`0 0 ${w} 40`} preserveAspectRatio="none" aria-hidden="true">
        {drums
          ? Array.from({ length: Math.ceil(dur / BEAT * 2) }, (_, i) => <circle cx={(i * BEAT / 2) * px + 2} cy={i % 2 ? 26 : 16} r="1.6" />)
          : ns.slice(0, 400).map((n) => {
            const x1 = (Math.max(n.startTick, c.offset) - c.offset) * c.scale * px;
            const x2 = (Math.min(n.startTick + n.durationTicks, c.offset + c.length) - c.offset) * c.scale * px;
            const y = 36 - ((n.pitch - lo) / range) * 32;
            return <line x1={x1} x2={Math.max(x1 + 1.5, x2 - 0.5)} y1={y} y2={y} />;
          })}
      </svg>
      {c.erased.map(([a, e]) => <span class="clip-erased" style={{ left: `${a * px}px`, width: `${(e - a) * px}px` }} />)}
      <span class="clip-name">{b.name}</span>
    </button>
  );
}

function Playhead({ px }: { px: number }) {
  const s = useCollage();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const t = s.playing && s.playMode === 'song' ? player.position() : collage.cursor;
      if (ref.current) ref.current.style.transform = `translateX(${HEAD_W + t * px}px)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [s.playing, s.playMode, px]);
  return <div class="playhead" ref={ref} aria-hidden="true" />;
}
