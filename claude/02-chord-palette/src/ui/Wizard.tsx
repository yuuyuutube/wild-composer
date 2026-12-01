/** The guided-mode panel: one question, options you hear before choosing, back / reshuffle / skip / next, leave any time. */
import { Dialog, IconButton, TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { GrooveGlyph, TimbreGlyph } from '@core/ui/artGlyphs';
import { grooveById } from '@core/domain/grooves';
import { timbreById } from '@core/audio/patches';
import { download, palette, usePalette } from '../app/palette';
import { sendTo01 } from '../app/handoff';
import { ENTRIES, canNext, current, type WizardEntry } from '../wizard/session';
import type { Art, WizOption } from '../wizard/flow';
import { CategoryGlyph, ChordGlyph, PerfGlyph } from './glyphs';
import { isLight } from './Library';
import { RecipeStrip } from './bpGlyphs';

function ArtView({ art }: { art: Art }) {
  switch (art.kind) {
    case 'groove': {
      const g = art.preset ? grooveById(art.preset) : null;
      return g ? <GrooveGlyph preset={g} variant={0} /> : <svg width="72" height="30" viewBox="0 0 72 30" aria-hidden="true"><path d="M6 15h60" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3 5" opacity=".45" stroke-linecap="round" /></svg>;
    }
    case 'timbre': { const t = timbreById(art.timbre); return t ? <TimbreGlyph t={t} w={84} h={28} /> : null; }
    case 'perf': return <PerfGlyph perf={art.perf} w={84} h={30} />;
    case 'sketch': return <span class="wz-strip">{art.colors.map((c) => <i style={{ background: c }} />)}</span>;
    case 'recipe': return <span class="wz-recipe">{art.tag && <span class="rtag">{art.tag}</span>}<RecipeStrip cells={art.cells} length={art.length} /></span>;
    case 'blind': return <svg width="72" height="30" viewBox="0 0 72 30" aria-hidden="true">{Array.from({ length: art.n }, (_, i) => <circle cx={36 + (i - (art.n - 1) / 2) * 14} cy="15" r="5" fill="currentColor" opacity=".7" />)}</svg>;
    case 'entry': return <Icon name={art.icon} size={26} />;
    case 'chord': {
      const rest = !art.upper.length && art.bass === null;
      const ink = rest ? '#6E665C' : isLight(art.color) ? '#2B2722' : '#FBF8F2';
      return <span class="wz-chord" style={{ background: art.color }}><ChordGlyph upper={art.upper} bass={art.bass} w={40} h={40} color={ink} />{art.cat && <span class="wz-cat"><CategoryGlyph cat={art.cat} /></span>}</span>;
    }
    default: return null;
  }
}

function Card({ o, small }: { o: WizOption; small?: boolean }) {
  const s = palette;
  const picked = s.wizard?.picked === o.id;
  const name = o.name || (o.art.kind === 'timbre' ? timbreById(o.art.timbre)?.name ?? '' : '');
  return (
    <button type="button" class={`wz-card${picked ? ' is-picked' : ''}${small ? ' wz-card-small' : ''}`} aria-pressed={picked} onClick={() => void s.wizardPick(o.id)} data-option={o.id}>
      <ArtView art={o.art} />
      <span class="wz-text"><strong>{name}</strong>{o.hint && <small>{o.hint}</small>}</span>
      {picked && <span class="wz-check"><Icon name="ear" size={16} /></span>}
    </button>
  );
}

export function WizardPanel({ onImport }: { onImport: () => void }) {
  const s = usePalette();
  const w = s.wizard;
  if (!w) return null;
  const st = current(w);
  const opts = s.wizardOptions;
  const shortcuts = s.wizardShortcuts;
  const last = st.kind === 'done';
  return (
    <section class="wizard-02" aria-label="一步一步做">
      <div class="wz-head">
        <ol class="wz-dots" aria-label="進度">
          {w.steps.map((x, i) => <li class={i === w.index ? 'is-now' : i < w.index ? 'is-done' : ''} title={x.name} aria-current={i === w.index ? 'step' : undefined}><span class="sr-only">{x.name}</span></li>)}
        </ol>
        <span class="wz-step-name">{st.name}</span>
        <button type="button" class="wz-exit" onClick={() => s.wizardExit()}><Icon name="close" size={16} /><span>離開</span></button>
      </div>
      <h2 class="wz-q">{st.ask}</h2>

      {!last && (
        <>
          <div class="wz-cards">
            {opts.map((o) => <Card o={o} key={o.id} />)}
            {!opts.length && <p class="hint-line">{st.kind === 'shape' ? '先放幾格顏色，或跳過' : '這一步沒有可以選的'}</p>}
          </div>
          {st.kind === 'colour' && <p class="hint-line"><Icon name="library" size={16} />也可以在色票庫自己挑一張，按 <Icon name="arrowIn" size={14} /> 放進這一格</p>}
          {st.kind === 'shape' && <p class="hint-line"><Icon name="hand" size={16} />點色帶上別的格子，就換調那一格</p>}
          {st.kind === 'alchemy' && <LockRow />}
          {st.kind === 'breed' && !opts.length && <p class="hint-line">育種需要一組有聲音的和聲；可以跳過</p>}
          {shortcuts.length > 0 && (
            <div class="wz-short">
              <span class="mix-label">或一次放好剩下的</span>
              <div class="wz-cards wz-cards-small">{shortcuts.map((o) => <Card o={o} small key={o.id} />)}</div>
            </div>
          )}
          <div class="wz-foot">
            <button type="button" class="pill" disabled={w.index === 0} onClick={() => s.wizardBack()}><Icon name="left" size={16} />上一步</button>
            {st.pages > 1 && <button type="button" class="pill" onClick={() => s.wizardMore()}><Icon name="dice" size={16} />換一批</button>}
            <button type="button" class="pill" onClick={() => s.wizardSkip()}>跳過</button>
            <button type="button" class="pill pill-solid wz-next" disabled={!canNext(s, w)} onClick={() => s.wizardNext()}>下一步<Icon name="right" size={16} /></button>
          </div>
        </>
      )}

      {last && <Done onImport={onImport} />}
    </section>
  );
}

function Done({ onImport }: { onImport: () => void }) {
  const s = usePalette();
  void onImport;
  return (
    <div class="wz-done">
      <TextField class="wz-title" value={s.project.title} label="作品名稱" maxLength={80} onCommit={(v) => s.rename(v)} />
      <div class="wz-done-acts">
        <button type="button" class="big-act" onClick={async () => { const r = await s.exportWavFile('mix', s.grooveCfg.on, () => {}); download(r.name, r.blob); }}><Icon name="download" size={22} /><span>存成聲音檔</span></button>
        <button type="button" class="big-act" onClick={() => void sendTo01(s, 'free')} data-send01="free"><Icon name="arrowIn" size={22} /><span>帶去 01 畫旋律</span></button>
        <button type="button" class="big-act" onClick={() => void sendTo01(s, 'guide')} data-send01="guide"><Icon name="hand" size={22} /><span>帶去 01，一步步寫旋律</span></button>
        <button type="button" class="big-act" disabled={!s.regions.some((r) => r.upper.length)} onClick={() => void s.bp.collectWork('all', 'full', s.project.title)} data-done="collect"><Icon name="heart" size={22} /><span>收藏這組和聲</span></button>
        <button type="button" class="big-act" disabled={(s.versions?.list.length ?? 1) >= 3} onClick={() => void s.wizardAnotherVersion()}><Icon name="layers" size={22} /><span>同一段旋律，再做一個版本</span></button>
        <button type="button" class="big-act" onClick={() => void s.startWizard('blank')}><Icon name="plus" size={22} /><span>再做一首</span></button>
        <button type="button" class="big-act" onClick={() => s.wizardExit()}><Icon name="sliders" size={22} /><span>自己繼續改</span></button>
      </div>
    </div>
  );
}

/** Where the wizard starts. */
export function WizardStart({ open, onClose, onImport }: { open: boolean; onClose: () => void; onImport: () => void }) {
  const s = usePalette();
  const hasWork = s.regions.length > 0;
  const sv = s.savedWizard;
  const go = async (e: WizardEntry) => {
    onClose();
    if ((e === 'melody' || e === 'mymelody') && !s.hasMelody) { s.pendingWizard = true; s.pendingEntry = e; onImport(); return; }
    await s.startWizard(e);
  };
  const svName = sv ? ENTRIES.find((e) => e.id === sv.entry)?.name : null;
  return (
    <Dialog open={open} title="帶我一步步做" onClose={onClose} wide actions={<button type="button" class="pill" onClick={onClose}>取消</button>}>
      {sv && svName && (
        <button type="button" class="wz-entry wz-resume" onClick={() => { onClose(); s.resumeWizard(); }} data-resume>
          <Icon name="play" size={26} />
          <span><strong>繼續上次：{svName}</strong><small>從第 {sv.index + 1} 步接著做（作品是現在的樣子）</small></span>
        </button>
      )}
      <div class="wz-entries">
        {ENTRIES.filter((e) => e.id !== 'continue' || hasWork).map((e) => (
          <button type="button" class="wz-entry" disabled={!!e.pending} onClick={() => void go(e.id)} data-entry={e.id}>
            <Icon name={e.icon} size={26} />
            <span><strong>{e.name}</strong><small>{e.pending ?? ((e.id === 'melody' || e.id === 'mymelody') && s.hasMelody ? '用目前作品裡的旋律' : e.hint)}</small></span>
          </button>
        ))}
      </div>
      {hasWork && <p class="hint-line small">從旋律或底稿開始時，目前的和聲會留成另一個版本，不會被改掉。</p>}
    </Dialog>
  );
}

/** In 「鎖與改」: lock the strip you tapped so the changes go around it. */
function LockRow() {
  const s = usePalette();
  const r = s.selected;
  return (
    <p class="hint-line">
      <Icon name="pin" size={16} />
      {r && r.upper.length
        ? <><span>選了第 {Math.floor(r.start / 3840) + 1} 格</span><button type="button" class={`pill pill-sm${r.locked ? ' is-active' : ''}`} aria-pressed={!!r.locked} onClick={() => s.toggleLock()} data-lock>{r.locked ? '已鎖住' : '鎖住它'}</button></>
        : <span>點色帶上喜歡的一格，可以把它鎖住，改的時候它不會變</span>}
    </p>
  );
}

export function WizardButton({ onOpen }: { onOpen: () => void }) {
  return <IconButton icon="hand" label="帶我一步步做" onClick={onOpen} showLabel />;
}
