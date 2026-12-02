import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { patchFromTimbre, timbreById } from '../audio/patches';
import { FLAVORS } from '../domain/magnet';
import { DICE_USES, PERSONALITIES, type PhraseEvent } from '../domain/phrase';
import { SKETCHES, sketchById } from '../domain/sketch';
import { BarsGlyph, DirectionGlyph, FlavorGlyph, MagnetGlyph, OverlapGlyph, PersonalityGlyph, RandomGlyph, RoleGlyph, SketchGlyph, UseGlyph } from './artGlyphs';
import { realizeStamp, ROLE_NAMES, ROLE_TRACK, STAMPS, type StampDef, type StampRole } from '../domain/stamps';
import { STAMP_META } from '../library/stamps-lib01';
import { STRATEGIES } from '../domain/strategies';
import { DICE_FAMILIES } from '../library/meta';
import { STAMP_FAMILIES } from '../library/meta';
import { prefs } from '../library/prefs';
import { Panel, Segmented, Slider, Switch, IconButton, TextField } from './controls';
import { Icon } from './icons';
import { useStudio, studio, download } from './studio';

/** Contour picture: one dash per note, height = pitch, length = duration. */
export function ContourGlyph({ events, length, w = 84, h = 26 }: { events: Array<Pick<PhraseEvent, 'tick' | 'dur' | 'pitch' | 'vel'>>; length: number; w?: number; h?: number }) {
  if (!events.length) return <svg width={w} height={h} aria-hidden="true" />;
  const t0 = Math.min(...events.map((e) => e.tick));
  const lo = Math.min(...events.map((e) => e.pitch));
  const hi = Math.max(...events.map((e) => e.pitch));
  const span = Math.max(4, hi - lo);
  const L = Math.max(length, Math.max(...events.map((e) => e.tick - t0 + e.dur)));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" class="contour-glyph">
      {events.map((e) => {
        const x = 2 + ((e.tick - t0) / L) * (w - 4);
        const x2 = Math.max(x + 2.5, 2 + ((e.tick - t0 + e.dur) / L) * (w - 4));
        const y = h - 3 - ((e.pitch - lo) / span) * (h - 6);
        return <line x1={x} x2={x2} y1={y} y2={y} stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity={0.4 + e.vel * 0.6} />;
      })}
    </svg>
  );
}

const ROLE_DEFAULT_TIMBRE: Record<string, string> = { lead: 'amber', bg: 'deep', deco: 'glass' };
const REF_ASSIST = { pitchSnap: 'scale' as const, timeSnapTicks: 240, rootPitchClass: 0, scaleIntervals: [0, 2, 4, 7, 9] };

/** "原樣": the fixed reference version, C pentatonic, the role's default timbre. */
function auditionStampRaw(st: StampDef) {
  studio.ensureAudio().then((ok) => {
    if (!ok) return;
    engine.stopPreviews();
    const anchor = st.register === 'low' ? 48 : st.register === 'high' ? 76 : 62;
    const evs = realizeStamp(st, { anchorTick: 0, anchorPitch: anchor, stretch: 1, steps: 0, variant: 0, assistance: REF_ASSIST, lengthTicks: st.lengthTicks + 3840 });
    const patch = patchFromTimbre(timbreById(st.timbre ?? ROLE_DEFAULT_TIMBRE[ROLE_TRACK[st.role]])!);
    for (const e of evs) engine.playNote(patch, { pitch: e.pitch, durationTicks: e.dur, velocity: e.vel, pitchCurve: e.curve }, 0.8, 96, (e.tick / 960) * 0.625);
  });
}

export function StampPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const [role, setRole] = useState<StampRole | 'mine'>('lead');
  const [family, setFamily] = useState<string | null>(null);
  const hidden = prefs().hidden;
  const ofRole = role === 'mine' ? [] : STAMPS.filter((x) => x.role === role && !hidden.includes(`stamp:${x.id}`));
  // big library: by creative purpose (主旋律, 提問, 回答, 結尾…) inside each role
  const families = [...new Set(ofRole.map((x) => STAMP_META[x.id]?.family).filter((f): f is string => !!f))];
  const list = family ? ofRole.filter((x) => STAMP_META[x.id]?.family === family) : ofRole;
  const hasSel = s.sel.size > 0;
  useEffect(() => { if (open && role === 'mine') s.refreshStamps(); }, [open, role]);
  return (
    <Panel open={open} onClose={onClose} title="旋律印章" class="panel-stamps" anchor="rail">
      <Segmented label="印章分類" class="seg-art seg-stack" value={role} onChange={(r) => { setRole(r); setFamily(null); }} options={[...(['lead', 'bg', 'deco', 'form'] as StampRole[]).map((r) => ({ value: r as StampRole | 'mine', label: ROLE_NAMES[r], art: <RoleGlyph role={r} /> })), { value: 'mine' as const, label: '我的', art: <RoleGlyph role="mine" /> }]} />
      {role === 'mine' ? <MyStamps onPlaced={onClose} /> : <>
      <p class="panel-note">
        {role === 'lead' ? '主旋律的形狀，會放在目前的聲部。' : role === 'bg' ? '墊在下面的聲音，會放在「背景」聲部（沒有的話會先準備一個）。' : role === 'deco' ? '小小的點綴，放在「裝飾」聲部。' + (hasSel ? '漣漪、花瓣、拖尾、殘影會跟著你選取的旋律。' : '先選一段旋律，漣漪、花瓣、拖尾、殘影會跟著它。') : '開頭、轉折、結尾等樂句的形狀。'}
      </p>
      {families.length > 1 && (
        <div class="stamp-families" role="group" aria-label="用途">
          <button type="button" class={`pill pill-sm${!family ? ' is-active' : ''}`} aria-pressed={!family} onClick={() => setFamily(null)}>全部 {ofRole.length}</button>
          {families.map((f) => <button type="button" class={`pill pill-sm${family === f ? ' is-active' : ''}`} aria-pressed={family === f} onClick={() => setFamily(family === f ? null : f)}>{STAMP_FAMILIES[f] ?? f}</button>)}
        </div>
      )}
      <div class="stamp-grid">
        {list.map((st) => {
          const evs = realizeStamp(st, { anchorTick: 0, anchorPitch: 62, stretch: 1, steps: 0, variant: 0, assistance: REF_ASSIST, lengthTicks: st.lengthTicks + 3840 });
          return (
            <div class="stamp-card">
              <button type="button" class="stamp-pick" onClick={() => { s.startStamp(st); onClose(); }} title={`蓋下「${st.name}」：${st.hint}`}>
                <span class="stamp-name">{st.name}</span>
                <ContourGlyph events={evs} length={st.lengthTicks} />
                <span class="stamp-hint">{st.hint}</span>
              </button>
              <IconButton icon="play" label={`原樣試聽「${st.name}」`} size="sm" onClick={() => auditionStampRaw(st)} />
            </div>
          );
        })}
      </div>
      <p class="panel-note">點一張卡就會出現半透明的預覽：再點畫布可以把它移過去，滿意了按「採用」。</p>
      </>}
    </Panel>
  );
}

export function DicePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const o = s.diceOptions;
  const m = s.magnet;
  const set = (patch: Partial<typeof o>) => { s.diceOptions = { ...o, ...patch }; s.emit(); };
  const hasSel = s.sel.size > 0;
  return (
    <Panel open={open} onClose={onClose} title="靈感骰子" class="panel-dice" anchor="rail">
      <section>
        <h3>用途</h3>
        <div class="use-grid">
          {DICE_USES.map((u) => (
            <button type="button" class={`use-btn${s.diceUse === u.id ? ' is-active' : ''}`} aria-pressed={s.diceUse === u.id} disabled={u.needsRef && !hasSel} title={u.needsRef && !hasSel ? '先選一段旋律' : u.hint}
              onClick={() => { s.diceUse = u.id; s.rollDice(u.id); }}>
              <UseGlyph use={u.id} />
              <span>{u.name}</span>
              <small>{u.needsRef && !hasSel ? '先選一段旋律' : u.hint}</small>
            </button>
          ))}
        </div>
      </section>
      <StrategySection hasSel={hasSel} />
      <section>
        <h3>性格</h3>
        <div class="pers-grid" role="radiogroup" aria-label="性格">
          <button type="button" role="radio" aria-checked={o.personality === 'any'} class={`art-opt${o.personality === 'any' ? ' is-active' : ''}`} title="每次隨機換一種性格" onClick={() => set({ personality: 'any' })}>
            <RandomGlyph />
            <span>隨機</span>
          </button>
          {PERSONALITIES.map((p) => (
            <button type="button" role="radio" aria-checked={o.personality === p.id} class={`art-opt${o.personality === p.id ? ' is-active' : ''}`} title={p.hint} onClick={() => set({ personality: p.id })}>
              <PersonalityGlyph p={p.id} />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        <Segmented label="長短" class="seg-art seg-stack" value={o.bars} onChange={(v) => set({ bars: v })} options={([[0.5, '半小節'], [1, '1 小節'], [2, '2 小節'], [4, '4 小節']] as const).map(([v, l]) => ({ value: v as number, label: l, art: <BarsGlyph bars={v} max={4} /> }))} />
        <Segmented label="方向" class="seg-art seg-stack" value={o.direction} onChange={(v) => set({ direction: v })} options={([['any', '隨意'], ['up', '往上'], ['level', '平穩'], ['down', '往下']] as const).map(([v, l]) => ({ value: v, label: l, art: <DirectionGlyph dir={v} /> }))} />
        <Slider label="疏密" value={o.density} min={0} max={1} step={0.01} left="疏" right="密" onInput={(v) => set({ density: v })} />
        <Slider label="驚喜" value={o.surprise} min={0} max={1} step={0.01} left="安穩" right="意外" onInput={(v) => set({ surprise: v })} />
        {s.diceUse === 'wild' && <Switch checked={!!o.allowOutside} label="允許色票外的音" hint="只在野生骰子出現。溫室模式的設定不會被改掉。" onChange={(v) => set({ allowOutside: v })} />}
      </section>
      <MagnetSection />
      <button type="button" class="btn btn-ink wide" onClick={() => s.rollDice()}><Icon name="dice" size={18} /><span>{s.candidate ? '再來一筆' : '給我靈感'}</span></button>
      {!!m && null}
    </Panel>
  );
}

export function MagnetSection() {
  const s = useStudio();
  const m = s.magnet;
  return (
    <section>
      <h3>音樂磁力</h3>
      <Switch checked={m.on} label="語境磁力" hint="只影響新的骰子和印章：對齊拍子、分配音域，和既有的音好好相處。音階與時間吸附另外照舊。" onChange={(v) => s.setMagnet({ on: v })} />
      {m.on && (
        <>
          <Segmented label="搭配方式" class="seg-art seg-stack" value={m.flavor} onChange={(v) => s.setMagnet({ flavor: v })} options={FLAVORS.map((f) => ({ value: f.id, label: f.name, hint: f.hint, art: <FlavorGlyph flavor={f.id} /> }))} />
          <div class="magnet-grid">
            {([['rhythm', '節奏', '新素材的起點與重音對齊拍子'], ['space', '空間', '主角、背景、裝飾分到不同高度與力度'], ['harmony', '和聲', '和同時響著的音盡量好好相處'], ['phrase', '句子', '接在前一句的結尾與節奏後面'], ['answer', '呼應', '找主旋律的空隙來回答']] as const).map(([k, label, hint]) => (
              <button type="button" class={`art-opt${m[k] ? ' is-active' : ''}`} aria-pressed={m[k]} title={hint} onClick={() => s.setMagnet({ [k]: !m[k] })}>
                <MagnetGlyph kind={k} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function CandidateBar({ onAdjust }: { onAdjust: () => void }) {
  const s = useStudio();
  const c = s.candidate;
  if (!c) return null;
  const b = c.built;
  const isDice = c.spec.kind === 'dice';
  const persName = isDice ? PERSONALITIES.find((p) => p.id === b.label)?.name ?? DICE_USES.find((u) => u.id === (c.spec as { use: string }).use)?.name : b.label;
  const track = s.shown.tracks.find((t) => t.id === b.targetTrackId);
  return (
    <div class="candbar" role="toolbar" aria-label="候選">
      <div class="candbar-main">
      <div class="candbar-row">
        <button type="button" class="cand-label" onClick={onAdjust} data-panel-toggle title="調整">
          <Icon name={isDice ? 'dice' : 'stamp'} size={18} />
          <span>{persName}</span>
          <small>{track?.name}{b.newTracks.length ? '（新）' : ''} · {s.timbreName(track?.patchId ?? '')}</small>
        </button>
        {c.cards.length > 0 && (
          <div class="cards" aria-label="留住的候選">
            {c.cards.map((k, i) => (
              <button type="button" class={`card-thumb${k.built === b ? ' is-active' : ''}`} onClick={() => s.restoreCard(i)} title="換回這一筆">
                <ContourGlyph events={k.built.notes.map((n) => ({ tick: n.startTick, dur: n.durationTicks, pitch: n.pitch, vel: n.velocity }))} length={k.built.end - k.built.start} w={44} h={20} />
              </button>
            ))}
          </div>
        )}
        <button type="button" class="chip" onClick={() => s.reroll()}><Icon name="dice" size={18} /><span>{isDice ? '再來一筆' : '變體'}</span></button>
        {isDice && <button type="button" class="chip" onClick={() => s.keepCard()}><Icon name="pin" size={18} /><span>留住</span></button>}
        <button type="button" class="chip" onClick={() => s.auditionCandidate('solo')} disabled={s.playing}><Icon name="play" size={18} /><span>只聽這筆</span></button>
        <button type="button" class="chip" onClick={() => (s.playing ? s.pause() : s.auditionCandidate('context'))}><Icon name={s.playing ? 'pause' : 'loop'} size={18} /><span>{s.playing ? '暫停' : '一起聽'}</span></button>
        <span class="candbar-sep" />
        <button type="button" class="chip" onClick={() => s.nudgeCandidate(-1, 0)}><Icon name="left" size={18} /><span>早</span></button>
        <button type="button" class="chip" onClick={() => s.nudgeCandidate(1, 0)}><Icon name="right" size={18} /><span>晚</span></button>
        <button type="button" class="chip" onClick={() => s.nudgeCandidate(0, 1)}><Icon name="up" size={18} /><span>高</span></button>
        <button type="button" class="chip" onClick={() => s.nudgeCandidate(0, -1)}><Icon name="down" size={18} /><span>低</span></button>
        {!isDice && (
          <>
            <button type="button" class="chip" onClick={() => s.adjustCandidate({ stretch: Math.min(4, (c.spec as { stretch: number }).stretch * 2) })}><Icon name="stretch" size={18} /><span>拉長</span></button>
            <button type="button" class="chip" onClick={() => s.adjustCandidate({ stretch: Math.max(0.25, (c.spec as { stretch: number }).stretch / 2) })}><Icon name="squeeze" size={18} /><span>縮短</span></button>
            <button type="button" class="chip" onClick={() => s.adjustCandidate({ mirrorPitch: !(c.spec as { mirrorPitch: boolean }).mirrorPitch })}><Icon name="flipv" size={18} /><span>上下翻</span></button>
            <button type="button" class="chip" onClick={() => s.adjustCandidate({ mirrorTime: !(c.spec as { mirrorTime: boolean }).mirrorTime })}><Icon name="fliph" size={18} /><span>倒轉</span></button>
          </>
        )}
      </div>
      <div class="candbar-actions">
        <button type="button" class="chip" onClick={() => s.cancelCandidate()}><Icon name="close" size={18} /><span>取消</span></button>
        <button type="button" class="chip chip-ink" onClick={() => s.acceptCandidate()} disabled={c.stale}><Icon name="check" size={18} /><span>採用</span></button>
      </div>
      </div>
      {(b.overlapCount > 0 || b.message || c.stale) && (
        <div class="candbar-note" role="status">
          {c.stale && <><span>速度、色票或磁力改變了，這筆候選可能已經不合適。</span><button type="button" class="pill" onClick={() => s.regenerateStale()}>重新產生</button><button type="button" class="pill" onClick={() => s.acceptCandidate()}>採用原樣</button></>}
          {!c.stale && b.message && <span>{b.message}</span>}
          {!c.stale && b.overlapCount > 0 && (
            <>
              <span>和原本 {b.overlapCount} 個音重疊：</span>
              <Segmented label="重疊時" class="seg-overlap" value={c.spec.overlap} onChange={(v) => s.setCandidateOverlap(v)} options={[{ value: 'layer', label: '疊加', art: <OverlapGlyph mode="layer" /> }, { value: 'replace', label: '取代', art: <OverlapGlyph mode="replace" /> }]} />
              {isDice && <button type="button" class="pill" onClick={() => s.adjustCandidate({ start: undefined })}>移到空白處</button>}
            </>
          )}
          {!c.stale && (b.message?.includes('延長') || b.message?.includes('沒有足夠')) && <button type="button" class="pill" onClick={() => s.extendClipForCandidate()}><Icon name="extend" size={14} /> 延長片段</button>}
        </div>
      )}
    </div>
  );
}

function MyStamps({ onPlaced }: { onPlaced: () => void }) {
  const s = useStudio();
  const [name, setName] = useState('');
  const [role, setRole] = useState<StampRole>('lead');
  const fileRef = useRef<HTMLInputElement>(null);
  const hasSel = s.sel.size > 0;
  return (
    <>
      <section>
        <h3>收藏選取的音</h3>
        {hasSel ? (
          <>
            <input class="textfield stamp-name-input" value={name} placeholder="幫它取個名字" maxLength={40} aria-label="印章名稱" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
            <Segmented label="角色" value={role} onChange={setRole} options={(['lead', 'bg', 'deco', 'form'] as StampRole[]).map((r) => ({ value: r, label: ROLE_NAMES[r] }))} />
            <button type="button" class="btn btn-ink" onClick={() => { s.saveSelectionAsStamp(name.trim() || `我的印章 ${s.privateStamps.length + 1}`, role); setName(''); }}><Icon name="save" size={18} /><span>收藏成印章（{s.sel.size} 個音）</span></button>
          </>
        ) : <p class="panel-note">用「選取」工具框起喜歡的幾個音，就能在這裡收藏。小數音高、滑音、力度和不在格子上的時間都會原樣保存。</p>}
      </section>
      <div class="my-stamps">
        {s.privateStamps.map((st) => (
          <div class="my-stamp">
            <div class="my-stamp-head">
              <TextField value={st.name} label="印章名稱" maxLength={40} onCommit={(v) => s.renameStamp(st, v)} class="track-name" />
              <span class="track-meta">{ROLE_NAMES[st.role]} · {st.events.length} 個音</span>
            </div>
            <ContourGlyph events={st.events.map((e) => ({ tick: e.t, dur: e.d, pitch: e.p, vel: e.v }))} length={st.lengthTicks} w={120} />
            <div class="row-2">
              <button type="button" class="pill" title="完全照收藏時的音高與節奏" onClick={() => { s.placePrivate(st, 'exact'); onPlaced(); }}>原樣放入</button>
              <button type="button" class="pill" title="輪廓跟著目前的色票走，微分音與滑音保留" onClick={() => { s.placePrivate(st, 'context'); onPlaced(); }}>隨目前音樂</button>
              <IconButton icon="copy" label="複製" size="sm" onClick={() => s.duplicateStamp(st)} />
              <IconButton icon="download" label="分享成 .wild.json" size="sm" onClick={() => { const f = s.shareStamp(st); download(f.name, f.blob); }} />
              <IconButton icon="trash" label="刪除" size="sm" onClick={() => s.removeStamp(st)} />
            </div>
          </div>
        ))}
      </div>
      <div class="row-2">
        <button type="button" class="pill" disabled={!s.privateStamps.length} onClick={() => { const f = s.exportStampLibrary(); download(f.name, f.blob); }}>備份印章庫</button>
        <button type="button" class="pill" onClick={() => fileRef.current?.click()}>匯入備份</button>
        <input ref={fileRef} type="file" accept=".json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) f.text().then((t) => s.importStampLibrary(t)); (e.currentTarget as HTMLInputElement).value = ''; }} />
      </div>
    </>
  );
}

export function SketchPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStudio();
  const cur = sketchById(s.sketchId);
  return (
    <Panel open={open} onClose={onClose} title="音樂底稿" class="panel-sketch" anchor="rail">
      <p class="panel-note">像畫畫的鉛筆草稿：只在畫布上標出「哪裡可以有主角、哪裡回應、哪裡留白」，不會發出聲音，也不會改動你的音。</p>
      <div class="sketch-grid">
        {SKETCHES.map((sk) => (
          <button type="button" class={`use-btn sketch-btn${cur?.id === sk.id ? ' is-active' : ''}`} aria-pressed={cur?.id === sk.id} onClick={() => s.setSketch(cur?.id === sk.id ? null : sk.id)}>
            <SketchGlyph sk={sk} />
            <span>{sk.name}</span>
            <small>{sk.hint}</small>
          </button>
        ))}
      </div>
      {cur && (
        <section>
          <h3>{cur.name}</h3>
          {cur.sections.map((sec, i) => (
            <div class="row-2 sketch-row">
              <span class="row-label">{sec.label}</span>
              {sec.demo ? <button type="button" class="pill" onClick={() => { s.sketchDemo(i); onClose(); }}>聽一段示範</button> : <span class="track-meta">{sec.kind === 'rest' ? '刻意留白' : '用印章或自己畫'}</span>}
            </div>
          ))}
          <button type="button" class="pill" onClick={() => s.setSketch(null)}>關閉底稿</button>
        </section>
      )}
    </Panel>
  );
}

/**
 * Library Expansion Vol. 01: generation strategies (how a phrase is built —
 * a motif that moves, a question then an answer, a phrase that opens wider…).
 * 「性格骰子」 keeps the original dice. Tapping a strategy rolls a new phrase with it.
 */
function StrategySection({ hasSel }: { hasSel: boolean }) {
  const s = useStudio();
  const [fam, setFam] = useState<string | null>(null);
  const hidden = prefs().hidden;
  const list = STRATEGIES.filter((x) => !hidden.includes(`dice:${x.id}`));
  const fams = [...new Set(list.map((x) => x.family))];
  const cur = s.diceStrategy;
  return (
    <section>
      <h3>生成方式</h3>
      <div class="stamp-families" role="radiogroup" aria-label="生成方式的種類">
        <button type="button" role="radio" aria-checked={!cur} class={`pill pill-sm${!cur ? ' is-active' : ''}`} onClick={() => { s.diceStrategy = null; s.emit(); }}>性格骰子</button>
        {fams.map((f) => <button type="button" class={`pill pill-sm${fam === f ? ' is-active' : ''}`} aria-pressed={fam === f} onClick={() => setFam(fam === f ? null : f)}>{DICE_FAMILIES[f] ?? f}</button>)}
      </div>
      {(fam || cur) && (
        <div class="strategy-list">
          {list.filter((x) => (fam ? x.family === fam : x.id === cur)).map((x) => {
            const needs = x.refUse === 'required' && !hasSel;
            return (
              <button type="button" class={`strategy${cur === x.id ? ' is-active' : ''}`} aria-pressed={cur === x.id} disabled={needs} title={needs ? '先選一段旋律' : x.hint}
                onClick={() => { s.diceStrategy = x.id; s.emit(); void s.rollDice('inspire', x.id); }} data-strategy={x.id}>
                <strong>{x.name}</strong><small>{needs ? '先選一段旋律' : x.hint}</small>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

