/** Right side: what to do with the selection — layouts, sculpt, grow, seams, players, and the P1 lab. */
import { useEffect, useState } from 'preact/hooks';
import { Slider, Switch } from '@core/ui/controls';
import { TIMBRES } from '@core/audio/patches';
import { appendSong, collage, download, useCollage, type Candidate } from '../app/store';
import { applySculpt } from '../model/sculpt';
import { canGrow, GROW_LOCKS, GROWS } from '../model/grow';
import { blockOf, setTempo, spanOf, transitionAfter } from '../model/song';
import { GROOVE_PART, MAX_TO_01, type Block } from '../model/types';
import { IBtn, Icon } from './icons';
import { barsText, blockColor, BlockThumb, RoleDot } from './util';
import { seamName } from './Storyboard';

export type ToolTab = 'layout' | 'sculpt' | 'grow' | 'seam' | 'band' | 'lab';
const TABS: Array<[ToolTab, string, string]> = [
  ['layout', '構圖', 'cards'], ['sculpt', '減法', 'eraser'], ['grow', '變奏', 'sprout'], ['seam', '轉場', 'seam'], ['band', '樂手', 'people'], ['lab', '實驗', 'curve'],
];

export function Inspector({ tab, setTab, onSend }: { tab: ToolTab; setTab: (t: ToolTab) => void; onSend: (tool: '01' | '02' | '05') => void }) {
  return (
    <div class="insp">
      <div class="insp-tabs" role="tablist" aria-label="工具">
        {TABS.map(([id, name, icon]) => (
          <button type="button" role="tab" aria-selected={tab === id} class={`insp-tab${tab === id ? ' is-active' : ''}`} onClick={() => setTab(id)} data-tab={id}>
            <Icon name={icon} size={18} /><span>{name}</span>
          </button>
        ))}
      </div>
      <div class="insp-body">
        {tab === 'layout' && <LayoutTool />}
        {tab === 'sculpt' && <SculptTool />}
        {tab === 'grow' && <GrowTool onSend={onSend} />}
        {tab === 'seam' && <SeamTool />}
        {tab === 'band' && <BandTool />}
        {tab === 'lab' && <LabTool />}
        <SectionBox onSend={onSend} />
      </div>
    </div>
  );
}

// ── candidate bar (center, above the timeline) ──

export function CandidateBar() {
  const s = useCollage();
  const c = s.candidate;
  if (!c) return null;
  const opt = c.options[c.index];
  const stale = s.candStale;
  const auditioning = s.playing && s.auditioning === 'cand';
  return (
    <section class={`cand${stale ? ' is-stale' : ''}`} aria-label={`候選：${c.title}`} data-cand={c.kind}>
      <div class="cand-head">
        <h3>{c.title}</h3>
        <span class="cand-say">{stale ? '作品在這之後改過了：重新產生才能採用' : '先聽聽看。不採用就不會改到作品。'}</span>
        <IBtn icon="close" label="不要了" size="sm" onClick={() => collage.cancelCandidate()} data="cand-cancel" />
      </div>
      <div class="cand-opts" role="radiogroup" aria-label="選一個">
        {c.options.map((o, i) => (
          <button type="button" role="radio" aria-checked={i === c.index} class={`cand-opt${i === c.index ? ' is-active' : ''}`} onClick={() => { collage.pickOption(i); if (!s.playing) void collage.auditionCandidate(); }} data-opt={o.id}>
            <span class="cand-opt-name">{o.label}</span>
            {o.note && <span class="cand-opt-note">{o.note}</span>}
          </button>
        ))}
      </div>
      <div class="cand-acts">
        <button type="button" class={`btn${auditioning ? ' btn-ink' : ''}`} onClick={() => void collage.auditionCandidate()} data-act="cand-play">
          <Icon name={auditioning ? 'stop' : 'play'} size={18} /><span>{auditioning ? '停' : '聽'}</span>
        </button>
        <div class="ab" role="radiogroup" aria-label="比較">
          <button type="button" role="radio" aria-checked={c.listen === 'A'} class={`ab-btn${c.listen === 'A' ? ' is-active' : ''}`} onClick={() => collage.setListen('A')} data-act="listen-a">原本</button>
          <button type="button" role="radio" aria-checked={c.listen === 'B'} class={`ab-btn${c.listen === 'B' ? ' is-active' : ''}`} onClick={() => collage.setListen('B')} data-act="listen-b">{opt?.label ?? '新的'}</button>
        </div>
        {c.kind === 'grow' && <button type="button" class="btn" onClick={() => collage.remakeCandidate(true)} data-act="cand-reroll"><Icon name="dice" size={18} /><span>再來一組</span></button>}
        {stale && <button type="button" class="btn" onClick={() => collage.remakeCandidate(false)} data-act="cand-remake"><Icon name="redo" size={18} /><span>重新產生</span></button>}
        <span class="grow-sp" />
        {c.kind === 'arrange' && s.sel.sectionId && <button type="button" class="btn" disabled={stale} onClick={() => collage.acceptCandidateSection()} data-act="cand-accept-section"><span>只用在選中的段落</span></button>}
        <button type="button" class="btn btn-ink" disabled={stale || !opt} onClick={() => void collage.acceptCandidate()} data-act="cand-accept"><Icon name="check" size={18} /><span>採用</span></button>
      </div>
    </section>
  );
}

// ── layouts ──

function seedPool(lib: Block[]): Block[] { return lib.filter((b) => b.source.tool !== 'groove'); }

function LayoutTool() {
  const s = useCollage();
  const pool = seedPool(s.library);
  const [seeds, setSeeds] = useState<string[]>(() => s.song.seedIds.filter((id) => pool.some((b) => b.id === id)).slice(0, 3));
  const toggle = (id: string) => setSeeds((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id].slice(-3)));
  const chosen = seeds.map((id) => pool.find((b) => b.id === id)).filter(Boolean) as Block[];
  const letters = ['A', 'A′', 'A″'];
  return (
    <div class="tool">
      <p class="tool-say">挑一到三段素材（A、A′、A″），看它們可以怎麼排成一首歌。每個構圖都可以先聽。</p>
      <div class="seed-list">
        {pool.slice(0, 30).map((b) => {
          const k = seeds.indexOf(b.id);
          return (
            <button type="button" class={`seed${k >= 0 ? ' is-on' : ''}`} aria-pressed={k >= 0} onClick={() => toggle(b.id)} style={{ '--c': blockColor(b) }} data-seed={b.id}>
              <span class="seed-letter">{k >= 0 ? letters[k] : ''}</span>
              <span class="seed-name">{b.name}</span>
              <span class="seed-meta">{barsText(b.lengthTicks)}</span>
            </button>
          );
        })}
        {!pool.length && <p class="lib-empty">素材庫還是空的：先從左邊放進素材。</p>}
      </div>
      <div class="tool-acts">
        <button type="button" class="btn btn-ink" disabled={!chosen.length} onClick={() => collage.layoutCandidate(chosen)} data-act="layouts"><Icon name="cards" size={18} /><span>看六種構圖</span></button>
        <button type="button" class="btn" disabled={!chosen.length} onClick={() => collage.layoutCandidate(chosen, 'all')} data-act="layouts-all"><span>更多構圖</span></button>
      </div>
      <div class="tool-acts">
        <button type="button" class="btn" disabled={!chosen.length || !s.blueprints.length} onClick={() => { collage.bpSeeds = seeds; collage.blueprintCandidate(); }} data-act="my-layouts"><Icon name="heart" size={18} /><span>我的構圖{s.blueprints.length ? `（${s.blueprints.length}）` : ''}</span></button>
        <button type="button" class="btn" onClick={() => collage.openBlueprints(seeds)} data-act="blueprints"><Icon name="ear" size={18} /><span>構圖觀察簿</span></button>
      </div>
      {s.song.sections.length > 0 && (
        <div class="tool-acts">
          <button type="button" class="btn" onClick={() => doubleCandidate()} data-act="double"><Icon name="extend" size={18} /><span>把整首拉長一倍（草稿）</span></button>
        </div>
      )}
    </div>
  );
}

/** 4 → 16 → 32: the whole song again after itself, arranged differently the second time (a draft to reject or keep). */
function doubleCandidate() {
  const song = collage.song;
  if (!song.sections.length) return;
  const ids = song.sections.map((x) => x.id);
  {
    const twice = appendSong(song, song);
    const second = twice.sections.slice(ids.length).map((x) => x.id);
    const mk = (fn: (k: number) => string) => second.reduce((s, id, k) => applySculpt(s, fn(k), [id]), twice);
    const make = (): Candidate => ({
      kind: 'arrange', title: '拉長一倍', index: 0, baseRev: collage.rev, range: null, listen: 'B', seed: 1, remake: () => make(),
      options: [
        { id: 'fuller', label: '第二次更滿', note: '再走一次，所有人都上場', song: mk(() => 'everyone') },
        { id: 'softer', label: '第二次輕一點', note: '再走一次，伴奏常常留白', song: mk((k) => (k === second.length - 1 ? 'fade-away' : 'air')) },
        { id: 'same', label: '原樣再一次', note: '完全一樣的第二遍', song: twice },
      ],
    });
    collage.setCandidate(make());
  }
}

// ── sculpt ──

function SculptTool() {
  const s = useCollage();
  const sec = s.sel.sectionId ? s.song.sections.find((x) => x.id === s.sel.sectionId) : null;
  const sp = sec ? spanOf(s.song, sec.id) : null;
  const onlyOne = s.song.lanes.filter((l) => s.song.clips.some((c) => c.laneId === l.id)).length <= 1;
  return (
    <div class="tool">
      <p class="tool-say">先讓大家都在，再擦掉一些人，讓音樂有起伏。擦掉的地方隨時可以恢復。</p>
      {onlyOne && <p class="tool-note">這首目前只有一位樂手：能改的是這一位的出聲與休息、音量和音色。可以從素材庫疊上鼓點，或到 01／02 加別的聲部。</p>}
      <div class="tool-acts">
        <button type="button" class="btn btn-ink" disabled={!s.song.sections.length} onClick={() => collage.sculptCandidate()} data-act="sculpt-suggest">
          <Icon name="sparkle" size={18} /><span>{sec ? `給「${sec.title}」的建議` : '給整首的建議'}</span>
        </button>
        {sec && <button type="button" class="btn" onClick={() => collage.sculptCandidate(s.song.sections.map((x) => x.id))}><span>整首</span></button>}
      </div>
      <div class="tool-acts">
        <button type="button" class={`btn${s.sculptMode ? ' btn-ink' : ''}`} aria-pressed={s.sculptMode} onClick={() => collage.toggleSculptMode()} data-act="sculpt-brush2"><Icon name="eraser" size={18} /><span>{s.sculptMode ? '擦／補筆刷：開' : '用擦／補筆刷'}</span></button>
        {sp && <button type="button" class="btn" onClick={() => collage.restoreRange(sp.start, sp.end)} data-act="sculpt-restore"><Icon name="undo" size={18} /><span>這段全部恢復</span></button>}
      </div>
    </div>
  );
}

// ── grow ──

function GrowTool({ onSend }: { onSend: (tool: '01' | '02' | '05') => void }) {
  const s = useCollage();
  const [mating, setMating] = useState(false);
  const c = s.selClips[0];
  const b = c ? blockOf(s.song, c.blockId) : null;
  const why = c && b ? canGrow(b, c) : '先在時間軸上點一個旋律片段';
  useEffect(() => setMating(false), [c?.id]);
  // the line this clip came from: parents up to the first one (first parent at each step)
  const lineage: Block[] = [];
  if (b) {
    const fam = collage.familyOf(b);
    let x: Block | undefined = b;
    const seen = new Set<string>();
    while (x && !seen.has(x.id)) { seen.add(x.id); lineage.unshift(x); const pid: string | undefined = x.parentIds[0]; x = fam.find((m) => m.id === pid); }
  }
  const famSize = b ? collage.familyOf(b).length : 0;
  const mates = mating ? collage.breedPartners() : [];
  return (
    <div class="tool">
      <p class="tool-say">讓一句旋律長大：每個選項都會給你幾個版本先聽，採用才會改，也會存成新素材（原本的不變）。</p>
      {why ? <p class="tool-note">{why}</p> : <p class="tool-note">正在變化：{b!.name}・{b!.parts.find((p) => p.id === c!.partId)?.name}</p>}
      <div class="lock-row" role="group" aria-label="鎖住不變的部分">
        <span class="tool-note">鎖住：</span>
        {GROW_LOCKS.map((l) => {
          const on = s.growLocks.includes(l.id);
          return (
            <button type="button" class={`lock-chip${on ? ' is-on' : ''}`} aria-pressed={on} title={l.hint} onClick={() => collage.toggleGrowLock(l.id)} data-lock={l.id}>
              <Icon name={on ? 'lock' : 'unlock'} size={14} /><span>{l.name}</span>
            </button>
          );
        })}
      </div>
      <div class="grow-grid">
        {GROWS.map((g) => (
          <button type="button" class={`grow-btn${g.id === 'breed' && mating ? ' is-active' : ''}`} disabled={!!why} aria-expanded={g.id === 'breed' ? mating : undefined}
            onClick={() => (g.id === 'breed' ? setMating(!mating) : collage.growCandidate(g.id))} title={g.hint} data-grow={g.id}>
            <span class="grow-name">{g.name}</span>
            <span class="grow-hint">{g.hint}</span>
          </button>
        ))}
      </div>
      {mating && !why && (
        <div class="mate-pick">
          <p class="tool-note">和哪一句育種？孩子會住在這個片段的位置，長度不變；那一句的音會移到靠近這一句的八度。</p>
          <div class="mate-list">
            {mates.map((m) => (
              <div class="mate" data-mate={`${m.block.id}:${m.partId}`}>
                <IBtn icon={s.playing && s.auditioning === m.block.id ? 'stop' : 'play'} label={`試聽「${m.name}」`} size="sm" onClick={() => void collage.auditionBlock(m.block, [m.partId])} />
                <span class="mate-name">{m.name}</span>
                <span class="seed-meta">{barsText(m.block.lengthTicks)}</span>
                <button type="button" class="btn btn-sm" onClick={() => { setMating(false); collage.growCandidate('breed', 1, { block: m.block, partId: m.partId, offset: 0, length: m.block.lengthTicks }); }} data-act="breed-with"><span>選這句</span></button>
              </div>
            ))}
            {!mates.length && <p class="lib-empty">素材庫裡還沒有別的旋律。</p>}
          </div>
        </div>
      )}
      {b && lineage.length > 1 && (
        <div class="lineage" aria-label="這一句的來歷">
          <h3 class="tool-h">這一句的來歷</h3>
          {lineage.map((x) => (
            <div class={`lineage-row${x.id === b.id ? ' is-current' : ''}`} data-lineage={x.id}>
              <IBtn icon={s.playing && s.auditioning === x.id ? 'stop' : 'play'} label={`試聽「${x.name}」`} size="sm" onClick={() => void collage.auditionBlock(x)} />
              <span class="lineage-name" title={x.name}>{x.transform?.label ?? x.name}</span>
              {x.id !== b.id ? <button type="button" class="btn btn-sm" onClick={() => collage.useRevision(x)} data-act="backtrack"><Icon name="undo" size={14} /><span>回到這一版</span></button> : <span class="seed-meta">現在</span>}
            </div>
          ))}
        </div>
      )}
      {b && famSize > 1 && <button type="button" class="btn btn-sm" onClick={() => collage.openTree(b)} data-act="open-tree"><Icon name="sprout" size={16} /><span>家族樹（{famSize} 版）</span></button>}
      <p class="tool-note">只有和聲、想寫新旋律？選一個段落，按下面的「帶去 01 畫旋律」。</p>
      {s.sel.sectionId && <button type="button" class="btn" onClick={() => onSend('01')} data-act="grow-send01"><Icon name="send" size={18} /><span>帶去 01 畫旋律</span></button>}
    </div>
  );
}

// ── seams ──

function SeamTool() {
  const s = useCollage();
  const secs = s.song.sections;
  return (
    <div class="tool">
      <p class="tool-say">兩段接起來不順？選一個接縫，聽聽不同的接法。原本的接法也可以一起比。</p>
      <Slider label="預聽接縫前後" min={1} max={4} step={1} value={s.settings.seamBars ?? 1} valueText={`${s.settings.seamBars ?? 1} 小節`} onInput={(v) => collage.setSetting({ seamBars: v })} />
      <ul class="seam-list">
        {secs.slice(0, -1).map((x, i) => {
          const t = transitionAfter(s.song, x.id);
          return (
            <li>
              <button type="button" class={`seam-row${s.candidate?.kind === 'transition' && s.sel.sectionId === x.id ? ' is-active' : ''}`} onClick={() => { collage.selectSection(x.id); collage.transitionCandidate(x.id, t?.beats ?? 2); }} data-seam-row={x.id}>
                <span>{i + 1}. {x.title} → {secs[i + 1].title}</span>
                <span class="seam-kind">{seamName(t)}</span>
              </button>
            </li>
          );
        })}
        {secs.length < 2 && <li class="lib-empty">至少要兩段才有接縫。</li>}
      </ul>
      {s.candidate?.kind === 'transition' && s.sel.sectionId && (
        <Slider label="轉場長度" min={1} max={8} step={1} value={transitionAfter(s.song, s.sel.sectionId)?.beats ?? 2} valueText="拍"
          onInput={() => undefined} onCommit={(v) => collage.transitionCandidate(s.sel.sectionId!, v)} />
      )}
    </div>
  );
}

// ── the band (players / mixer) ──

function LiveSlider(props: { value: number; min: number; max: number; step?: number; label: string; text: (v: number) => string; onCommit: (v: number) => void; left?: string; right?: string }) {
  const [v, setV] = useState(props.value);
  useEffect(() => setV(props.value), [props.value]);
  return <Slider label={props.label} min={props.min} max={props.max} step={props.step} value={v} valueText={props.text(v)} left={props.left} right={props.right} onInput={setV} onCommit={props.onCommit} />;
}

function BandTool() {
  const s = useCollage();
  const [timbreFor, setTimbreFor] = useState<string | null>(null);
  const sec = s.sel.sectionId ? s.song.sections.find((x) => x.id === s.sel.sectionId) : null;
  return (
    <div class="tool">
      <p class="tool-say">每一位樂手：音量、左右、音色、靜音、獨奏。聽起來就是你看到的。</p>
      {s.song.lanes.map((l) => (
        <div class="band-row" style={{ '--c': '' }} data-band={l.id}>
          <div class="band-head">
            <RoleDot role={l.role} /><span class="band-name">{l.name}</span>
            <button type="button" class={`lane-tg${l.mute ? ' is-on' : ''}`} aria-pressed={l.mute} aria-label={`${l.name} 靜音`} onClick={() => collage.setLane(l.id, { mute: !l.mute }, '靜音')}>M</button>
            <button type="button" class={`lane-tg${l.solo ? ' is-on' : ''}`} aria-pressed={l.solo} aria-label={`${l.name} 獨奏`} onClick={() => collage.setLane(l.id, { solo: !l.solo }, '獨奏')}>S</button>
          </div>
          <LiveSlider label="音量" min={0} max={1.5} step={0.05} value={l.gain} text={(v) => `${Math.round(v * 100)}%`} onCommit={(v) => collage.setLane(l.id, { gain: v }, '樂手音量')} />
          <LiveSlider label="左右" min={-1} max={1} step={0.1} value={l.pan} left="左" right="右" text={(v) => (Math.abs(v) < 0.05 ? '中間' : v < 0 ? `左 ${Math.round(-v * 100)}` : `右 ${Math.round(v * 100)}`)} onCommit={(v) => collage.setLane(l.id, { pan: v }, '左右')} />
          {l.role !== 'drums' && (
            <>
              <button type="button" class="btn btn-sm" onClick={() => setTimbreFor(timbreFor === l.id ? null : l.id)} aria-expanded={timbreFor === l.id}>
                <Icon name="wave" size={16} /><span>音色：{l.timbre ? TIMBRES.find((t) => t.id === l.timbre)?.name ?? l.timbre : '各片段原本的'}</span>
              </button>
              {timbreFor === l.id && (
                <div class="timbre-pick" role="radiogroup" aria-label="音色">
                  <button type="button" role="radio" aria-checked={!l.timbre} class={`timbre-opt${!l.timbre ? ' is-active' : ''}`} onClick={() => { collage.setLane(l.id, { timbre: null }, '音色'); setTimbreFor(null); }}>原本的</button>
                  {TIMBRES.map((t) => (
                    <button type="button" role="radio" aria-checked={l.timbre === t.id} class={`timbre-opt${l.timbre === t.id ? ' is-active' : ''}`} title={t.feel} onClick={() => { collage.setLane(l.id, { timbre: t.id }, '音色'); setTimbreFor(null); }}>{t.name}</button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      ))}
      {!s.song.lanes.length && <p class="lib-empty">還沒有樂手。</p>}
      {sec && <LiveSlider label={`「${sec.title}」整段音量`} min={0} max={1.5} step={0.05} value={sec.gain} text={(v) => `${Math.round(v * 100)}%`} onCommit={(v) => collage.setSectionGain(sec.id, v)} />}
      <LiveSlider label="速度" min={40} max={200} step={1} value={s.song.tempoBpm} text={(v) => `${v} BPM`} onCommit={(v) => collage.commit(setTempo(collage.song, v), '速度')} />
      <Switch label="可攜音色模式" hint="用 WMF 裡的可攜版本播放（和其他實作聽到的比較接近）" checked={!!s.settings.portable} onChange={(v) => collage.setSetting({ portable: v })} />
      <Switch label="結尾讓聲音自然消失" hint="關掉時剛好停在最後一拍（輸出也一樣）" checked={s.song.tail !== 'exact'} onChange={(v) => collage.commit({ ...collage.song, tail: v ? 'natural' : 'exact', updatedAt: Date.now() }, '結尾')} />
    </div>
  );
}

// ── P1 lab: parallel arrangements, emotional map ──

const LEVEL_NAMES = ['很安靜', '安靜', '中間', '活躍', '很活躍'];

function LabTool() {
  const s = useCollage();
  const lv = s.mapLevels;
  return (
    <div class="tool">
      <h3 class="tool-h">平行編曲</h3>
      <p class="tool-say">同樣的素材、同樣的長度，聽四種不同的編法。可以整首採用，或只用在選中的段落。</p>
      <button type="button" class="btn btn-ink" disabled={!s.song.sections.length} onClick={() => collage.arrangeCandidate()} data-act="arrange"><Icon name="layers" size={18} /><span>聽四種編法</span></button>
      <h3 class="tool-h">情緒地圖</h3>
      <p class="tool-say">每一段想要多安靜、多活躍？點高低，再聽照這條線編出來的樣子。曲線只是你的感覺，不是對錯。</p>
      <div class="emap" role="group" aria-label="情緒地圖">
        <svg class="emap-line" viewBox={`0 0 ${Math.max(1, lv.length) * 40} 100`} preserveAspectRatio="none" aria-hidden="true">
          <polyline points={lv.map((v, i) => `${i * 40 + 20},${90 - v * 20}`).join(' ')} />
        </svg>
        {s.song.sections.map((x, i) => (
          <div class="emap-col">
            <IBtn icon="up" label={`「${x.title}」更活躍`} size="sm" disabled={lv[i] >= 4} onClick={() => collage.setMapLevel(x.id, lv[i] + 1)} />
            <span class="emap-val">{LEVEL_NAMES[lv[i]]}</span>
            <IBtn icon="down" label={`「${x.title}」更安靜`} size="sm" disabled={lv[i] <= 0} onClick={() => collage.setMapLevel(x.id, lv[i] - 1)} />
            <span class="emap-name">{i + 1}</span>
          </div>
        ))}
      </div>
      <button type="button" class="btn" disabled={!s.song.sections.length} onClick={() => collage.mapCandidate()} data-act="map"><Icon name="curve" size={18} /><span>照這條線編曲（先聽）</span></button>
      <h3 class="tool-h">版本</h3>
      <div class="tool-acts">
        <button type="button" class="btn" onClick={() => void collage.saveVersion()} data-act="save-version"><Icon name="save" size={18} /><span>另存目前版本</span></button>
      </div>
    </div>
  );
}

// ── time scale of the selected clip (P1) ──

const SCALES: Array<[number, string]> = [[0.5, '快一倍'], [0.75, '快一點'], [1, '原速'], [1.5, '慢一點'], [2, '慢一倍']];

function ScaleRow({ b, k, songBpm }: { b: Block; k: number; songBpm: number }) {
  const keep = b.tempoBpm !== songBpm ? Math.round((songBpm / b.tempoBpm) * 10000) / 10000 : null;
  const opts: Array<[number, string]> = keep && !SCALES.some(([x]) => x === keep) ? [...SCALES, [keep, `原本的秒數（${b.tempoBpm} BPM）`]] : SCALES;
  return (
    <div class="scale-row">
      <span class="tool-note">時間比例（音高不變）：目前 ×{k}</span>
      <div class="lock-row" role="radiogroup" aria-label="時間比例">
        {opts.map(([x, name]) => (
          <button type="button" role="radio" aria-checked={Math.abs(k - x) < 1e-4} class={`lock-chip${Math.abs(k - x) < 1e-4 ? ' is-on' : ''}`} onClick={() => void collage.setSelScale(x)} data-scale={x}>
            <span>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── the selected section: send to 01 / 02 ──

function SectionBox({ onSend }: { onSend: (tool: '01' | '02' | '05') => void }) {
  const s = useCollage();
  const sec = s.sel.sectionId ? s.song.sections.find((x) => x.id === s.sel.sectionId) : null;
  if (!sec) return null;
  const c = s.selClips[0];
  const b = c ? blockOf(s.song, c.blockId) : null;
  return (
    <div class="secbox">
      <div class="secbox-head"><span class="secbox-title">「{sec.title}」</span><span class="secbox-meta">{barsText(sec.lengthTicks)}</span></div>
      {b && c && (
        <div class="secbox-clip">
          <BlockThumb b={b} w={200} h={26} />
          <LiveSlider label="這個片段的音量" min={0} max={1.5} step={0.05} value={c.gain} text={(v) => `${Math.round(v * 100)}%`} onCommit={(v) => collage.setSelGain(v)} />
          <ScaleRow b={b} k={c.scale} songBpm={s.song.tempoBpm} />
          {c.partId === GROOVE_PART && (
            <div class="tool-acts">
              <button type="button" class="btn btn-sm" data-act="send03" onClick={() => void collage.sendDrumsTo03(c.id).then((r) => {
                if (r && !r.opened) { for (const f of r.files) download(f.name, f.blob); collage.say('已存成檔案：在 03 匯入 .wild-rhythm.json（和伴奏 .wild.json），做好後匯出節奏，回到這裡匯入', 'info', 9000); }
              })}><Icon name="drum" size={16} /><span>在 03 編輯節奏</span></button>
            </div>
          )}
          <div class="tool-acts">
            <IBtn icon="left" label="前面裁掉一拍" size="sm" disabled={c.length <= 960} onClick={() => collage.trimSel(960, 0)} data="trim-front" />
            <IBtn icon="right" label="後面裁掉一拍" size="sm" disabled={c.length <= 960} onClick={() => collage.trimSel(0, 960)} data="trim-back" />
            <IBtn icon="extend" label="後面恢復一拍" size="sm" disabled={c.offset + c.length >= b.lengthTicks} onClick={() => collage.trimSel(0, -Math.min(960, b.lengthTicks - c.offset - c.length))} data="untrim-back" />
          </div>
        </div>
      )}
      <div class="tool-acts">
        <button type="button" class="btn btn-sm" onClick={() => onSend('01')} data-act="send01"><Icon name="send" size={16} /><span>帶去 01 畫旋律</span></button>
        <button type="button" class="btn btn-sm" onClick={() => onSend('02')} data-act="send02"><Icon name="chords" size={16} /><span>帶去 02 換和聲</span></button>
        <button type="button" class="btn btn-sm" onClick={() => onSend('05')} data-act="send05"><Icon name="vine" size={16} /><span>帶去 05 育種旋律</span></button>
      </div>
      {sec.lengthTicks > MAX_TO_01 && <p class="tool-note">01 一次最多 16 小節：送過去時會請你選其中一段。</p>}
    </div>
  );
}
