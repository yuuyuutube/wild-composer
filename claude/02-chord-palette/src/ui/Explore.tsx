/** P1 panels: surprise cards and parallel worlds (drawer), breeding and the journey (center). */
import { useEffect, useState } from 'preact/hooks';
import { Switch, TextField } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { usePalette } from '../app/palette';
import { sendTo01 } from '../app/handoff';
import { WORLDS, worldById } from '../blueprint/worlds';
import { describeMix, mixOf, WORLD_PARTS } from '../blueprint/worldmix';
import { CARDS } from '../blueprint/surprise';
import { DRAFTS, ENDING_NAMES, IMAGES, JUNCTION_NAMES, journeyLength, sectionLength, type Ending, type Junction } from '../blueprint/journey';
import { recipeById } from '../blueprint/recipes';
import type { BreedNode } from '../blueprint/breed';
import { cellsOf } from './Recipes';
import { PlayStop, RecipeStrip } from './bpGlyphs';

const BAR = 3840;

// ── drawer: surprise ──
export function SurpriseSection() {
  const s = usePalette();
  const x = s.ex.surprise;
  const has = s.regions.some((r) => r.upper.length);
  const r = x?.result;
  return (
    <div class="drawer-sec" aria-label="驚喜卡">
      <h3 class="sec-title"><Icon name="sparkle" size={18} />驚喜卡</h3>
      {!has && <p class="hint-line small">先放一組和聲，驚喜卡會在它上面做實驗</p>}
      {has && !x && <button type="button" class="wide-act" onClick={() => void s.ex.drawSurprise()} data-surprise="draw"><Icon name="dice" size={18} /><span>抽一張</span></button>}
      {x && r && (
        <div class={`scard${r.project ? '' : ' is-off'}`} data-card={r.card.id}>
          <div class="scard-head">
            <strong>{r.card.name}</strong>
            <button type="button" class={`rkeep${x.lockCard ? ' is-on' : ''}`} aria-pressed={x.lockCard} onClick={() => s.ex.toggleCardLock()} aria-label={x.lockCard ? '不鎖這張卡' : '鎖住這張卡（再抽只換做法）'} title="鎖住這張卡"><Icon name="pin" size={16} /></button>
          </div>
          <small>{r.note ?? r.card.hint}</small>
          {r.project && r.cells.length > 1 && (
            <div class="opt-row opt-wrap">
              <span class="mix-label">只要其中一格</span>
              {r.cells.map((c) => <button type="button" class="pill pill-sm" onClick={() => s.ex.acceptSurpriseCell(c)}>第 {Math.floor(c.start / BAR) + 1} 格</button>)}
            </div>
          )}
          <div class="alc-foot">
            <button type="button" class="pill" onClick={() => void s.ex.drawSurprise()}><Icon name="dice" size={16} />{x.lockCard ? '換個做法' : '換一張'}</button>
            <button type="button" class="pill" onClick={() => s.ex.closeSurprise()} aria-label="收起"><Icon name="close" size={16} /></button>
            <button type="button" class="pill pill-solid" disabled={!r.project || s.candidate?.kind !== 'surprise'} onClick={() => s.acceptCandidate()} data-accept-surprise><Icon name="check" size={16} />採用</button>
          </div>
        </div>
      )}
      {has && (
        <div class="opt-row opt-wrap" role="group" aria-label="直接選一張">
          {CARDS.map((c) => <button type="button" class={`pill pill-sm${r?.card.id === c.id ? ' is-active' : ''}`} title={c.hint} onClick={() => void s.ex.tryCard(c.id)}>{c.name}</button>)}
        </div>
      )}
    </div>
  );
}

// ── drawer: worlds ──
export function WorldsSection() {
  const s = usePalette();
  const me = s.me;
  useEffect(() => { void me.load(); }, []);
  const has = s.regions.some((r) => r.upper.length);
  const on = s.candidate?.kind === 'world' && s.candidate.ref !== 'mix' ? s.ex.world : null;
  return (
    <div class="drawer-sec" aria-label="平行世界">
      <h3 class="sec-title"><Icon name="layers" size={18} />平行世界</h3>
      {!has ? <p class="hint-line small">先放一組和聲，再換一個世界聽它</p> : (
        <>
          <div class="worlds" role="radiogroup" aria-label="世界">
            <button type="button" role="radio" aria-checked={!on && !me.mixPreviewing} class={`world${!on && !me.mixPreviewing ? ' is-active' : ''}`} onClick={() => void s.ex.previewWorld(null)}><strong>原本的</strong><small>現在的樣子</small></button>
            {WORLDS.map((w) => (
              <button type="button" role="radio" aria-checked={on === w.id} class={`world${on === w.id ? ' is-active' : ''}`} onClick={() => void s.ex.previewWorld(w.id)} data-world={w.id}>
                <strong>{w.name}</strong><small>{w.hint}</small>
              </button>
            ))}
          </div>
          <p class="hint-line small">同樣的和弦和旋律，換音色、彈法、低音和鼓；速度不變。</p>
          {on && <div class="alc-foot">
            <button type="button" class="pill pill-sm" onClick={() => void me.openMixer(mixOf(on))} data-mix-from={on}><Icon name="sliders" size={14} />拆開來配</button>
            <button type="button" class="pill pill-solid" onClick={() => s.acceptCandidate()} data-accept-world><Icon name="check" size={16} />住進這個世界</button>
          </div>}
          {!me.mixerOpen && !on && <div class="alc-foot"><button type="button" class="pill pill-sm" onClick={() => void me.openMixer()} data-open-mixer><Icon name="sliders" size={14} />自己配一個世界</button></div>}
          {me.mixerOpen && <WorldMixer />}
          {me.worlds.length > 0 && <MyWorlds />}
        </>
      )}
    </div>
  );
}

function WorldMixer() {
  const s = usePalette();
  const me = s.me;
  const [naming, setNaming] = useState(false);
  const any = WORLD_PARTS.some((p) => me.mix[p.id]);
  return (
    <div class="wmix" data-mixer aria-label="自己配一個世界">
      <div class="wmix-head">
        <strong>自己配</strong>
        <button type="button" class="ibtn ibtn-sm" aria-label="收起" onClick={() => me.closeMixer()}><Icon name="close" size={16} /></button>
      </div>
      {WORLD_PARTS.map((part) => {
        const cur = me.mix[part.id];
        const off = me.mixLocal && part.whole;
        return (
          <div class={`wmix-row${off ? ' is-off' : ''}`} data-part={part.id}>
            <span class="wmix-name">{part.name}</span>
            <button type="button" class={`wmix-pick${cur ? ' is-set' : ''}`} aria-expanded={me.picking === part.id} onClick={() => me.pick(part.id)} disabled={off}>
              <span>{cur ? worldById(cur)?.name ?? '？' : '原本的'}</span><Icon name={me.picking === part.id ? 'up' : 'down'} size={14} />
            </button>
            {me.picking === part.id && (
              <div class="wmix-chips" role="radiogroup" aria-label={part.name}>
                <button type="button" role="radio" aria-checked={!cur} class={`pill pill-sm${!cur ? ' is-active' : ''}`} onClick={() => void me.setPart(part.id, null)}>原本的</button>
                {WORLDS.map((w) => <button type="button" role="radio" aria-checked={cur === w.id} class={`pill pill-sm${cur === w.id ? ' is-active' : ''}`} onClick={() => void me.setPart(part.id, w.id)} data-pick={w.id}>{w.name}</button>)}
              </div>
            )}
          </div>
        );
      })}
      {s.target && <Switch checked={me.mixLocal} onChange={(v) => void me.setLocal(v)} label="只用在選取的格子" hint={me.mixLocal ? '彈法和低音只換選取的格子；兩種聲音和鼓是整首共用的，不會換' : '關著：整首都換'} />}
      {me.mixPreviewing && s.candidate && <p class="hint-line small" data-mix-reason>{s.candidate.reason}</p>}
      {naming && <TextField label="給這個世界一個名字" value="" maxLength={30} autoFocus onCommit={async (v) => { if (await me.saveWorld(v)) setNaming(false); }} />}
      <div class="alc-foot">
        <button type="button" class="pill pill-sm" disabled={!any || me.mixLocal} onClick={() => setNaming(!naming)} data-save-world><Icon name="heart" size={14} />存成我的世界</button>
        {me.mixPreviewing && <button type="button" class="pill pill-solid" onClick={() => s.acceptCandidate()} data-accept-mix><Icon name="check" size={16} />採用</button>}
      </div>
    </div>
  );
}

function MyWorlds() {
  const s = usePalette();
  const me = s.me;
  const [edit, setEdit] = useState<string | null>(null);
  return (
    <div class="myworlds" aria-label="我的世界">
      <h4 class="sub-title">我的世界</h4>
      {me.worlds.map((w) => (
        <div class="myworld" data-myworld={w.id}>
          <div class="myworld-main">
            {edit === w.id
              ? <TextField label="世界名稱" value={w.name} maxLength={30} autoFocus onCommit={(v) => { void me.renameWorld(w.id, v || w.name); setEdit(null); }} />
              : <strong>{w.name}</strong>}
            <small>{describeMix(w.mix)}</small>
          </div>
          <button type="button" class="ibtn ibtn-sm" aria-label={`聽「${w.name}」`} onClick={() => void me.tryWorld(w.id)}><Icon name="play" size={16} /></button>
          <button type="button" class={`ibtn ibtn-sm${edit === w.id ? ' is-active' : ''}`} aria-label="改名" onClick={() => setEdit(edit === w.id ? null : w.id)}><Icon name="edit" size={16} /></button>
          <button type="button" class="ibtn ibtn-sm" aria-label={`刪除「${w.name}」`} onClick={() => void me.deleteWorld(w.id)}><Icon name="trash" size={16} /></button>
        </div>
      ))}
    </div>
  );
}

// ── drawer: entry buttons for the center panels ──
export function DeepTools() {
  const s = usePalette();
  const has = s.regions.some((r) => r.upper.length);
  return (
    <div class="drawer-acts deep-acts">
      <button type="button" class="big-act" disabled={!has} onClick={() => s.ex.openBreed()} data-open="breed"><Icon name="layers" size={20} /><span>育種</span></button>
      <button type="button" class="big-act" onClick={() => s.ex.openJourney()} data-open="journey"><Icon name="extend" size={20} /><span>和聲旅程</span></button>
    </div>
  );
}

// ── center: breeding ──
export function BreedPanel() {
  const s = usePalette();
  const ex = s.ex;
  const t = ex.tree;
  const cur = ex.current;
  const kids = ex.breedKids.map((id) => t.nodes.find((n) => n.id === id)).filter((n): n is BreedNode => !!n);
  const L = ex.breedLocks;
  return (
    <section class="mixer bpanel" aria-label="育種">
      <div class="bpanel-head">
        <strong>育種</strong>
        <span class="rlen">共 {t.nodes.length} 個</span>
        <button type="button" class="wz-exit" onClick={() => ex.closePanel()}><Icon name="close" size={16} /><span>收起</span></button>
      </div>
      {ex.lineage.length > 0 && (
        <ol class="lineage" aria-label="祖先">
          {ex.lineage.map((n) => <li><button type="button" class={`pill pill-sm${n.id === t.current ? ' is-active' : ''}`} onClick={() => ex.chooseNode(n.id)}>{n.name}</button></li>)}
        </ol>
      )}
      {!cur && <p class="hint-line">先放一組和聲 <button type="button" class="pill pill-sm" onClick={() => ex.breedFromWork()}>從目前的和聲開始</button></p>}
      {cur && <NodeCard n={cur} main />}
      {cur && (
        <div class="breed-ctl">
          <div class="opt-row opt-wrap" role="radiogroup" aria-label="變化多大">
            {([1, 2, 3] as const).map((n) => <button type="button" role="radio" aria-checked={ex.breedStrength === n} class={`pill pill-sm${ex.breedStrength === n ? ' is-active' : ''}`} onClick={() => ex.setBreedStrength(n)}>{['改一點點', '改幾格', '大幅改變'][n - 1]}</button>)}
          </div>
          <div class="opt-row opt-wrap" role="group" aria-label="保留">
            <span class="mix-label">保留</span>
            <button type="button" class={`pill pill-sm${L.first ? ' is-active' : ''}`} aria-pressed={L.first} onClick={() => ex.setBreedLocks({ first: !L.first })}>第一格</button>
            <button type="button" class={`pill pill-sm${L.last ? ' is-active' : ''}`} aria-pressed={L.last} onClick={() => ex.setBreedLocks({ last: !L.last })}>最後一格</button>
            <button type="button" class={`pill pill-sm${L.bass ? ' is-active' : ''}`} aria-pressed={L.bass} onClick={() => ex.setBreedLocks({ bass: !L.bass })}>低音線</button>
          </div>
          <button type="button" class="wide-act" onClick={() => ex.makeChildren()} data-breed><Icon name="dice" size={18} /><span>生出三個孩子</span></button>
        </div>
      )}
      {ex.breedNote && <p class="hint-line small">{ex.breedNote}{t.nodes.length >= 100 && <button type="button" class="pill pill-sm" onClick={() => ex.pruneTree()}>清理</button>}</p>}
      {kids.length > 0 && <div class="kids">{kids.map((n) => <NodeCard n={n} />)}</div>}
      {cur && s.bp.saved.length > 0 && (
        <div class="opt-row opt-wrap" aria-label="和收藏融合">
          <span class="mix-label">和收藏的一組融合</span>
          {s.bp.saved.slice(0, 8).map((x) => <button type="button" class="pill pill-sm" onClick={() => ex.fuseWith(x.id, true)}>{x.name}</button>)}
        </div>
      )}
    </section>
  );
}

function NodeCard({ n, main }: { n: BreedNode; main?: boolean }) {
  const s = usePalette();
  const ex = s.ex;
  const hearing = s.candidate?.kind === 'breed' && s.candidate.label === n.name;
  const gone = n.parents.some((p) => !ex.tree.nodes.some((x) => x.id === p));
  return (
    <div class={`rcard${hearing ? ' is-playing' : ''}`} data-node={n.id}>
      <div class="rcard-head">
        <button type="button" class="rplay" onClick={() => void ex.hearNode(n.id)} aria-label={`聽「${n.name}」`}><PlayStop on={false} /></button>
        <span class="rname">{n.name}</span>
        <button type="button" class={`rkeep${n.starred ? ' is-on' : ''}`} aria-pressed={!!n.starred} onClick={() => ex.starNode(n.id)} aria-label="標記" title="標記（清理時會留著）"><Icon name="heart" size={16} /></button>
      </div>
      <RecipeStrip cells={cellsOf(n.blueprint)} length={n.blueprint.lengthTicks} showNames={!!s.settings.showTheory} />
      {(n.hint || gone) && <small class="rwhy">{n.hint}{gone ? '（來源已刪除）' : ''}</small>}
      <div class="rcard-acts">
        {!main && <button type="button" class="pill pill-sm" onClick={() => ex.chooseNode(n.id)} data-choose={n.id}><Icon name="right" size={14} />從它繼續</button>}
        {!main && <button type="button" class="ibtn ibtn-sm" aria-label="刪除這個" title="刪除（孩子會留著）" onClick={() => ex.deleteNode(n.id)}><Icon name="trash" size={16} /></button>}
        <button type="button" class="ibtn ibtn-sm" aria-label="收藏" title="收藏" onClick={() => void ex.saveNode(n.id)}><Icon name="save" size={16} /></button>
        <button type="button" class="pill pill-solid pill-sm" onClick={() => void ex.useNode(n.id)}><Icon name="arrowIn" size={14} />用這組</button>
      </div>
    </div>
  );
}

// ── center: journey ──
const JUNCTIONS: Junction[] = ['direct', 'smooth', 'space'];
const ENDINGS: Ending[] = ['keep', 'home', 'space', 'hang'];

export function JourneyPanel() {
  const s = usePalette();
  const ex = s.ex;
  const j = ex.journey;
  const [pick, setPick] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const secs = j ? Math.round((journeyLength(j) / 960) * (60 / s.project.tempoBpm)) : 0;
  return (
    <section class="mixer bpanel" aria-label="和聲旅程">
      <div class="bpanel-head">
        <strong>和聲旅程</strong>
        {j && <span class="rlen">{journeyLength(j) / BAR} 小節 · 約 {secs} 秒</span>}
        <button type="button" class="wz-exit" onClick={() => ex.closePanel()}><Icon name="close" size={16} /><span>收起</span></button>
      </div>
      {!j && (
        <div class="j-start">
          <button type="button" class="big-act" onClick={() => ex.startJourney(null)} data-journey="current"><Icon name="arrowIn" size={20} /><span><strong>從目前的和聲開始</strong></span></button>
          {DRAFTS.map((d) => <button type="button" class="big-act" onClick={() => ex.startJourney(d.id)} data-journey={d.id}><Icon name="extend" size={20} /><span><strong>{d.name}</strong><small>{d.hint}</small></span></button>)}
        </div>
      )}
      {j && (
        <>
          <p class="hint-line small">每一次改動都會重建整條和聲（旋律不動），可以復原。</p>
          <ol class="sections">
            {j.sections.map((x, i) => (
              <li class={`section${x.mute ? ' is-muted' : ''}`} data-section={i}>
                <div class="section-head">
                  <TextField class="section-name" value={x.name} label="段落名稱" maxLength={16} onCommit={(v) => ex.rename(i, v || x.name)} />
                  <span class="rlen">{sectionLength(x) / BAR} 小節</span>
                  <button type="button" class="ibtn ibtn-sm" aria-label="聽這一段" onClick={() => void ex.listen({ section: i })}><Icon name="play" size={16} /></button>
                </div>
                {x.bp ? <RecipeStrip cells={cellsOf(x.bp)} length={x.bp.lengthTicks} showNames={!!s.settings.showTheory} /> : <div class="rstrip rstrip-empty"><span>還沒有和聲（現在是安靜的 {x.bars ?? 4} 小節）</span></div>}
                <div class="section-ctl">
                  <span class="opt-row" aria-label="重複">
                    <button type="button" class="ibtn ibtn-sm" aria-label="少重複一次" disabled={x.repeats <= 1} onClick={() => ex.setRepeats(i, x.repeats - 1)}><Icon name="minus" size={14} /></button>
                    <span class="rlen">×{x.repeats}</span>
                    <button type="button" class="ibtn ibtn-sm" aria-label="多重複一次" disabled={x.repeats >= 8} onClick={() => ex.setRepeats(i, x.repeats + 1)}><Icon name="plus" size={14} /></button>
                  </span>
                  <button type="button" class={`ibtn ibtn-sm${x.mute ? ' is-active' : ''}`} aria-pressed={x.mute} aria-label={x.mute ? '取消靜音' : '靜音這一段'} onClick={() => ex.toggleMute(i)}><Icon name="mute" size={16} /></button>
                  <button type="button" class="ibtn ibtn-sm" aria-label="往前" disabled={i === 0} onClick={() => ex.move(i, -1)}><Icon name="up" size={16} /></button>
                  <button type="button" class="ibtn ibtn-sm" aria-label="往後" disabled={i === j.sections.length - 1} onClick={() => ex.move(i, 1)}><Icon name="down" size={16} /></button>
                  <button type="button" class="ibtn ibtn-sm" aria-label="複製這一段" onClick={() => ex.copy(i)}><Icon name="copy" size={16} /></button>
                  <button type="button" class="ibtn ibtn-sm" aria-label="刪除這一段" disabled={j.sections.length <= 1} onClick={() => ex.remove(i)}><Icon name="trash" size={16} /></button>
                  <button type="button" class={`pill pill-sm${pick === i ? ' is-active' : ''}`} onClick={() => { setPick(pick === i ? null : i); setSeed(Math.floor(Math.random() * 1e6)); }} data-fill={i}>換和聲</button>
                </div>
                {pick === i && (
                  <div class="opt-row opt-wrap section-pick">
                    {ex.ideasFor(seed).map((id) => <button type="button" class="pill pill-sm" onClick={() => { ex.fillSection(i, 'recipe', id); setPick(null); }} data-idea={id}>{recipeById(id)!.name}</button>)}
                    {s.bp.saved.slice(0, 6).map((x2) => <button type="button" class="pill pill-sm" onClick={() => { ex.fillSection(i, 'saved', x2.id); setPick(null); }}><Icon name="heart" size={12} />{x2.name}</button>)}
                    <button type="button" class="ibtn ibtn-sm" aria-label="換一批" onClick={() => setSeed(seed + 1)}><Icon name="dice" size={16} /></button>
                  </div>
                )}
                <div class="opt-row opt-wrap">
                  {IMAGES.slice(0, 6).map((im) => <button type="button" class={`pill pill-sm${x.name === im ? ' is-active' : ''}`} onClick={() => ex.rename(i, im)}>{im}</button>)}
                </div>
                {i < j.sections.length - 1 && (
                  <div class="junction" role="radiogroup" aria-label="交界">
                    <span class="mix-label">接到下一段</span>
                    {JUNCTIONS.map((k) => <button type="button" role="radio" aria-checked={x.junction === k} class={`pill pill-sm${x.junction === k ? ' is-active' : ''}`} onClick={() => ex.setJunction(i, k)} data-junction={k}>{JUNCTION_NAMES[k]}</button>)}
                    <button type="button" class="ibtn ibtn-sm" aria-label="聽這個交界" onClick={() => void ex.listen({ junction: i })}><Icon name="ear" size={16} /></button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div class="opt-row opt-wrap">
            <button type="button" class="pill" onClick={() => ex.addSection('empty')} data-add="empty"><Icon name="plus" size={16} />加一段</button>
          </div>
          <div class="junction" role="radiogroup" aria-label="結尾">
            <span class="mix-label">結尾</span>
            {ENDINGS.map((k) => <button type="button" role="radio" aria-checked={j.ending === k} class={`pill pill-sm${j.ending === k ? ' is-active' : ''}`} onClick={() => ex.setEnding(k)}>{ENDING_NAMES[k]}</button>)}
          </div>
          <div class="alc-foot">
            <button type="button" class="pill" onClick={() => void ex.listen('all')}><Icon name="play" size={16} />聽整段</button>
            <button type="button" class="pill" onClick={() => void sendTo01(s, 'free')}><Icon name="arrowIn" size={16} />帶去 01 畫旋律</button>
          </div>
        </>
      )}
    </section>
  );
}
