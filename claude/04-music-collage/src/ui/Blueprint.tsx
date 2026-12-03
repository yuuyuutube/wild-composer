/**
 * 構圖觀察簿 (SONG BLUEPRINT LITE, P2) and 我的構圖 (the personal layout collection).
 *
 * list    – the saved layouts; each can be heard on the user's own seeds (用它排我的素材),
 *           edited, duplicated, exported or deleted.
 * observe – a stopwatch (or 04's own playback) and big tap buttons: the user listens to a
 *           song wherever they like and taps what happens. Only the taps are kept — nothing
 *           is recorded, downloaded or analysed.
 * edit    – the section cards: length, which seed (A / A′ / A″ / 留白), who plays, how lively,
 *           how it hands over to the next card.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Dialog, TextField } from '@core/ui/controls';
import { collage, download, useCollage } from '../app/store';
import { player } from '../audio/player';
import {
  BP_PLAYERS, ENERGY_NAMES, LETTERS, MARKS, PLAYER_NAMES, PRESENCE, PRESENCE_NAMES, SEAM_KINDS, blueprintBars, letterName, markName, newBpSection,
  type Blueprint, type BpMark, type BpSection, type Letter, type MarkKind, type Presence,
} from '../model/blueprint';
import { BEAT } from '../model/types';
import { newId } from '@core/domain/ids';
import { IBtn, Icon } from './icons';
import { TRANSITION_NAMES } from './Storyboard';

const LETTER_COLORS = ['#e9a23b', '#3d6fb4', '#c45c8e'];
const ORIGIN = { observed: '聽歌觀察', song: '來自我的作品', blank: '自己排的' } as const;

export function BlueprintDialog() {
  const s = useCollage();
  if (!s.bpOpen) return null;
  const view = s.bpDraft ? s.bpView : 'list';
  const title = view === 'observe' ? '聽歌、做記號' : view === 'edit' ? '構圖：段落卡' : '構圖觀察簿';
  return (
    <Dialog open wide title={title} onClose={() => collage.closeBlueprints()}
      actions={view === 'list' ? <button type="button" class="btn" onClick={() => collage.closeBlueprints()} data-autofocus="">關閉</button> : undefined}>
      {view === 'list' && <ListView />}
      {view === 'observe' && <ObserveView />}
      {view === 'edit' && <EditView />}
    </Dialog>
  );
}

// ── the strip: one block per card, width = bars, height = energy ───────────

export function BpStrip({ bp, h = 34, active }: { bp: Blueprint; h?: number; active?: string | null }) {
  const total = Math.max(1, blueprintBars(bp));
  let x = 0;
  return (
    <svg class="bp-strip" viewBox={`0 0 ${total * 10} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      {bp.sections.map((sec) => {
        const w = sec.bars * 10;
        const hh = Math.round(h * (0.35 + sec.energy * 0.16));
        const r = (
          <g>
            {sec.letter === null
              ? <rect x={x + 1} y={h - hh} width={Math.max(1, w - 2)} height={hh} fill="none" stroke="var(--ink-3)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
              : <rect x={x + 1} y={h - hh} width={Math.max(1, w - 2)} height={hh} fill={LETTER_COLORS[sec.letter]} opacity={active && active !== sec.id ? 0.45 : 1} />}
          </g>
        );
        x += w;
        return r;
      })}
    </svg>
  );
}

function SeedLine() {
  const seeds = collage.blueprintSeeds();
  if (!seeds.length) return <p class="tool-note" data-bp-seeds="0">要聽構圖：先在「構圖」工具挑一到三段素材（A、A′、A″）。</p>;
  return (
    <p class="bp-seeds" data-bp-seeds={seeds.length}>
      {seeds.map((b, i) => <span class="bp-seed"><i style={{ background: LETTER_COLORS[i] }} />{LETTERS[i]}：{b.name}</span>)}
    </p>
  );
}

// ── list ───────────────────────────────────────────────────────────────────

function ListView() {
  const s = useCollage();
  const file = useRef<HTMLInputElement>(null);
  const canHear = collage.blueprintSeeds().length > 0;
  return (
    <div class="bp">
      <div class="bp-top">
        <button type="button" class="btn btn-ink" onClick={() => collage.startObservation()} data-act="bp-observe"><Icon name="ear" size={18} /><span>聽一首歌，做記號</span></button>
        <button type="button" class="btn" disabled={!s.song.sections.length} onClick={() => collage.blueprintFromSong()} data-act="bp-from-song"><Icon name="cards" size={18} /><span>收藏這首的構圖</span></button>
        <button type="button" class="btn" onClick={() => collage.newBlankBlueprint()} data-act="bp-blank"><Icon name="plus" size={18} /><span>自己排</span></button>
        <button type="button" class="btn" onClick={() => file.current?.click()} data-act="bp-import"><Icon name="upload" size={18} /><span>匯入</span></button>
        <input ref={file} type="file" accept=".json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" data-bp-file
          onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void f.text().then((t) => collage.importBlueprintText(t)); (e.currentTarget as HTMLInputElement).value = ''; }} />
      </div>
      <SeedLine />
      {!s.blueprints.length && <p class="lib-empty">我的構圖還是空的。</p>}
      <ul class="bp-list" aria-label="我的構圖">
        {s.blueprints.map((bp) => (
          <li class="bp-card" data-bp={bp.id}>
            <BpStrip bp={bp} />
            <div class="bp-card-main">
              <span class="bp-name">{bp.name}</span>
              <span class="bp-meta">{bp.sections.map((x) => letterName(x.letter)).join(' → ')}</span>
              <span class="bp-meta">{bp.sections.length} 段・{blueprintBars(bp)} 小節・{ORIGIN[bp.origin]}{bp.note ? `・${bp.note}` : ''}</span>
            </div>
            <div class="bp-card-acts">
              <button type="button" class="btn btn-sm btn-ink" disabled={!canHear} onClick={() => collage.blueprintCandidate(bp)} data-act="bp-apply"><Icon name="play" size={16} /><span>用它排我的素材</span></button>
              <span class="bp-icons">
                <IBtn icon="edit" label={`編輯「${bp.name}」`} size="sm" onClick={() => collage.setBpView('edit', structuredClone(bp))} data="bp-edit" />
                <IBtn icon="copy" label={`複製「${bp.name}」`} size="sm" onClick={() => void collage.duplicateBlueprint(bp.id)} data="bp-dup" />
                <IBtn icon="download" label={`匯出「${bp.name}」`} size="sm" onClick={() => { const f = collage.exportBlueprintFile(bp); download(f.name, f.blob); }} data="bp-export" />
                <IBtn icon="trash" label={`刪除「${bp.name}」`} size="sm" onClick={() => void collage.deleteBlueprint(bp.id)} data="bp-delete" />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── observe ────────────────────────────────────────────────────────────────

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`;
const MARK_ICON: Record<MarkKind, string> = {
  section: 'flag', 'melody-in': 'up', 'melody-out': 'down', 'drums-in': 'drum', 'drums-out': 'mute', response: 'reply', theme: 'undo', climax: 'sparkle', quiet: 'quieter',
};

function ObserveView() {
  const s = useCollage();
  const bp = s.bpDraft!;
  const [src, setSrc] = useState<'clock' | 'song'>('clock');
  const [running, setRunning] = useState(false);
  const [now, setNow] = useState(bp.seconds ?? 0);
  const t0 = useRef(0);
  const base = useRef(bp.seconds ?? 0);
  const taps = useRef<number[]>([]);
  const runRef = useRef(false);
  const srcRef = useRef(src);
  srcRef.current = src;
  const bpmOf = () => collage.song.tempoBpm;
  const elapsed = () => {
    if (!runRef.current) return base.current;
    if (srcRef.current === 'song') return (player.position() / BEAT) * (60 / bpmOf());
    return base.current + (performance.now() - t0.current) / 1000;
  };
  // the clock face
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const tick = () => {
      setNow(elapsed());
      if (srcRef.current === 'song' && !collage.playing) { stop(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  // stop the clock / playback when the view goes away
  useEffect(() => () => { if (runRef.current && srcRef.current === 'song') collage.stop(); }, []);

  const start = async () => {
    if (src === 'song') {
      if (!collage.song.sections.length) { collage.say('這首還沒有段落可以播', 'warn'); return; }
      collage.editDraft((d) => ({ ...d, marks: [], seconds: 0 }));
      base.current = 0;
      await collage.playSong(0);
    } else {
      t0.current = performance.now();
    }
    runRef.current = true;
    setRunning(true);
  };
  function stop() {
    const t = elapsed();
    base.current = t;
    runRef.current = false;
    setRunning(false);
    setNow(t);
    if (srcRef.current === 'song' && collage.playing) collage.stop();
    collage.editDraft((d) => ({ ...d, seconds: +t.toFixed(2) }));
  }
  const restart = () => {
    if (runRef.current) stop();
    base.current = 0;
    setNow(0);
    collage.editDraft((d) => ({ ...d, marks: [], seconds: 0 }));
  };
  const mark = (kind: MarkKind) => {
    if (!runRef.current) return;
    const at = +elapsed().toFixed(3);
    collage.editDraft((d) => ({ ...d, marks: [...d.marks, { id: newId('mk'), at, kind }].slice(-2000) }));
  };
  const tapTempo = () => {
    const t = performance.now();
    taps.current = [...taps.current.filter((x) => t - x < 3000), t].slice(-8);
    if (taps.current.length < 3) return;
    const gaps = taps.current.slice(1).map((x, i) => x - taps.current[i]);
    const bpm = Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
    if (bpm >= 30 && bpm <= 300) collage.editDraft((d) => ({ ...d, tempoBpm: bpm }));
  };
  // keys: one per mark while the clock runs (taken before the focused button sees them)
  const markRef = useRef(mark);
  markRef.current = mark;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!runRef.current || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const m = MARKS.find((x) => (x.key === 'Enter' ? e.key === 'Enter' : e.key.toUpperCase() === x.key));
      if (!m) return;
      e.preventDefault();
      e.stopPropagation();
      markRef.current(m.kind);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  const marks = [...bp.marks].sort((a, b) => a.at - b.at);
  const seconds = running ? now : (bp.seconds ?? now);
  return (
    <div class="bp">
      <p class="tool-note">在任何地方播放一首歌（你自己的播放器、你的作品、自己做的示例），在這裡按下聽到的變化。只記下時間點，不錄音、不下載，也不記旋律或歌詞。</p>
      <div class="bp-obs-top">
        <div class="seg" role="radiogroup" aria-label="計時方式">
          <button type="button" role="radio" aria-checked={src === 'clock'} class={`seg-btn${src === 'clock' ? ' is-active' : ''}`} disabled={running} onClick={() => setSrc('clock')} data-bp-src="clock"><Icon name="metronome" size={16} /><span>碼錶</span></button>
          <button type="button" role="radio" aria-checked={src === 'song'} class={`seg-btn${src === 'song' ? ' is-active' : ''}`} disabled={running || !s.song.sections.length} onClick={() => setSrc('song')} data-bp-src="song"><Icon name="play" size={16} /><span>播放目前這首</span></button>
        </div>
        <span class="bp-clock" data-bp-clock aria-live="off">{fmt(seconds)}</span>
        {running
          ? <button type="button" class="btn btn-ink" onClick={stop} data-act="bp-stop"><Icon name="stop" size={18} /><span>停</span></button>
          : <button type="button" class="btn btn-ink" onClick={() => void start()} data-act="bp-start"><Icon name="play" size={18} /><span>{seconds > 0 && src === 'clock' ? '繼續' : '開始'}</span></button>}
        <IBtn icon="undo" label="從頭再來（清掉記號）" size="sm" onClick={restart} disabled={!marks.length && !seconds} data="bp-restart" />
      </div>
      <div class="bp-marks" role="group" aria-label="記號">
        {MARKS.map((m) => (
          <button type="button" class={`bp-mark bp-mark-${m.kind}`} disabled={!running} onClick={() => mark(m.kind)} data-mark={m.kind}>
            <Icon name={MARK_ICON[m.kind]} size={22} />
            <span>{m.name}</span>
            <kbd>{m.key === 'Enter' ? '↵' : m.key}</kbd>
          </button>
        ))}
      </div>
      <div class="bp-tempo">
        <span>速度</span>
        <IBtn icon="minus" label="慢一點" size="sm" onClick={() => collage.editDraft((d) => ({ ...d, tempoBpm: Math.max(30, d.tempoBpm - 1) }))} />
        <span class="bp-num" data-bp-bpm>{bp.tempoBpm}</span>
        <IBtn icon="plus" label="快一點" size="sm" onClick={() => collage.editDraft((d) => ({ ...d, tempoBpm: Math.min(300, d.tempoBpm + 1) }))} />
        <button type="button" class="btn btn-sm" onClick={tapTempo} data-act="bp-tap"><Icon name="hand" size={16} /><span>跟著拍子點</span></button>
        <span class="tool-note">用來把秒數換成小節。</span>
      </div>
      {marks.length > 0 && (
        <ol class="bp-marklist" aria-label="已記下的記號" data-bp-marks={marks.length}>
          {marks.slice(-60).map((m: BpMark) => (
            <li><span class="bp-t">{fmt(m.at)}</span><span>{markName(m.kind)}</span>
              <IBtn icon="close" label={`刪掉 ${fmt(m.at)} 的「${markName(m.kind)}」`} size="sm" onClick={() => collage.editDraft((d) => ({ ...d, marks: d.marks.filter((x) => x.id !== m.id) }))} />
            </li>
          ))}
        </ol>
      )}
      <div class="dialog-actions bp-actions">
        <button type="button" class="btn" onClick={() => { if (runRef.current) stop(); collage.setBpView('list', null); }}>回到清單</button>
        <button type="button" class="btn btn-ink" disabled={running || seconds < 2} onClick={() => collage.marksToCards(bp.marks, bp.seconds ?? seconds, bp.tempoBpm)} data-act="bp-to-cards"><Icon name="cards" size={18} /><span>整理成段落卡</span></button>
      </div>
    </div>
  );
}

// ── edit ───────────────────────────────────────────────────────────────────

function PresenceArt({ p }: { p: Presence }) {
  const fill = p === 'on' ? [0, 20] : p === 'late' ? [10, 20] : p === 'early' ? [0, 10] : null;
  return (
    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true" class="bp-pres">
      <rect x="1" y="1" width="20" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1" opacity=".5" />
      {fill && <rect x={1 + fill[0]} y="1" width={fill[1] - fill[0]} height="6" rx="1.5" fill="currentColor" />}
    </svg>
  );
}

function EditView() {
  const s = useCollage();
  const bp = s.bpDraft!;
  const [seamFor, setSeamFor] = useState<string | null>(null);
  const saved = s.blueprints.find((x) => x.id === bp.id);
  const dirty = !saved || JSON.stringify({ ...saved, updatedAt: 0 }) !== JSON.stringify({ ...bp, updatedAt: 0 });
  const set = (id: string, patch: Partial<BpSection>) => collage.editDraft((d) => ({ ...d, sections: d.sections.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const move = (i: number, d: number) => collage.editDraft((b) => { const xs = [...b.sections]; const [x] = xs.splice(i, 1); xs.splice(Math.max(0, Math.min(xs.length, i + d)), 0, x); return { ...b, sections: xs }; });
  const bars = blueprintBars(bp);
  return (
    <div class="bp">
      <div class="bp-head">
        <TextField value={bp.name} label="構圖名稱" maxLength={60} onCommit={(v) => collage.editDraft((d) => ({ ...d, name: v }))} class="bp-title" />
        <label class="bp-note-row"><span class="bp-label">備註</span>
          <TextField value={bp.note} label="備註（例如在哪裡聽到、為什麼想收藏）" maxLength={500} onCommit={(v) => collage.editDraft((d) => ({ ...d, note: v }))} class="bp-note" />
        </label>
      </div>
      <BpStrip bp={bp} h={44} />
      <p class="tool-note">{bp.sections.length} 段・{bars} 小節{bars > 200 ? '（超過 200 小節，存不了）' : ''}{bp.origin === 'observed' ? `・用 ${bp.tempoBpm} BPM 把秒數換成小節` : ''}。排到你的素材時，素材不會被裁切：卡片比素材長就重複，比較短就保留整段。</p>
      <ol class="bp-secs" aria-label="段落卡">
        {bp.sections.map((sec, i) => (
          <li class="bp-sec" data-bp-sec={i} style={{ '--c': sec.letter === null ? 'transparent' : LETTER_COLORS[sec.letter] }}>
            <div class="bp-sec-top">
              <span class="bp-idx">{i + 1}</span>
              <TextField value={sec.name} label={`第 ${i + 1} 段的名稱`} maxLength={40} onCommit={(v) => set(sec.id, { name: v })} class="bp-sec-name" />
              <span class="bp-bars">
                <IBtn icon="minus" label="少一小節" size="sm" disabled={sec.bars <= 1} onClick={() => set(sec.id, { bars: sec.bars - 1 })} data="bp-bars-minus" />
                <span class="bp-num" data-bp-bars>{sec.bars}</span><span class="bp-unit">小節</span>
                <IBtn icon="plus" label="多一小節" size="sm" disabled={sec.bars >= 64} onClick={() => set(sec.id, { bars: sec.bars + 1 })} data="bp-bars-plus" />
              </span>
              <span class="bp-sec-acts">
                <IBtn icon="left" label="往前移" size="sm" disabled={i === 0} onClick={() => move(i, -1)} />
                <IBtn icon="right" label="往後移" size="sm" disabled={i === bp.sections.length - 1} onClick={() => move(i, 1)} />
                <IBtn icon="copy" label="複製這張卡" size="sm" disabled={bp.sections.length >= 64} onClick={() => collage.editDraft((d) => { const xs = [...d.sections]; xs.splice(i + 1, 0, { ...structuredClone(sec), id: newId('bps') }); return { ...d, sections: xs }; })} />
                <IBtn icon="trash" label="刪掉這張卡" size="sm" disabled={bp.sections.length <= 1} onClick={() => collage.editDraft((d) => ({ ...d, sections: d.sections.filter((x) => x.id !== sec.id) }))} data="bp-sec-delete" />
              </span>
            </div>
            <div class="bp-row" role="group" aria-label="用哪段素材">
              {([0, 1, 2, null] as Letter[]).map((l) => (
                <button type="button" class={`lock-chip${sec.letter === l ? ' is-on' : ''}`} aria-pressed={sec.letter === l} onClick={() => set(sec.id, { letter: l })} data-bp-letter={l === null ? 'rest' : l}>
                  {l !== null && <i class="bp-dot" style={{ background: LETTER_COLORS[l] }} />}{letterName(l)}
                </button>
              ))}
            </div>
            {sec.letter !== null && (
              <div class="bp-row" role="group" aria-label="誰在演奏">
                {BP_PLAYERS.map((p) => {
                  const cur = sec.who[p];
                  const next = PRESENCE[(PRESENCE.indexOf(cur) + 1) % PRESENCE.length];
                  return (
                    <button type="button" class={`lock-chip bp-who${cur === 'off' ? '' : ' is-some'}`} onClick={() => set(sec.id, { who: { ...sec.who, [p]: next } })}
                      aria-label={`${PLAYER_NAMES[p]}：${PRESENCE_NAMES[cur]}（按一下改成${PRESENCE_NAMES[next]}）`} data-bp-who={p} data-state={cur}>
                      <PresenceArt p={cur} /><span>{PLAYER_NAMES[p]}</span><span class="bp-who-state">{PRESENCE_NAMES[cur]}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div class="bp-row">
              <span class="bp-label">{ENERGY_NAMES[sec.energy]}</span>
              <span class="bp-energy" role="group" aria-label="多活躍">
                {ENERGY_NAMES.map((n, k) => (
                  <button type="button" class={`bp-en${k <= sec.energy ? ' is-on' : ''}`} aria-pressed={k === sec.energy} aria-label={n} title={n} onClick={() => set(sec.id, { energy: k })} data-bp-energy={k}>
                    <i style={{ height: `${6 + k * 3}px` }} />
                  </button>
                ))}
              </span>
              {i < bp.sections.length - 1 && (
                <button type="button" class="lock-chip" aria-expanded={seamFor === sec.id} onClick={() => setSeamFor(seamFor === sec.id ? null : sec.id)} data-bp-seam={i}>
                  <Icon name="seam" size={16} /><span>接到下一段：{TRANSITION_NAMES[sec.seam]}</span>
                </button>
              )}
            </div>
            {seamFor === sec.id && (
              <div class="bp-row" role="group" aria-label="接縫">
                {SEAM_KINDS.map((k) => (
                  <button type="button" class={`lock-chip${sec.seam === k ? ' is-on' : ''}`} aria-pressed={sec.seam === k} onClick={() => { set(sec.id, { seam: k }); setSeamFor(null); }} data-bp-seam-kind={k}>{TRANSITION_NAMES[k]}</button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      <div class="tool-acts">
        <button type="button" class="btn btn-sm" disabled={bp.sections.length >= 64} onClick={() => collage.editDraft((d) => ({ ...d, sections: [...d.sections, newBpSection({ name: `第 ${d.sections.length + 1} 段`, letter: 1 })] }))} data-act="bp-add-sec"><Icon name="plus" size={16} /><span>加一張卡</span></button>
        {bp.origin === 'observed' && bp.marks.length > 0 && <button type="button" class="btn btn-sm" onClick={() => collage.setBpView('observe')} data-act="bp-back-observe"><Icon name="ear" size={16} /><span>回到記號（{bp.marks.length}）</span></button>}
      </div>
      <SeedLine />
      <div class="dialog-actions bp-actions">
        <button type="button" class="btn" onClick={() => collage.setBpView('list', null)} data-act="bp-back">{dirty ? '不存，回到清單' : '回到清單'}</button>
        <button type="button" class="btn" disabled={!collage.blueprintSeeds().length || !bp.sections.length} onClick={() => collage.blueprintCandidate(bp)} data-act="bp-try"><Icon name="play" size={18} /><span>用它排我的素材</span></button>
        <button type="button" class="btn btn-ink" disabled={!dirty || bars > 200} onClick={() => void collage.saveBlueprint(bp)} data-act="bp-save"><Icon name="heart" size={18} /><span>{saved ? '存下修改' : '收藏'}</span></button>
      </div>
    </div>
  );
}
