/**
 * Phase 1.2 「和聲底色」: pick a backing by ear (tap = hear it under your work,
 * nothing changes until 套用), bring one in from 02, mix it, and choose how much
 * the guide pulls new strokes. One collapsible panel; the canvas stays the stage.
 */
import { useRef, useState } from 'preact/hooks';
import { Dialog, Panel, Segmented, Slider, Switch } from './controls';
import { Icon } from './icons';
import { useStudio, type Studio } from './studio';
import { BACKINGS, type BackingCard } from '../harmony/backings';
import { STRENGTHS, type GuideStrength } from '../harmony/guide';
import { swatchById } from '../harmony/swatches';
import { fitInfo, suggestRoles, type Fit, type ImportRoles } from '../harmony/importBacking';
import type { PerfId } from '../harmony/performance';
import type { Project } from '../domain/types';
import { TICKS_PER_BAR } from '../domain/types';

const Q_COLOR: Record<string, string> = { maj: 'dawn', min: 'rain', maj7: 'photo', m7: 'letter', '7': 'question' };

/** The card's chords as a row of painted strips (inversions get a small foot). */
export function CardStrip({ card, w = 132, h = 18 }: { card: BackingCard; w?: number; h?: number }) {
  const n = card.chords.length;
  const cw = w / n;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" class="art">
      {card.chords.map((c, i) => (
        <g>
          <rect x={i * cw + 1} y="1" width={cw - 2} height={h - 2} rx="3" fill={swatchById(Q_COLOR[c.q])!.color} />
          {c.bass && <rect x={i * cw + 3} y={h - 5} width={cw - 6} height="2.4" rx="1.2" fill="#2B2722" opacity=".55" />}
        </g>
      ))}
    </svg>
  );
}

/** How strongly the guide pulls: dots drawn toward (or away from) three lines. */
function StrengthGlyph({ s }: { s: GuideStrength }) {
  const pull = s === 'strong' ? 1 : s === 'flow' ? 0.6 : s === 'wild' ? 0.25 : 0;
  const raw = [6, 13, 9, 16, 4, 11];
  const lines = [5, 11, 17];
  return (
    <svg width="40" height="22" viewBox="0 0 40 22" aria-hidden="true" class="art">
      {lines.map((y) => <path d={`M2 ${y}h36`} stroke="currentColor" stroke-width="1" opacity={pull ? 0.25 : 0.08} />)}
      {raw.map((y, i) => {
        const near = lines.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
        return <circle cx={5 + i * 6} cy={y + (near - y) * pull} r="2" fill="currentColor" />;
      })}
    </svg>
  );
}

const PERFS: Array<{ id: PerfId; name: string }> = [
  { id: 'held', name: '平塗' }, { id: 'rain', name: '雨落' }, { id: 'ripple', name: '漣漪' }, { id: 'swing', name: '搖擺' }, { id: 'breath', name: '呼吸' },
];

export function BackingPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<{ project: Project; warnings: string[] } | null>(null);
  const b = s.backing;
  const previewing = s.pending?.kind === 'backing' ? s.pending : null;
  const cfg = s.guideCfg;
  const readFile = async (f: File) => {
    const r = s.readImport(await f.arrayBuffer());
    if (!r.ok || !r.project) { s.say(`不能開啟：${r.errors.slice(0, 2).join('；')}`, 'error', 5200); return; }
    setImp({ project: r.project, warnings: r.warnings });
  };
  return (
    <Panel open={open} onClose={onClose} title="和聲底色" class="panel-backing" anchor="rail">
      <section>
        <div class="backing-grid">
          {BACKINGS.map((c) => {
            const on = b?.card === c.id && !previewing;
            const hearing = previewing?.label === `伴奏：${c.name}`;
            return (
              <button type="button" class={`backing-card${on ? ' is-on' : ''}${hearing ? ' is-active' : ''}`} aria-pressed={hearing} onClick={() => void s.previewBacking(c.id)} title={c.hint} data-backing={c.id}>
                <CardStrip card={c} />
                <span class="backing-name">{c.name}</span>
                <span class="backing-feel">{c.hint}</span>
                <span class="backing-len">{s.backingFit(c)}</span>
              </button>
            );
          })}
        </div>
        {previewing && (
          <div class="row-2">
            <button type="button" class="btn btn-ink" onClick={() => { const id = BACKINGS.find((c) => previewing.label === `伴奏：${c.name}`)?.id; if (id) s.applyBackingNow(id); }}><Icon name="check" size={16} /><span>套用</span></button>
            <button type="button" class="btn" onClick={() => s.cancelPending()}>取消</button>
          </div>
        )}
        <div class="row-2">
          <button type="button" class="pill" onClick={() => void s.randomBacking()}><Icon name="dice" size={16} /> 給我一組和聲</button>
          <button type="button" class="pill" onClick={() => fileRef.current?.click()}><Icon name="upload" size={16} /> 從 02 帶進來</button>
          {b && <button type="button" class="pill" onClick={() => s.removeBackingNow()}><Icon name="close" size={16} /> 只留鼓點</button>}
        </div>
        <input ref={fileRef} type="file" accept=".json,.wild.json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) void readFile(f); (e.currentTarget as HTMLInputElement).value = ''; }} />
      </section>

      {b && (
        <section>
          <h3>伴奏：{b.title}{b.source === 'import' ? '（帶進來的）' : ''}</h3>
          <div class="layer-row">
            <button type="button" class={`ibtn ibtn-sm${s.backingMuted() ? ' is-active' : ''}`} aria-pressed={s.backingMuted()} aria-label={s.backingMuted() ? '取消伴奏靜音' : '伴奏靜音'} title={s.backingMuted() ? '取消靜音' : '靜音'} onClick={() => s.toggleBackingMute()}><Icon name={s.backingMuted() ? 'mute' : 'volume'} size={18} /></button>
            <Slider label="伴奏音量" value={s.backingGain} min={0} max={1} step={0.01} onInput={(v) => s.setBackingGain(v, false)} onCommit={(v) => s.setBackingGain(v, true)} />
          </div>
          {s.backingPerf && (
            <Segmented<PerfId> label="伴奏怎麼彈" value={s.backingPerf} onChange={(v) => s.setBackingPerf(v)} options={PERFS.map((p) => ({ value: p.id, label: p.name }))} />
          )}
          <Switch checked={!b.unlocked} onChange={(v) => s.setBackingLocked(v)} label="鎖住伴奏" hint={b.unlocked ? '伴奏的音現在可以選取、修改' : '畫筆、選取和橡皮擦都不會碰到伴奏'} />
        </section>
      )}

      <section>
        <h3>導引</h3>
        <Switch checked={cfg.show} onChange={(v) => s.setGuide({ show: v })} label="顯示色帶" hint="畫布上淡淡標出和聲裡的音；只是提示，不會限制你" />
        <Segmented<GuideStrength> label="新筆畫跟著和聲的程度" class="seg-art seg-stack" value={cfg.strength} onChange={(v) => s.setGuideStrength(v)}
          options={STRENGTHS.map((x) => ({ value: x.id, label: x.name, hint: x.hint, art: <StrengthGlyph s={x.id} /> }))} />
        <p class="panel-note">{STRENGTHS.find((x) => x.id === cfg.strength)!.hint}。{s.project.assistance.mode === 'zero-gravity' ? '無重力模式下畫的音不會被吸附。' : ''}已經畫好的音不會被改。</p>
      </section>
      {imp && <BackingImport src={imp.project} warnings={imp.warnings} onDone={() => setImp(null)} />}
    </Panel>
  );
}

const FIT_TEXT: Record<Fit, (cur: number, src: number) => string> = {
  asis: (c, sr) => (c === sr ? '照原樣放進來' : `只放一次（${sr} 小節），後面沒有伴奏`),
  loop: (c) => `重複播放，填滿 ${c} 小節`,
  extend: (_c, sr) => `把畫布延長到 ${sr} 小節`,
  cut: (c) => `只放前 ${c} 小節`,
};

function BackingImport({ src, warnings, onDone }: { src: Project; warnings: string[]; onDone: () => void }) {
  const s: Studio = useStudio();
  const [roles, setRoles] = useState<ImportRoles>(() => suggestRoles(src));
  const info = fitInfo(s.project, src);
  const [fit, setFit] = useState<Fit>(info.options[0]);
  const hasMelody = s.project.notes.some((n) => !s.lockedTracks.has(n.trackId) && !(s.backing?.trackIds ?? []).includes(n.trackId));
  const role = (id: string): 'backing' | 'melody' | 'skip' => (roles.backing.includes(id) ? 'backing' : roles.melody.includes(id) ? 'melody' : 'skip');
  const setRole = (id: string, r: 'backing' | 'melody' | 'skip') => setRoles({ backing: [...roles.backing.filter((x) => x !== id), ...(r === 'backing' ? [id] : [])], melody: [...roles.melody.filter((x) => x !== id), ...(r === 'melody' ? [id] : [])] });
  const count = (id: string) => src.notes.filter((n) => n.trackId === id).length;
  return (
    <Dialog open title="帶進來的聲部" onClose={onDone} wide actions={<>
      <button type="button" class="pill" onClick={onDone}>取消</button>
      {hasMelody && <button type="button" class="pill" disabled={!roles.backing.length} onClick={async () => { if (await s.importBacking(src, roles, 'current', fit)) onDone(); }}>加入目前作品</button>}
      <button type="button" class="pill pill-solid btn-ink" disabled={!roles.backing.length && !roles.melody.length} onClick={async () => { await s.importBacking(src, roles, 'new'); onDone(); }}>建立新作品</button>
    </>}>
      <p>「{src.title}」：{src.tempoBpm} BPM，{Math.round((src.lengthTicks / TICKS_PER_BAR) * 100) / 100} 小節。請指定每個聲部要當伴奏（鎖住、跟著畫）還是旋律（可以編輯）。</p>
      <ul class="role-list">
        {src.tracks.map((t) => (
          <li>
            <span class="role-name">{t.name}<small>{count(t.id)} 個音</small></span>
            <Segmented<'backing' | 'melody' | 'skip'> label={`${t.name} 的角色`} value={role(t.id)} onChange={(v) => setRole(t.id, v)} options={[{ value: 'backing', label: '伴奏' }, { value: 'melody', label: '旋律' }, { value: 'skip', label: '不要' }]} />
          </li>
        ))}
      </ul>
      {hasMelody && (
        <>
          <p class="panel-note">{info.sameTempo ? '' : `速度不同：原檔 ${src.tempoBpm} BPM，目前作品 ${s.project.tempoBpm} BPM。加入目前作品時用目前的速度播放（拍點不變）。`}{info.sameLength ? '' : `長度不同：原檔 ${info.srcBars} 小節，目前作品 ${info.curBars} 小節。`}</p>
          {info.options.length > 1 && <Segmented<Fit> label="怎麼對齊" value={fit} onChange={setFit} options={info.options.map((f) => ({ value: f, label: FIT_TEXT[f](info.curBars, info.srcBars) }))} />}
          <p class="panel-note">目前作品裡的旋律一個音都不會改；原本的伴奏會被換掉（可以復原）。</p>
        </>
      )}
      {warnings.map((w) => <p class="panel-note warn">{w}</p>)}
    </Dialog>
  );
}
