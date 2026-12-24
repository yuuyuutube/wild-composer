/** The listening room: nine cards of one step under fixed conditions. Reads the library only; it never saves anything. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sound, type SoundStatus } from '../app/sound';
import { wavOf } from '../export/exports';
import { SCENES } from '../music/lib';
import { STEPS, type Mat, type SceneId, type Step } from '../music/types';
import type { Feel } from '../music/theory';
import { INKS } from '../scene/ink';
import { Icon, Torn, useFrame, useSound } from '../ui/bits';
import { cardsOf, conditionLine, hasFeels, SCENE_NAMES, soundOf, STEP_NAMES, wholeOf, type Sound } from './fixed';
import { baseName, exchangeOf, EXCHANGE, labSong, save } from './files';
import { draw, rangeOf, scoreOf, type Range, type Score } from './strip';

interface Place { scene: SceneId; step: Step; feel: Feel; whole: boolean }
const HOME: Place = { scene: 'bistro', step: 'comp', feel: 'swing', whole: false };
const readHash = (): Place => { const [s, k, x] = location.hash.slice(1).split('/'); return { scene: SCENES.find((q) => q === s) ?? HOME.scene, step: STEPS.find((q) => q === k) ?? HOME.step, feel: x === 'straight' ? 'straight' : 'swing', whole: x === 'whole' }; };
const hashOf = (p: Place) => `#${p.scene}/${p.step}${hasFeels(p.scene, p.step) && p.feel === 'straight' ? '/straight' : p.step === 'form' && p.whole ? '/whole' : ''}`;
const quiet = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

function Radios<T extends string>({ label, items, value, onPick, cls }: { label: string; items: Array<[T, string]>; value: T; onPick: (x: T) => void; cls?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const go = (i: number) => { const n = (i + items.length) % items.length; onPick(items[n][0]); (box.current?.children[n] as HTMLElement | undefined)?.focus(); };
  return (
    <div class={`radios ${cls ?? ''}`} role="radiogroup" aria-label={label} ref={box}>
      {items.map(([id, name], i) => (
        <button key={id} role="radio" aria-checked={id === value} tabIndex={id === value ? 0 : -1} data-v={id} onClick={() => onPick(id)}
          onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); go(i + d); } if (e.key === 'Home') { e.preventDefault(); go(0); } if (e.key === 'End') { e.preventDefault(); go(items.length - 1); } }}>{name}</button>
      ))}
    </div>
  );
}

const Dots = () => <span class="dots" aria-hidden="true"><i /><i /><i /></span>;

function Row(o: { mat: Mat; place: Place; score: Score; range: Range; longest: number; state: SoundStatus; busy: string | null; onHear: () => void; onTake: (what: 'wav' | 'data') => void }) {
  const { mat, place, state } = o, cv = useRef<HTMLCanvasElement>(null), head = useRef<HTMLSpanElement>(null), on = state === 'playing';
  const paint = (at: number | null) => { if (cv.current) draw(cv.current, o.score, { ...place, range: o.range, longest: o.longest, at, still: !!quiet?.matches }); };
  useEffect(() => { paint(null); const r = new ResizeObserver(() => { if (!sound.playing) paint(null); }); r.observe(cv.current!); return () => r.disconnect(); }, [o.score, o.range, o.longest, on]);
  useFrame(() => { const at = sound.position(); paint(at); if (head.current) head.current.style.transform = `translateX(${(at / o.longest) * (cv.current?.clientWidth ?? 0)}px)`; }, on);
  const x = EXCHANGE[place.step];
  return (
    <li class={`row ${state}`} data-id={mat.id}>
      <button class="hear" aria-pressed={state !== 'idle'} aria-label={`${state === 'idle' ? '試聽' : '停止'}「${mat.name}」。${mat.desc}`} onClick={o.onHear} />
      <span class="mark" aria-hidden="true">{state === 'loading' ? <Dots /> : <Icon name={on ? 'stop' : 'play'} size={24} />}</span>
      <span class="say"><b>{mat.name}</b><small>{state === 'loading' ? '準備中' : mat.desc}</small><code>{mat.id}</code></span>
      <span class="strip"><canvas ref={cv} aria-hidden="true" />{on && <span class="head" ref={head} />}</span>
      <span class="take">
        {(['wav', 'data'] as const).map((k) => { const mine = o.busy === `${mat.id}/${k}`; return (
          <button key={k} data-take={k} disabled={!!o.busy && !mine} aria-busy={mine} aria-label={`下載「${mat.name}」的 ${k === 'wav' ? 'WAV 音檔' : x.say}`} onClick={() => o.onTake(k)}>
            {mine ? <Dots /> : <Icon name="download" size={18} />}<span>{k === 'wav' ? 'WAV' : x.label}</span>
          </button>); })}
      </span>
    </li>
  );
}

export function Lab() {
  const [place, setPlace] = useState<Place>(readHash), [busy, setBusy] = useState<string | null>(null), [note, setNote] = useState('');
  const now = useSound(), { scene, step, feel, whole } = place, ink = INKS[scene];
  const go = (x: Partial<Place>) => { sound.stop(); setPlace((p) => { const n = { ...p, ...x }; history.replaceState(null, '', hashOf(n)); return n; }); };
  useEffect(() => { const f = () => { sound.stop(); setPlace(readHash()); }, off = () => sound.stop(); addEventListener('hashchange', f); addEventListener('pagehide', off); return () => { removeEventListener('hashchange', f); removeEventListener('pagehide', off); }; }, []);
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', ink.wash); }, [scene]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 3200); return () => clearTimeout(t); }, [note]);
  useEffect(() => { if (now.failed) setNote('聲音沒有打開，請再按一次。'); }, [now.failed]);

  const cards = cardsOf(scene, step, hasFeels(scene, step) ? feel : undefined);
  const heard = (id: string): Sound => (step === 'form' && whole ? wholeOf(scene, step, id) : soundOf(scene, step, id));
  const sheet = useMemo(() => { const scores = cards.map((m) => scoreOf(heard(m.id).music, step)); return { scores, range: rangeOf(scores), longest: Math.max(...scores.map((s) => s.len)) }; }, [scene, step, feel, whole]);

  const hear = (m: Mat) => {
    if (now.key === m.id && now.status !== 'idle') { sound.stop(); return; }
    const s = heard(m.id); void sound.play(m.id, () => labSong(s, step, m.id), { loop: s.loop });
  };
  const take = async (m: Mat, what: 'wav' | 'data') => {
    if (busy) return;
    setBusy(`${m.id}/${what}`);
    try {
      await new Promise((r) => setTimeout(r, 30));
      if (what === 'wav') { const f = await wavOf(labSong(heard(m.id), step, m.id), `${baseName(scene, step, m.id)}${step === 'form' && whole ? '・整首' : ''}.wav`); save(f.name, new Blob([f.bytes as BlobPart], { type: f.mime })); }
      else { const f = exchangeOf(scene, step, m.id); save(f.name, new Blob([f.text], { type: f.mime })); }
    } catch (e) { console.error(e); setNote('檔案沒有做出來，請再試一次。'); }
    setBusy(null);
  };
  const live = now.status === 'playing' ? cards.find((m) => m.id === now.key) : undefined;

  return (
    <main style={{ '--paper': ink.paper, '--ink': ink.ink, '--wash': ink.wash, '--accent': ink.accent, '--light': ink.light }}>
      <h1 class="sr">素材試聽室</h1>
      <header>
        <a class="back" href="./index.html" aria-label="回到 CLAUDE LITE"><Icon name="left" size={22} /></a>
        <Radios label="場景" cls="scenes" value={scene} items={SCENES.map((s) => [s, SCENE_NAMES[s]])} onPick={(s) => go({ scene: s })} />
        <Radios label="步驟" cls="steps" value={step} items={STEPS.map((s) => [s, STEP_NAMES[s]])} onPick={(s) => go({ step: s })} />
        <Torn />
      </header>
      <section aria-label={`${SCENE_NAMES[scene]}的${STEP_NAMES[step]}`}>
        <div class="terms">
          <p>{conditionLine(scene, step, feel)}</p>
          {hasFeels(scene, step) && <Radios label="拍子" value={feel} items={[['swing', '搖擺'], ['straight', '直拍']]} onPick={(f) => go({ feel: f })} />}
          {step === 'form' && <Radios label="試聽範圍" value={whole ? 'whole' : 'part'} items={[['part', '片段'], ['whole', '整首']]} onPick={(x) => go({ whole: x === 'whole' })} />}
        </div>
        <ul>
          {cards.map((m, i) => <Row key={`${m.id}${whole}`} mat={m} place={place} score={sheet.scores[i]} range={sheet.range} longest={sheet.longest} state={now.key === m.id ? now.status : 'idle'} busy={busy} onHear={() => hear(m)} onTake={(w) => void take(m, w)} />)}
        </ul>
      </section>
      <p class="sr" aria-live="polite">{live ? `正在播放「${live.name}」` : ''}</p>
      {note && <p class="toast" role="status">{note}</p>}
    </main>
  );
}
