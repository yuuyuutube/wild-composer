/**
 * CURATOR MODE 私人策展 (§11): walk through many materials by ear.
 * One preview at a time (choosing another stops the last), loudness-matched;
 * blind listening; A/B; personal marks, hiding and restoring; filters by
 * family / style / mood / use / character; "only new". Keyboard: Space play,
 * ← → previous / next, 1–5 marks, H hide, A pin as A, B switch A ↔ B.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '../icons';
import {
  CHARACTER_NAMES, FAMILIES, KIND_NAMES, LIB_VOLUME, MOOD_NAMES, STYLE_NAMES, USE_NAMES,
  type Character, type MaterialKind, type Mood, type Style, type Use,
} from '../../library/meta';
import { countPlay, onPrefs, prefs, RATINGS, restoreAllHidden, setRating, setTags, toggleHidden, type Rating } from '../../library/prefs';
import { curatorPlayer } from './preview';
import type { CuratorItem, Shelf } from './shelves';
import './curator.css';

export interface CuratorHost {
  /** The app's master volume (put back on close). */
  baseMaster: number;
  /** Stop the app's own playback before previews start. */
  stopApp: () => void;
  /** Put the app's drums back after previews. */
  restoreGroove: () => void;
}

interface Filters { family: string | null; style: Style | null; mood: Mood | null; use: Use | null; character: Character | null; onlyNew: boolean; hidden: boolean; mark: Rating | null; q: string }
const NO_FILTER: Filters = { family: null, style: null, mood: null, use: null, character: null, onlyNew: false, hidden: false, mark: null, q: '' };

export function Curator({ open, onClose, shelves, host, start }: { open: boolean; onClose: () => void; shelves: () => Shelf[]; host: CuratorHost; start?: MaterialKind }) {
  const all = useMemo(() => (open ? shelves() : []), [open]);
  const [kind, setKind] = useState<MaterialKind | null>(null);
  const [f, setF] = useState<Filters>(NO_FILTER);
  const [focus, setFocus] = useState<string | null>(null);
  const [mode, setMode] = useState<string | null>(null);
  const [blind, setBlind] = useState<string | null>(null);
  const [pinA, setPinA] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const [more, setMore] = useState(false);
  const [, bump] = useState(0);
  const [prefsRev, bumpPrefs] = useState(0);
  useEffect(() => onPrefs(() => bumpPrefs((x) => x + 1)), []);
  useEffect(() => { curatorPlayer.onChange = () => bump((x) => x + 1); return () => { curatorPlayer.onChange = null; }; }, []);
  useEffect(() => {
    if (!open) return;
    host.stopApp();
    curatorPlayer.begin(host.baseMaster, host.restoreGroove);
    setKind(start && all.some((s) => s.kind === start) ? start : all[0]?.kind ?? null);
    return () => curatorPlayer.end();
  }, [open]);

  const shelf = all.find((s) => s.kind === kind) ?? null;
  const p = prefs();
  const items = useMemo(() => {
    if (!shelf) return [];
    const q = f.q.trim();
    return shelf.items.filter((it) => {
      const m = it.meta;
      const hidden = p.hidden.includes(it.key);
      if (hidden !== f.hidden) return false;
      if (f.onlyNew && m?.added !== LIB_VOLUME) return false;
      if (f.family && m?.family !== f.family) return false;
      if (f.style && !m?.styles.includes(f.style)) return false;
      if (f.mood && !m?.moods.includes(f.mood)) return false;
      if (f.use && !m?.uses.includes(f.use)) return false;
      if (f.character && m?.character !== f.character) return false;
      if (f.mark && p.rating[it.key] !== f.mark) return false;
      if (q && !it.name.includes(q) && !(p.tags[it.key] ?? []).some((t) => t.includes(q))) return false;
      return true;
    });
  }, [shelf, f, prefsRev]);
  const cur = items.find((x) => x.key === focus) ?? null;
  const curMode = shelf && (shelf.modes.some((m) => m.id === mode) ? mode! : shelf.modes[0]?.id);

  const play = async (it: CuratorItem, m = curMode) => {
    setFocus(it.key);
    if (!m) return;
    countPlay(it.key);
    await curatorPlayer.play(`${it.key}@${m}`, it.build(m));
  };
  const toggle = () => { if (!cur) return; if (curatorPlayer.playing && curatorPlayer.key?.startsWith(cur.key)) curatorPlayer.stop(); else void play(cur); };
  const step = (d: 1 | -1) => {
    if (!items.length) return;
    const i = Math.max(0, items.findIndex((x) => x.key === focus));
    const next = items[(i + d + items.length) % items.length];
    setBlind(null);
    void play(next);
  };
  const randomBlind = () => {
    if (!items.length) return;
    const pick = items[Math.floor(Math.random() * items.length)];
    setBlind(pick.key);
    void play(pick);
  };
  const ab = () => {
    if (!pinA || !cur) return;
    const a = items.find((x) => x.key === pinA) ?? shelf?.items.find((x) => x.key === pinA);
    const playingA = curatorPlayer.key?.startsWith(pinA);
    const target = playingA ? cur : a;
    if (target) { void curatorPlayer.play(`${target.key}@${curMode}`, target.build(curMode!)); }
  };

  // continuous listening: next item after ~2 loops
  useEffect(() => {
    if (!auto || !curatorPlayer.playing || !cur || !curMode) return;
    const spec = cur.build(curMode);
    const ms = Math.min(16000, Math.max(5000, (spec.project.lengthTicks / 960) * (60 / spec.project.tempoBpm) * 1000));
    const t = setTimeout(() => step(1), ms);
    return () => clearTimeout(t);
  }, [auto, curatorPlayer.key]);

  // the handler is rebuilt on every render and read through a ref, so a key pressed right after
  // another (→ then H) acts on the item now shown, not on the one before
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keyRef.current = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); toggle(); }
      else if (k === 'arrowright' || k === 'arrowdown') { e.preventDefault(); step(1); }
      else if (k === 'arrowleft' || k === 'arrowup') { e.preventDefault(); step(-1); }
      else if (k >= '1' && k <= '5' && cur) setRating(cur.key, p.rating[cur.key] === RATINGS[Number(k) - 1].id ? null : RATINGS[Number(k) - 1].id);
      else if (k === 'h' && cur) toggleHidden(cur.key);
      else if (k === 'a' && cur) setPinA(cur.key);
      else if (k === 'b') ab();
      else if (k === 'escape') onClose();
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  if (!open) return null;
  const fam = kind ? FAMILIES[kind] : {};
  const used = <T extends string>(pick: (it: CuratorItem) => T[] | T | undefined): T[] => [...new Set((shelf?.items ?? []).flatMap((it) => { const v = pick(it); return v === undefined ? [] : Array.isArray(v) ? v : [v]; }))];
  const families = used((it) => it.meta?.family);
  const styles = used((it) => it.meta?.styles);
  const moods = used((it) => it.meta?.moods);
  const uses = used((it) => it.meta?.uses);
  const chars = used((it) => it.meta?.character);
  const newCount = (shelf?.items ?? []).filter((x) => x.meta?.added === LIB_VOLUME).length;
  const hiddenCount = (shelf?.items ?? []).filter((x) => p.hidden.includes(x.key)).length;
  const set = (patch: Partial<Filters>) => setF({ ...f, ...patch });
  const chip = (on: boolean, label: string, onClick: () => void) => <button type="button" class={`cur-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onClick}>{label}</button>;
  const isBlind = cur && blind === cur.key;
  const playingCur = !!cur && curatorPlayer.playing && !!curatorPlayer.key?.startsWith(cur.key);
  const playingA = !!pinA && curatorPlayer.playing && !!curatorPlayer.key?.startsWith(pinA);

  return (
    <div class="cur-scrim" role="dialog" aria-modal="true" aria-label="素材館">
      <div class="cur">
        <header class="cur-head">
          <strong class="cur-title">素材館</strong>
          <nav class="cur-kinds" role="tablist" aria-label="素材種類">
            {all.map((s) => <button type="button" role="tab" aria-selected={s.kind === kind} class={`cur-kind${s.kind === kind ? ' is-on' : ''}`} onClick={() => { curatorPlayer.stop(); setKind(s.kind); setF(NO_FILTER); setFocus(null); setMode(null); setPinA(null); }} data-shelf={s.kind}>{KIND_NAMES[s.kind]}<small>{s.items.length}</small></button>)}
          </nav>
          <button type="button" class="cur-close" onClick={onClose} aria-label="關閉素材館"><Icon name="close" size={18} /></button>
        </header>

        <div class="cur-filters">
          <div class="cur-row">
            {chip(!f.family && !f.style && !f.mood && !f.use && !f.character && !f.onlyNew && !f.mark && !f.hidden, '全部', () => setF({ ...NO_FILTER, q: f.q }))}
            {newCount > 0 && chip(f.onlyNew, `只看新的 ${newCount}`, () => set({ onlyNew: !f.onlyNew }))}
            {chars.map((c) => chip(f.character === c, CHARACTER_NAMES[c], () => set({ character: f.character === c ? null : c })))}
            {chip(f.mark === 'love', '我的最愛', () => set({ mark: f.mark === 'love' ? null : 'love' }))}
            <button type="button" class={`cur-chip${more ? ' is-on' : ''}`} aria-expanded={more} onClick={() => setMore(!more)}><Icon name="sliders" size={14} />更多</button>
            <label class="cur-search"><Icon name="ear" size={14} /><input value={f.q} placeholder="名字或我的標籤" aria-label="搜尋" onInput={(e) => set({ q: (e.currentTarget as HTMLInputElement).value })} /></label>
          </div>
          {more && (
            <>
              {families.length > 1 && <div class="cur-row">{families.map((x) => chip(f.family === x, fam[x] ?? x, () => set({ family: f.family === x ? null : x })))}</div>}
              {uses.length > 0 && <div class="cur-row">{uses.map((x) => chip(f.use === x, USE_NAMES[x], () => set({ use: f.use === x ? null : x })))}</div>}
              {moods.length > 0 && <div class="cur-row">{moods.map((x) => chip(f.mood === x, MOOD_NAMES[x], () => set({ mood: f.mood === x ? null : x })))}</div>}
              {styles.length > 0 && <div class="cur-row">{styles.map((x) => chip(f.style === x, STYLE_NAMES[x], () => set({ style: f.style === x ? null : x })))}</div>}
              <div class="cur-row">
                {RATINGS.map((r) => chip(f.mark === r.id, r.name, () => set({ mark: f.mark === r.id ? null : r.id })))}
                {chip(f.hidden, `隱藏的 ${hiddenCount}`, () => set({ hidden: !f.hidden }))}
                {f.hidden && hiddenCount > 0 && <button type="button" class="cur-chip" onClick={() => kind && restoreAllHidden(kind)}>全部恢復</button>}
              </div>
            </>
          )}
        </div>

        <div class="cur-body">
          <ol class="cur-list" aria-label="素材">
            {items.map((it) => {
              const r = p.rating[it.key];
              const on = focus === it.key;
              return (
                <li>
                  <button type="button" class={`cur-item${on ? ' is-on' : ''}${curatorPlayer.key?.startsWith(it.key) ? ' is-playing' : ''}`} onClick={() => { setBlind(null); void play(it); }} data-item={it.key}>
                    {it.color && <i class="cur-dot" style={{ background: it.color }} />}
                    <span class="cur-item-name">{blind === it.key ? '？' : it.name}</span>
                    {it.meta?.added === LIB_VOLUME && <span class="cur-new">新</span>}
                    {r && <span class={`cur-mark cur-mark-${r}`}>{RATINGS.find((x) => x.id === r)!.name}</span>}
                    {pinA === it.key && <span class="cur-a">A</span>}
                  </button>
                </li>
              );
            })}
            {!items.length && <li class="cur-empty">{f.hidden ? '沒有隱藏的素材' : '沒有符合的素材'}</li>}
          </ol>

          <section class="cur-focus" aria-label="正在聽">
            <div class="cur-transport">
              <button type="button" class="cur-btn" onClick={() => step(-1)} aria-label="上一個"><Icon name="left" size={20} /></button>
              <button type="button" class={`cur-play${playingCur ? ' is-on' : ''}`} disabled={!cur} onClick={toggle} aria-label={playingCur ? '停止' : '播放'}><Icon name={playingCur ? 'stop' : 'play'} size={26} /></button>
              <button type="button" class="cur-btn" onClick={() => step(1)} aria-label="下一個"><Icon name="right" size={20} /></button>
              <button type="button" class="cur-chip" onClick={randomBlind} data-blind><Icon name="dice" size={14} />隨機盲聽</button>
              {chip(auto, '連續試聽', () => setAuto(!auto))}
            </div>
            {shelf && shelf.modes.length > 1 && (
              <div class="cur-row" role="radiogroup" aria-label="比較方式">
                {shelf.modes.map((m) => <button type="button" role="radio" aria-checked={curMode === m.id} class={`cur-chip${curMode === m.id ? ' is-on' : ''}`} onClick={() => { setMode(m.id); if (cur) void play(cur, m.id); }}>{m.name}</button>)}
              </div>
            )}
            {cur ? (
              <div class="cur-card">
                <div class="cur-card-head">
                  {cur.color && <i class="cur-swatch" style={{ background: cur.color }} />}
                  <h2>{isBlind ? '（盲聽中）' : cur.name}</h2>
                  {isBlind && <button type="button" class="cur-chip" onClick={() => setBlind(null)}>揭曉</button>}
                </div>
                {!isBlind && cur.hint && <p class="cur-hint">{cur.hint}</p>}
                {!isBlind && cur.meta && (
                  <p class="cur-tags">
                    {[FAMILIES[cur.kind]?.[cur.meta.family], ...cur.meta.uses.map((u) => USE_NAMES[u]), ...cur.meta.moods.map((m) => MOOD_NAMES[m]), ...cur.meta.styles.map((s) => STYLE_NAMES[s])].filter(Boolean).map((t) => <span>{t}</span>)}
                  </p>
                )}
                <div class="cur-row cur-marks" role="group" aria-label="我的標記">
                  {RATINGS.map((r, i) => <button type="button" class={`cur-chip cur-mark-btn${p.rating[cur.key] === r.id ? ` is-on cur-mark-${r.id}` : ''}`} aria-pressed={p.rating[cur.key] === r.id} onClick={() => setRating(cur.key, p.rating[cur.key] === r.id ? null : r.id)} title={`${r.name}（${i + 1}）`}>{r.name}</button>)}
                </div>
                <div class="cur-row">
                  <button type="button" class="cur-chip" onClick={() => toggleHidden(cur.key)}>{p.hidden.includes(cur.key) ? '恢復' : '不想再看到'}</button>
                  <button type="button" class={`cur-chip${pinA === cur.key ? ' is-on' : ''}`} onClick={() => setPinA(pinA === cur.key ? null : cur.key)}>{pinA === cur.key ? '已設為 A' : '設為 A'}</button>
                  {pinA && pinA !== cur.key && <button type="button" class={`cur-chip${playingA ? ' is-on' : ''}`} onClick={ab} data-ab>{playingA ? '正在聽 A，換聽 B' : '正在聽 B，換聽 A'}</button>}
                  {cur.use && <button type="button" class="cur-chip cur-use" onClick={() => { curatorPlayer.stop(); cur.use!(); onClose(); }}><Icon name="arrowIn" size={14} />用在作品裡</button>}
                </div>
                <TagEditor itemKey={cur.key} />
                {!isBlind && cur.detail && <details class="cur-detail"><summary>細節</summary><p>{cur.detail}</p></details>}
              </div>
            ) : <p class="cur-hint">點一個素材開始聽。空白鍵播放，左右鍵換下一個，1–5 做標記。</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

function TagEditor({ itemKey }: { itemKey: string }) {
  const tags = prefs().tags[itemKey] ?? [];
  const [text, setText] = useState('');
  return (
    <div class="cur-row cur-tagedit">
      {tags.map((t) => <button type="button" class="cur-chip is-on" onClick={() => setTags(itemKey, tags.filter((x) => x !== t))} title="移除這個標籤">{t}<Icon name="close" size={12} /></button>)}
      <input class="cur-taginput" value={text} placeholder="加自己的標籤" aria-label="加自己的標籤" maxLength={16}
        onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { setTags(itemKey, [...tags, text.trim()]); setText(''); } }} />
    </div>
  );
}
