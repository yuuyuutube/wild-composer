/**
 * The progression library: draw three, or browse forty. Every card plays on one
 * tap (looping, the work untouched); one cell plays one chord; 「用這組」 puts it
 * into the work (blank: at once; with music: a preview first).
 */
import { useState } from 'preact/hooks';
import { Dialog, Switch } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { usePalette } from '../app/palette';
import { recipeById, MOOD_NAMES, STYLE_NAMES, type Mood, type Style } from '../blueprint/recipes';
import { TENDENCY_NAMES, type DrawCard, type DrawMode } from '../blueprint/draw';
import type { Blueprint } from '../blueprint/blueprint';
import { PlayStop, RecipeStrip, type StripCell } from './bpGlyphs';

export const cellsOf = (bp: Blueprint): StripCell[] => bp.regions.map((r) => ({ start: r.start, dur: r.dur, color: r.swatch.color, upper: r.upper, bass: r.bass, label: r.sym }));

const MOODS = Object.keys(MOOD_NAMES) as Mood[];
const STYLES = Object.keys(STYLE_NAMES) as Style[];

export function Recipes() {
  const s = usePalette();
  const b = s.bp;
  const [feel, setFeel] = useState(false);
  const [moods, setMoods] = useState<Mood[]>([]);
  const [more, setMore] = useState(false);
  const f = b.filter;
  const list = b.list();
  const go = (mode: DrawMode) => { setFeel(false); void b.drawCards(mode, moods); };
  return (
    <section class="recipes" aria-label="和聲配方">
      <div class="draw-acts">
        <button type="button" class="big-act" onClick={() => go('random')} data-draw="random"><Icon name="dice" size={20} /><span>隨便給我三組</span></button>
        <button type="button" class={`big-act${feel ? ' is-on' : ''}`} onClick={() => setFeel(!feel)} aria-expanded={feel} data-draw="feeling"><Icon name="sparkle" size={20} /><span>我想要某種感覺</span></button>
        <button type="button" class="big-act" onClick={() => go('melody')} disabled={!s.hasMelody} data-draw="melody" title={s.hasMelody ? undefined : '先帶入一段旋律'}><Icon name="magnet" size={20} /><span>替我的旋律找</span></button>
        <button type="button" class="big-act" onClick={() => go('continue')} disabled={!s.regions.some((r) => r.upper.length)} data-draw="continue"><Icon name="arrowIn" size={20} /><span>接著目前的音樂</span></button>
      </div>
      {feel && (
        <div class="mood-pick" role="group" aria-label="感覺（可以選好幾個）">
          {MOODS.map((m) => <button type="button" class={`pill${moods.includes(m) ? ' is-active' : ''}`} aria-pressed={moods.includes(m)} onClick={() => setMoods(moods.includes(m) ? moods.filter((x) => x !== m) : [...moods, m])}>{MOOD_NAMES[m]}</button>)}
          <button type="button" class="pill pill-solid" disabled={!moods.length} onClick={() => go('feeling')}><Icon name="dice" size={16} />抽</button>
        </div>
      )}
      {b.draw && <DrawRound />}

      <div class="rfilter">
        <div class="opt-row opt-wrap" role="group" aria-label="感覺">
          <button type="button" class={`pill${!f.mood && !f.style && !f.length && !f.tension && !f.fav ? ' is-active' : ''}`} onClick={() => b.setFilter({ mood: null, style: null, length: null, tension: null, fav: false, q: '' })}>全部</button>
          {MOODS.map((m) => <button type="button" class={`pill${f.mood === m ? ' is-active' : ''}`} aria-pressed={f.mood === m} onClick={() => b.setFilter({ mood: f.mood === m ? null : m })}>{MOOD_NAMES[m]}</button>)}
          <button type="button" class={`pill${f.fav ? ' is-active' : ''}`} aria-pressed={f.fav} onClick={() => { void b.load(); b.setFilter({ fav: !f.fav }); }}><Icon name="heart" size={14} />收藏過</button>
          <button type="button" class={`pill${more ? ' is-active' : ''}`} aria-expanded={more} onClick={() => setMore(!more)}><Icon name="sliders" size={14} />更多</button>
        </div>
        {more && (
          <>
            <div class="opt-row opt-wrap" role="group" aria-label="風格">
              {STYLES.map((st) => <button type="button" class={`pill pill-sm${f.style === st ? ' is-active' : ''}`} aria-pressed={f.style === st} onClick={() => b.setFilter({ style: f.style === st ? null : st })}>{STYLE_NAMES[st]}</button>)}
            </div>
            <div class="opt-row opt-wrap" role="group" aria-label="長短與張力">
              <button type="button" class={`pill pill-sm${f.length === 'short' ? ' is-active' : ''}`} onClick={() => b.setFilter({ length: f.length === 'short' ? null : 'short' })}>短</button>
              <button type="button" class={`pill pill-sm${f.length === 'long' ? ' is-active' : ''}`} onClick={() => b.setFilter({ length: f.length === 'long' ? null : 'long' })}>長</button>
              {([1, 2, 3] as const).map((t) => <button type="button" class={`pill pill-sm${f.tension === t ? ' is-active' : ''}`} onClick={() => b.setFilter({ tension: f.tension === t ? null : t })}>{['平靜', '有點張力', '很緊'][t - 1]}</button>)}
            </div>
            <label class="lib-search">
              <Icon name="ear" size={16} />
              <input value={f.q} placeholder="用名字找" aria-label="用名字找配方" onInput={(e) => b.setFilter({ q: (e.currentTarget as HTMLInputElement).value })} />
            </label>
            <Switch checked={b.fixedCompare} onChange={(v) => b.setFixedCompare(v)} label="公平比較" hint={b.fixedCompare ? '用作品的速度和音色、平塗來聽' : '每組用自己的速度、音色和彈法'} />
          </>
        )}
      </div>

      <div class="rlist">
        {list.map((r) => <RecipeCard id={r.id} transpose={0} key={r.id} />)}
        {!list.length && <p class="lib-empty">沒有符合的配方</p>}
      </div>
    </section>
  );
}

function DrawRound() {
  const s = usePalette();
  const d = s.bp.draw!;
  return (
    <div class="draw-round" aria-label="抽到的三組">
      {d.note && <p class="hint-line small">{d.note}</p>}
      {d.cards.map((c) => <RecipeCard id={c.recipeId} transpose={c.transpose} card={c} key={c.key} />)}
      <div class="draw-foot">
        <button type="button" class="pill" disabled={!d.rounds.length} onClick={() => s.bp.previousRound()}><Icon name="undo" size={16} />上一輪</button>
        <button type="button" class="pill" onClick={() => s.bp.reroll()} data-reroll><Icon name="dice" size={16} />{d.kept.length ? '重抽其餘' : '再抽三組'}</button>
        <button type="button" class="pill" onClick={() => s.bp.closeDraw()} aria-label="收起"><Icon name="close" size={16} /></button>
      </div>
    </div>
  );
}

export function RecipeCard({ id, transpose, card }: { id: string; transpose: number; card?: DrawCard }) {
  const s = usePalette();
  const b = s.bp;
  const [open, setOpen] = useState(false);
  const r = recipeById(id)!;
  const bp = b.blueprint(id, transpose);
  const playing = b.isPlaying(id, transpose);
  const kept = card && b.draw?.kept.includes(card.key);
  const saved = b.isSaved(id, transpose);
  const theory = open || !!s.settings.showTheory;
  const sounding = s.auditioning?.startsWith(`rc:${id}:`) ? Number(s.auditioning.split(':')[2]) : null;
  return (
    <div class={`rcard${playing ? ' is-playing' : ''}${kept ? ' is-kept' : ''}`} data-recipe={id}>
      <div class="rcard-head">
        <button type="button" class="rplay" onClick={() => void b.play(id, transpose)} aria-label={playing ? `停止「${r.name}」` : `聽「${r.name}」`} aria-pressed={playing}><PlayStop on={playing} /></button>
        <span class="rname">{r.name}</span>
        {card?.tendency && <span class={`rtag rtag-${card.tendency}`}>{TENDENCY_NAMES[card.tendency]}</span>}
        <small class="rlen">{r.lengthTicks / 3840} 小節</small>
        {card && <button type="button" class={`rkeep${kept ? ' is-on' : ''}`} aria-pressed={!!kept} onClick={() => b.toggleKeep(card.key)} aria-label={kept ? '不保留這一張' : '保留這一張，重抽其餘'} title="保留這一張"><Icon name="pin" size={16} /></button>}
      </div>
      <RecipeStrip cells={cellsOf(bp)} length={bp.lengthTicks} onChord={(i) => void b.playChord(id, transpose, i)} sounding={sounding} showNames={theory} />
      {card?.reason && <small class="rwhy">{card.reason}</small>}
      {theory && <small class="rtheory">{bp.regions.map((x) => x.sym).join(' → ')}{transpose ? `（移 ${transpose}）` : ''} · {r.focus} · {r.tempo} BPM</small>}
      <div class="rcard-acts">
        {s.hasMelody && <button type="button" class="pill pill-sm" onClick={() => void b.withMelody(id, transpose)}><Icon name="ear" size={14} />和旋律一起聽</button>}
        <button type="button" class={`ibtn ibtn-sm${saved ? ' is-active' : ''}`} aria-label={saved ? '已收藏（再按一次存一個新版本）' : '收藏'} title={saved ? '已收藏' : '收藏'} onClick={() => void b.collectRecipe(id, transpose)}><Icon name="heart" size={16} /></button>
        <button type="button" class={`ibtn ibtn-sm${open ? ' is-active' : ''}`} aria-label="看和弦" aria-pressed={open} onClick={() => setOpen(!open)}><Icon name="chords" size={16} /></button>
        <button type="button" class="pill pill-solid pill-sm" onClick={() => void b.useRecipe(id, transpose)} data-use={id}><Icon name="arrowIn" size={14} />用這組</button>
      </div>
    </div>
  );
}

/** 「怎麼放進來？」 when the work already has harmony. Each answer is a preview first. */
export function ApplyAskDialog() {
  const s = usePalette();
  const a = s.bp.ask;
  if (!a) return null;
  const bars = a.bp.lengthTicks / 3840;
  return (
    <Dialog open title={`「${a.label}」要怎麼放進來？`} onClose={() => s.bp.cancelAsk()} actions={<button type="button" class="pill" onClick={() => s.bp.cancelAsk()}>取消</button>}>
      <div class="ask-opts">
        <button type="button" class="big-act export-card" disabled={(s.versions?.list.length ?? 1) >= 3} onClick={() => void s.bp.applyAs('version')} data-apply="version"><Icon name="layers" size={20} /><span><strong>做成新版本</strong><small>{(s.versions?.list.length ?? 1) >= 3 ? '已經有三個版本了' : '原本的和聲留著，可以隨時切回去比較'}</small></span></button>
        <button type="button" class="big-act export-card" onClick={() => void s.bp.applyAs('replace')} data-apply="replace"><Icon name="wash" size={20} /><span><strong>換掉整段和聲</strong><small>旋律不變；鎖住的格子留著</small></span></button>
        <button type="button" class="big-act export-card" onClick={() => void s.bp.applyAs('append')} data-apply="append"><Icon name="extend" size={20} /><span><strong>接在後面</strong><small>放在最後一格之後，作品需要時加長 {bars} 小節</small></span></button>
        <button type="button" class="big-act export-card" disabled={!s.target} onClick={() => void s.bp.applyAs('selection')} data-apply="selection"><Icon name="arrowIn" size={20} /><span><strong>只放進選取的格子</strong><small>{s.target ? '從這一格開始，放到選取的範圍為止' : '先在色帶上選一格'}</small></span></button>
        <button type="button" class="big-act export-card" onClick={() => void s.bp.applyAs('new')} data-apply="new"><Icon name="plus" size={20} /><span><strong>開成新作品</strong><small>目前的作品留在「作品」裡</small></span></button>
      </div>
      <p class="hint-line small">每一種都會先讓你聽，按「採用」才會改。</p>
    </Dialog>
  );
}
