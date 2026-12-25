import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { randomSeed } from '@core/domain/rng';
import { sound } from '../app/sound';
import { View, type PanelRect } from '../app/view';
import { ACTORS, type Actor } from '../scene/stage';
import { INKS } from '../scene/ink';
import { SCENES, SCENE_NAMES, matOf } from '../music/lib';
import { STEPS, type SceneId, type Step } from '../music/types';
import { branch, choose, complete, disturbs, keep, loops, MAX_KEPT, newPiece, nextStep, openDeck, preview, quick, redraw, songOf, type Deck, type Piece, type Preview } from '../state/piece';
import { listPieces, savePiece } from '../storage/db';
import { isShare, linkOf } from '../share/link';
import { visit, type Visit } from '../share/visit';
import { Icon, Torn, useSound } from './bits';
import { Card, KeptSlip } from './Card';
import { Done } from './Done';
import { StepMark } from './art';
import { BrokenLink, ExportDialog, LaterDialog, LinkDialog, WorksDialog } from './Dialogs';
import { Guide, guideSeen } from './Guide';

export const STEP_NAMES: Record<Step, string> = { comp: '伴奏', rhythm: '節奏', melody: '主旋律', second: '第二段旋律', form: '整首安排', ending: '結尾' };
const STEP_SAYS: Record<Step, string> = { comp: '和弦與低音，整首都會用到。', rhythm: '鼓的打法，配合你選的伴奏。', melody: '最先聽到的主題。', second: '接在主旋律後面的另一段。', form: '每一段由誰演奏、樂器多或少。', ending: '最後四小節怎麼結束。' };
const PLAYS: Record<Step, Actor[]> = { comp: ['cat', 'bear'], rhythm: ['tanuki'], melody: ['heron'], second: ['frog'], form: [], ending: [] };
type Screen = 'home' | 'scenes' | 'step' | 'done';
type Saved = 'none' | 'saving' | 'ok' | 'bad';

const param = new URLSearchParams(location.search).get('seed');
let given = param ? Number(param) >>> 0 : 0;
const seedNow = () => (given ? given++ : randomSeed());

/** The picked card must be on the table when you come back to a step. */
function tableFor(p: Piece, step: Step): Deck {
  const d = p.decks[step] ?? openDeck(p, step), id = p.picks[step];
  if (!id || d.shown.includes(id) || d.kept.some((k) => k.id === id)) return d;
  return { ...d, shown: [id, ...d.shown.filter((x) => x !== id).slice(0, 2)] };
}

export function App({ first }: { first: Visit | null }) {
  const [screen, setScreen] = useState<Screen>(first?.piece ? 'done' : 'home');
  const [mode, setMode] = useState<'steps' | 'quick'>('steps');
  const [hover, setHover] = useState<SceneId | null>(null);
  const [piece, setPiece] = useState<Piece | null>(first?.piece ?? null);
  // a piece that came with a link stays off the shelf until you take it
  const [guest, setGuest] = useState<{ id: string; hash: string } | null>(first?.piece && !first.mine ? { id: first.piece.id, hash: location.hash } : null);
  const visiting = !!piece && piece.id === guest?.id;
  const [step, setStep] = useState<Step>('comp');
  const [sel, setSel] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved>(first?.mine ? 'ok' : 'none');
  const [works, setWorks] = useState<Piece[]>([]);
  const [dialog, setDialog] = useState<null | 'works' | 'export' | { later: string } | { link: string } | { broken: 'broken' | 'newer' }>(first?.why ? { broken: first.why } : null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [invited, setInvited] = useState(guideSeen());
  const [wholeForm, setWholeForm] = useState(false);
  const snd = useSound();
  const canvas = useRef<HTMLCanvasElement>(null), sheet = useRef<HTMLElement>(null), panels = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const scene: SceneId = piece?.scene ?? 'bistro';
  const inks = INKS[scene];

  // ── saving ──
  const refresh = useCallback(() => listPieces().then(setWorks).catch(() => setSaved('bad')), []);
  useEffect(() => { void refresh(); }, []);
  const queue = useRef<{ p: Piece | null; busy: boolean }>({ p: null, busy: false });
  const store = useCallback((p: Piece) => {
    const q = queue.current; q.p = p; setSaved('saving');
    if (q.busy) return;
    q.busy = true;
    void (async () => { try { while (q.p) { const x = q.p; q.p = null; await savePiece(x); } setSaved('ok'); } catch { setSaved('bad'); } finally { q.busy = false; void refresh(); } })();
  }, [refresh]);
  const put = useCallback((p: Piece, keepIt = true) => { setPiece(p); if (keepIt && p.id !== guest?.id && Object.keys(p.picks).length) store(p); }, [store, guest]);
  const say = (t: string) => { setNote(t); };
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4200); return () => clearTimeout(t); }, [note]);
  useEffect(() => { if (snd.failed) say('瀏覽器沒有放行聲音，再按一次試聽。'); }, [snd.failed]);

  // ── the picture ──
  useEffect(() => { const v = new View(canvas.current!); view.current = v; (window as unknown as { __view: View }).__view = v; v.start(); return () => v.stop(); }, []);
  const doneCount = piece ? STEPS.filter((s) => piece.picks[s]).length : 0;
  const table = piece ? tableFor(piece, step) : null;
  useEffect(() => {
    const v = view.current; if (!v) return;
    const on = new Set<Actor>();
    if (screen === 'home' || screen === 'scenes' || screen === 'done') ACTORS.forEach((a) => on.add(a));
    else if (piece) { STEPS.forEach((s) => { if (piece.picks[s] || (s === step && sel)) PLAYS[s].forEach((a) => on.add(a)); }); }
    const endFrom = snd.key === 'whole' ? 28 * 3840 : snd.key?.startsWith('card:ending') ? 2 * 3840 : snd.key === 'form-whole' ? 28 * 3840 : null;
    v.want = { ...v.want, open: screen === 'scenes' ? null : scene, hover, on: [...on], steps: screen === 'home' ? 5 : screen === 'done' ? 6 : doneCount, whole: screen === 'done', endFrom };
  }, [screen, scene, hover, piece, step, sel, snd.key, snd.ended, doneCount]);
  useEffect(() => {
    const fit = () => { const v = view.current, c = canvas.current; if (!v || !c) return; const el = sheet.current, phone = innerWidth < 700; /* its height, not its place: it is still rising when this runs */ const s = el && { top: innerHeight - el.offsetHeight }; const h = s && phone && screen !== 'scenes' ? s.top + 16 : innerHeight; c.style.height = `${Math.round(h)}px`; v.want = { ...v.want, top: phone ? 48 : 60, bottom: phone && s && screen !== 'scenes' ? 18 : s && screen !== 'home' ? Math.max(0, innerHeight - s.top) : screen === 'home' ? 150 : 0 }; };
    fit(); const ro = new ResizeObserver(fit); if (sheet.current) ro.observe(sheet.current); addEventListener('resize', fit); return () => { ro.disconnect(); removeEventListener('resize', fit); };
  }, [screen, step, piece?.id]);
  useEffect(() => { view.current?.settle(); }, []);
  useEffect(() => {
    const v = view.current; if (!v) return;
    v.onPanels = screen !== 'scenes' ? null : (r: Record<SceneId, PanelRect>) => { const el = panels.current; if (!el) return; SCENES.forEach((id, i) => { const b = el.children[i] as HTMLElement | undefined; if (b) { const q = r[id]; b.style.left = `${q.x}px`; b.style.top = `${q.y}px`; b.style.width = `${q.w}px`; b.style.height = `${q.h}px`; } }); };
  }, [screen]);

  // ── moving between screens ──
  const go = (s: Screen, at?: Step) => { sound.stop(); setSel(null); setWholeForm(false); setHover(null); setScreen(s); if (at) setStep(at); };
  const openStep = (p: Piece, s: Step) => { go('step', s); setSel(p.picks[s] ?? null); };
  const enter = (id: SceneId) => {
    if (busy) return;
    if (mode === 'steps') { const p = newPiece(id, seedNow()); p.title = nameNew(id, works); setPiece(p); setSaved('none'); openStep(p, 'comp'); return; }
    setBusy(true);
    setTimeout(() => { const p = quick(id, seedNow()); p.title = nameNew(id, works); put(p); setBusy(false); go('done'); }, 30);
  };
  const open = (p: Piece) => { setDialog(null); setPiece(p); setSaved('ok'); if (complete(p) && p.music) go('done'); else openStep(p, nextStep(p) ?? 'comp'); };
  const back = useCallback(() => {
    if (dialog) { setDialog(null); return true; }
    if (screen === 'scenes') { go('home'); return true; }
    if (screen === 'done') { go('home'); return true; }
    if (screen === 'step' && piece) { const i = STEPS.indexOf(step); if (i > 0) openStep(piece, STEPS[i - 1]); else go(Object.keys(piece.picks).length ? 'home' : 'scenes'); return true; }
    return false;
  }, [screen, step, piece, dialog]);
  const backRef = useRef(back); backRef.current = back;
  useEffect(() => { const here = location.href; history.replaceState({ l: 0 }, '', location.pathname + location.search); history.pushState({ l: 1 }, '', here); const f = () => { if (backRef.current()) history.pushState({ l: 1 }, ''); }; addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);

  // ── links ──
  const arrive = (v: Visit, hash: string) => {
    if (!v.piece) { setDialog({ broken: v.why! }); return; }
    setDialog(null); setGuide(false); setPiece(v.piece); setGuest(v.mine ? null : { id: v.piece.id, hash }); setSaved(v.mine ? 'ok' : 'none'); go('done');
  };
  const arriveRef = useRef(arrive); arriveRef.current = arrive;
  // a second link opened in the same tab only changes the part behind the #
  useEffect(() => { const f = (e: HashChangeEvent) => { const h = new URL(e.newURL).hash; if (isShare(h)) void visit(h).then((v) => arriveRef.current(v, h)); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  // the address belongs to the shared piece only while you are with it
  const address = visiting && screen !== 'home' && screen !== 'scenes' ? guest!.hash : '';
  useEffect(() => { if (location.hash !== address && (address || isShare(location.hash))) history.replaceState(history.state, '', location.pathname + location.search + address); }, [address, piece?.id, dialog]);
  const take = () => { if (!piece) return; setGuest(null); store({ ...piece, updatedAt: Date.now() }); say('收進作品了。'); };
  const share = async (link: string) => {
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.share) { try { await navigator.share({ title: piece?.title, url: link }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(link); say('連結複製好了。'); } catch { setDialog({ link }); }
  };

  // ── one step ──
  const ids = table ? [...new Set([...table.shown, ...table.kept.map((k) => k.id)])] : [];
  const basis = piece ? [piece.id, piece.seed, ...STEPS.slice(0, STEPS.indexOf(step)).map((s) => piece.picks[s])].join() : '';
  const cache = useRef(new Map<string, Preview>());
  const pv = (id: string): Preview => { const k = `${basis}|${step}|${id}`; let x = cache.current.get(k); if (!x) { const kept = table?.kept.find((q) => q.id === id); x = preview(piece!, step, id); if (kept) x = { ...x, music: kept.music }; if (cache.current.size > 60) cache.current.clear(); cache.current.set(k, x); } return x; };
  const cards = useMemo(() => (piece && screen === 'step' ? ids.map((id) => ({ id, mat: matOf(piece.scene, step, id), pv: step === 'form' ? null : pv(id) })) : []), [basis, step, screen, ids.join()]);
  const listen = (id: string, toggle = true) => {
    if (!piece) return;
    const key = `card:${step}:${id}`;
    if (toggle && snd.key === key && snd.status !== 'idle' && sel === id) { sound.stop(); return; }
    setSel(id); setWholeForm(false);
    void sound.play(key, () => { const x = pv(id); return songOf({ ...piece, bpm: x.bpm, key: x.key }, x.music); }, { loop: loops(step) });
  };
  const listenWhole = (id: string) => {
    if (!piece) return;
    if (snd.key === 'form-whole' && snd.status !== 'idle') { sound.stop(); setWholeForm(false); return; }
    setWholeForm(true);
    void sound.play('form-whole', () => { const p = choose({ ...piece, picks: { ...piece.picks, form: undefined, ending: undefined } }, 'form', id); const end = matOf(piece.scene, 'ending', piece.picks.ending ?? openDeck(piece, 'ending').shown[0]).id; const q = choose(p, 'ending', end); return songOf(q, q.music!); });
  };
  const deal = () => { if (!piece || !table) return; sound.stop(); const d = redraw(piece, step, table); setSel(null); put({ ...piece, decks: { ...piece.decks, [step]: d } }); };
  const dice = () => { if (!table) return; const o = table.shown.filter((x) => x !== sel); listen(o[Math.floor(Math.random() * o.length)], false); };
  const pin = (id: string) => { if (!piece || !table) return; if (!table.kept.some((k) => k.id === id) && table.kept.length >= MAX_KEPT) { say(`最多保留 ${MAX_KEPT} 張。`); return; } put({ ...piece, decks: { ...piece.decks, [step]: keep(piece, step, table, id) } }); };
  const settle = (id: string, later: 'keep' | 'clear') => {
    if (!piece || !table) return;
    setDialog(null);
    const was = complete(piece) && !!piece.music, same = piece.picks[step] === id;
    // a finished piece stays as it is; the change goes into a new version
    const base = was && !same ? branch(piece, nextTitle(piece.title, works)) : piece;
    let p = choose({ ...base, decks: { ...base.decks, [step]: table } }, step, id, later);
    if (!p.decks[step]) p = { ...p, decks: { ...p.decks, [step]: table } };
    put(p);
    if (was && !same) say(visiting ? `改成「${p.title}」，存在你的作品裡。` : `原本的作品保留著，這次改成「${p.title}」。`);
    const nx = nextStep(p);
    if (!nx && p.music) { if (same && step !== 'ending') openStep(p, STEPS[STEPS.indexOf(step) + 1]); else go('done'); } else openStep(p, same ? STEPS[STEPS.indexOf(step) + 1] ?? nx! : nx!);
  };
  const confirm = () => { if (!piece || !sel) return; if (disturbs(piece, step, sel)) { sound.stop(); setDialog({ later: sel }); } else settle(sel, 'clear'); };

  const draft = works.find((w) => !complete(w));
  const steps = (
    <nav class="path" aria-label="步驟" data-guide="path">
      {STEPS.map((s, i) => { const has = !!piece?.picks[s], here = screen === 'step' && s === step, can = has || (i > 0 && !!piece?.picks[STEPS[i - 1]]) || i === 0; return <button key={s} class={`${has ? 'has' : ''}${here ? ' here' : ''}`} disabled={!can} aria-current={here ? 'step' : undefined} aria-label={`${STEP_NAMES[s]}${has ? '，已選擇' : ''}`} title={STEP_NAMES[s]} onClick={() => piece && openStep(piece, s)}><StepMark step={s} /></button>; })}
    </nav>
  );
  return (
    <main class={`app s-${screen}`} style={{ '--paper': inks.paper, '--ink': inks.ink, '--hot': inks.accent, '--wash': inks.wash, '--wash2': inks.wash2, '--light': inks.light }} data-scene={scene} data-saved={saved}>
      <canvas ref={canvas} class="scene" role="img" aria-label={`${SCENE_NAMES[scene]}，五位動物樂手`} />
      <header class="bar">
        {screen !== 'home' ? <button class="round" aria-label="回首頁" title="首頁" onClick={() => go('home')}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"><path d="M4 11.500 12 5l8 6.500M6.500 10v9h11v-9M10.500 19v-5h3v5" /></svg></button> : <span />}
        {(screen === 'step' || screen === 'done') && steps}
        <span class="end">
          {(screen === 'step' || screen === 'done') && saved !== 'none' && <span class={`saved ${saved}`} role="status">{saved === 'saving' ? '儲存中' : saved === 'ok' ? '已儲存' : '儲存失敗'}</span>}
          {saved === 'bad' && piece && <button class="line" onClick={() => store(piece)}>再存一次</button>}
          <button class="round" aria-label="導覽" title="導覽" onClick={() => { sound.stop(); setInvited(true); setGuide(true); }}><Icon name="compass" /></button>
          <button class="round" aria-label="作品" title="作品" data-guide="works" onClick={() => { sound.stop(); void refresh(); setDialog('works'); }}><Icon name="folder" /></button>
        </span>
      </header>

      {screen === 'home' && (
        <div class="gate" ref={sheet as never}>
          <Torn />
          <button class="main big" onClick={() => { setMode('steps'); go('scenes'); }}>開始創作</button>
          <button class="line big" onClick={() => { setMode('quick'); go('scenes'); }}>隨機產生一首</button>
          {draft && <button class="text" onClick={() => open(draft)}>繼續上次的作品</button>}
          {!invited && <span class="invite"><button class="text" onClick={() => { setInvited(true); setGuide(true); }}>先看看能做什麼</button><button class="round small" aria-label="不用了" onClick={() => { setInvited(true); localStorage.setItem('claude-lite-2:guide', 'no'); }}><Icon name="close" size={16} /></button></span>}
        </div>
      )}
      {screen === 'scenes' && (
        <>
          <h1 class="ask">選擇場景</h1>
          <div class="panels" ref={panels} role="group" aria-label="選擇場景">
            {SCENES.map((id) => <button key={id} disabled={busy} onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(id)} onBlur={() => setHover(null)} onClick={() => enter(id)}><span style={{ '--hot': INKS[id].accent }}>{SCENE_NAMES[id]}</span></button>)}
          </div>
          {busy && <p class="busy" role="status">準備中</p>}
        </>
      )}
      {screen === 'step' && piece && table && (
        <section class="sheet" ref={sheet as never} aria-label={`選擇${STEP_NAMES[step]}`}>
          <Torn />
          <div class="say"><h1>選擇{STEP_NAMES[step]}</h1><p>{STEP_SAYS[step]}</p></div>
          <div class="cards" role="radiogroup" aria-label={`${STEP_NAMES[step]}候選`} data-guide="cards" key={`${basis}|${step}|${table.draws}`}>
            {table.shown.map((id, i) => { const c = cards.find((x) => x.id === id); return c && <Card key={id} n={i} step={step} mat={c.mat} pv={c.pv} plan={() => pv(id)} checked={sel === id} adopted={piece.picks[step] === id} kept={table.kept.some((k) => k.id === id)} state={snd.key === `card:${step}:${id}` ? snd.status : 'idle'} focusable={sel ? sel === id || (!table.shown.includes(sel) && i === 0) : i === 0} onPlay={() => listen(id)} onKeep={() => pin(id)} onMove={(d) => { const j = (i + d + table.shown.length) % table.shown.length; listen(table.shown[j], false); (document.querySelectorAll('.cards .pick')[j] as HTMLElement | undefined)?.focus(); }} />; })}
          </div>
          <div class="tray" aria-label="保留的候選" data-empty={!table.kept.length}>
            {table.kept.map((k) => { const c = cards.find((x) => x.id === k.id); return c && <KeptSlip key={k.id} step={step} mat={c.mat} pv={c.pv} on={sel === k.id} state={snd.key === `card:${step}:${k.id}` ? snd.status : 'idle'} onPlay={() => listen(k.id)} onDrop={() => pin(k.id)} />; })}
          </div>
          <div class="acts">
            <button class="line prev" onClick={() => back()}><Icon name="left" size={18} />上一步</button>
            <span class="mid" data-guide="redraw">
              <button class="line" onClick={deal}><Icon name="loop" size={18} />重新抽選</button>
              <button class="line" onClick={dice}><Icon name="dice" size={18} />隨機選一個</button>
              {step === 'form' && sel && <button class="line" onClick={() => listenWhole(sel)}><Icon name={snd.key === 'form-whole' && snd.status !== 'idle' ? 'stop' : 'play'} size={18} />{wholeForm && snd.status === 'loading' ? '準備中' : snd.key === 'form-whole' && snd.status === 'playing' ? '停止播放' : '播放整首'}</button>}
            </span>
            <button class="main" disabled={!sel} onClick={confirm}>選擇並繼續</button>
          </div>
        </section>
      )}
      {screen === 'done' && piece?.music && <Done key={piece.id} sheet={sheet as never} piece={piece} names={STEP_NAMES} visiting={visiting} onTake={take} onShare={share} link={() => linkOf(piece, location.href)} onTitle={(t) => put({ ...piece, title: t, updatedAt: Date.now() })} onStep={(s) => openStep(piece, s)} onExport={() => { sound.stop(); setDialog('export'); }} />}

      {dialog === 'works' && <WorksDialog works={works} current={piece?.id} onOpen={open} onClose={() => setDialog(null)} onChange={refresh} say={say} onGone={(id) => { if (piece?.id === id) { setPiece(null); go('home'); } }} />}
      {dialog === 'export' && piece && <ExportDialog piece={piece} onClose={() => setDialog(null)} say={say} />}
      {dialog && typeof dialog === 'object' && 'link' in dialog && <LinkDialog link={dialog.link} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && 'broken' in dialog && <BrokenLink why={dialog.broken} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && 'later' in dialog && piece && <LaterDialog visiting={visiting} step={step} names={STEP_NAMES} piece={piece} id={dialog.later} onKeep={() => settle(dialog.later, 'keep')} onClear={() => settle(dialog.later, 'clear')} onClose={() => setDialog(null)} />}
      {guide && <Guide onClose={() => setGuide(false)} screen={screen} toStep={() => { if (screen === 'step') return; const p = newPiece('bistro', 11); p.title = nameNew('bistro', works); setPiece(p); openStep(p, 'comp'); }} />}
      <p class={`note${note ? ' on' : ''}`} role="status" aria-live="polite">{note}</p>
    </main>
  );
}

function nameNew(id: SceneId, works: Piece[]): string { const used = new Set(works.map((w) => w.title)); for (let i = 1; ; i++) { const t = `${SCENE_NAMES[id]} ${i}`; if (!used.has(t)) return t; } }
function nextTitle(t: string, works: Piece[]): string { const used = new Set(works.map((w) => w.title)), base = (t || '未命名').replace(/（改 \d+）$/, ''); for (let i = 1; ; i++) { const x = `${base}（改 ${i}）`; if (!used.has(x)) return x; } }
