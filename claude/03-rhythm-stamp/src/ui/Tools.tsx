/** The right-hand tools: 印章 · 雕塑 · 家族 · 聲音 · 音樂. Each change is previewed (candidate) or one Undo step. */
import { useRef, useState } from 'preact/hooks';
import { Segmented, Slider, Switch } from '@core/ui/controls';
import { GROOVES } from '@core/domain/grooves';
import { allStamps, STAMP_FAMILIES, type StampFamily } from '../model/stamps';
import { DYNAMICS, applySwing, hushRange, quantize, shapeDynamics, shiftAccents, thicken, thin, varyLastBeat, QUANTIZE_PRESETS, type ScopeOpts } from '../model/sculpt';
import { KITS, ROLE_NAMES, SOUND_GROUPS, SOUND_NAMES, rowOrderUsed } from '../model/kits';
import { familyOf } from '../model/family';
import { BAR, FAMILY_NAMES, type Pattern } from '../model/types';
import { breath, endingFill, FEELS, feelOf, heartSame, laidBack, onlyInRange, oneMore, rotate, ROLE_SWAPS, rush, smallVariation, swapRole, swingABit } from '../model/advanced';
import { CONTOURS, THREE_SETS, type Gate, type PitchPath } from '../model/melody';
import { NOTE_NAMES } from '@core/domain/scales';
const pitchName = (m: number) => `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
import { download } from '../app/store';
import { rhythm, useRhythm, type CandOption, type ToolTab } from '../app/store';
import { IBtn, Icon, PatternThumb, RoleMark, StampThumb } from './glyphs';
import { player } from '../audio/player';

export function Tools() {
  const s = useRhythm();
  const tabs: Array<{ id: ToolTab; label: string; icon: string }> = [
    { id: 'stamps', label: '印章', icon: 'stamp' },
    { id: 'sculpt', label: '雕塑', icon: 'chisel' },
    { id: 'family', label: '家族', icon: 'tree' },
    { id: 'melody', label: '長旋律', icon: 'sprout' },
    { id: 'mix', label: '聲音', icon: 'sliders' },
    { id: 'music', label: '音樂', icon: 'music' },
  ];
  return (
    <aside class="tools" aria-label="工具">
      <div class="tool-tabs" role="tablist">
        {tabs.map((t) => (
          <button type="button" role="tab" aria-selected={s.tab === t.id} class={`tool-tab${s.tab === t.id ? ' is-active' : ''}`} onClick={() => { s.tab = t.id; s.emit(); }} data-tab={t.id}>
            <Icon name={t.icon} size={18} /><span>{t.label}</span>
          </button>
        ))}
      </div>
      <div class="tool-body">
        {s.tab === 'stamps' && <StampsPanel />}
        {s.tab === 'sculpt' && <SculptPanel />}
        {s.tab === 'family' && <FamilyPanel />}
        {s.tab === 'melody' && <RhythmFirstPanel />}
        {s.tab === 'mix' && <MixPanel />}
        {s.tab === 'music' && <MusicPanel />}
      </div>
    </aside>
  );
}

// ── 印章 ─────────────────────────────────────────────

function StampsPanel() {
  const s = useRhythm();
  const [q, setQ] = useState('');
  const [fam, setFam] = useState<StampFamily | 'fav' | 'mine' | null>(null);
  const mine = s.myStamps;
  const all = [...mine, ...allStamps()];
  const favs = new Set(s.favStamps);
  const query = q.trim();
  const list = all.filter((x) => (fam === 'fav' ? favs.has(x.id) : fam === 'mine' ? x.source.kind === 'mine' : !fam || x.family === fam) && (!query || `${x.name}${x.hint}${STAMP_FAMILIES.find((f) => f.id === x.family)?.name ?? ''}${x.source.kind === 'groove' ? x.source.grooveName : ''}`.includes(query)));
  return (
    <div class="stamps">
      <p class="tool-note">點一個印章，會落在第 <b>{s.cursorBar + 1}</b> 小節（在畫布上方的小節數字點一下可以換）。先聽，喜歡再蓋上。</p>
      <label class="search"><Icon name="search" size={16} /><input type="search" value={q} placeholder="找印章" aria-label="找印章" onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} data-stamp-search /></label>
      <div class="chips" role="radiogroup" aria-label="印章家族">
        <button type="button" role="radio" aria-checked={fam === null} class={`rs-chip${fam === null ? ' is-on' : ''}`} onClick={() => setFam(null)}>全部 {all.length}</button>
        <button type="button" role="radio" aria-checked={fam === 'fav'} class={`rs-chip${fam === 'fav' ? ' is-on' : ''}`} onClick={() => setFam('fav')}><Icon name="starOn" size={12} />收藏 {favs.size}</button>
        <button type="button" role="radio" aria-checked={fam === 'mine'} class={`rs-chip${fam === 'mine' ? ' is-on' : ''}`} onClick={() => setFam('mine')} data-family="mine">我的 {mine.length}</button>
        {STAMP_FAMILIES.map((f) => <button type="button" role="radio" aria-checked={fam === f.id} title={f.hint} class={`rs-chip${fam === f.id ? ' is-on' : ''}`} onClick={() => setFam(f.id)} data-family={f.id}>{f.name}</button>)}
      </div>
      <div class="row-wrap my-stamp-acts">
        <button type="button" class="pill" disabled={!s.sel.size} onClick={() => s.stampFromSelection()} data-act="stamp-from-sel"><Icon name="stamp" size={14} />{s.sel.size ? `選取的 ${s.sel.size} 下收成印章` : '選取幾下就能收成印章'}</button>
        <button type="button" class="pill" disabled={!s.pattern.hits.some((h) => h.tick >= s.cursorBar * BAR && h.tick < (s.cursorBar + 1) * BAR)} onClick={() => s.stampFromBar()} data-act="stamp-from-bar">第 {s.cursorBar + 1} 小節收成印章</button>
      </div>
      {!list.length && <p class="tool-note">{fam === 'fav' ? '還沒有收藏：在印章上按星星。' : fam === 'mine' ? '還沒有自己的印章：選取幾下、整個小節，或在左邊的錄音旁按印章。' : '找不到這樣的印章。'}</p>}
      <div class="stamp-list">
        {list.map((x) => {
          const on = s.candidate?.kind === 'stamp' && s.candidate.title.includes(`「${x.name}」`);
          return (
            <div class={`scard${on ? ' is-on' : ''}`} data-stamp={x.id}>
              <button type="button" class="scard-main" onClick={() => s.previewStamp(x)} title={x.hint}>
                <span class="scard-name">{x.name}</span>
                <StampThumb s={x} />
                <span class="scard-hint">{x.hint}</span>
                <span class="scard-src">{x.source.kind === 'mine' ? `我的 · ${x.source.from === 'take' ? `取自「${x.source.take}」` : `取自「${x.source.pattern}」`} · ${x.source.work}` : `${STAMP_FAMILIES.find((f) => f.id === x.family)?.name} · ${x.lengthTicks / 960} 拍${x.source.kind === 'groove' ? ` · 取自「${x.source.grooveName}」` : ''}`}</span>
              </button>
              {x.source.kind === 'mine'
                ? <IBtn icon="trash" label="從我的印章拿掉" size="sm" onClick={() => s.removeMyStamp(x.id)} class="scard-fav" data="my-stamp-remove" />
                : <IBtn icon={favs.has(x.id) ? 'starOn' : 'star'} label={favs.has(x.id) ? '取消收藏' : '收藏'} size="sm" pressed={favs.has(x.id)} onClick={() => s.toggleFav(x.id)} class="scard-fav" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── 雕塑 ─────────────────────────────────────────────

function scopeOf(): ScopeOpts {
  const s = rhythm;
  const locked = new Set(s.work.voices.filter((v) => v.locked).map((v) => v.id));
  return { ids: s.sel.size ? new Set(s.sel) : undefined, lockedVoices: locked.size ? locked : undefined };
}

function sculpt(title: string, label: string, make: (base: Pattern, params: Record<string, number | string>) => CandOption[], params: Record<string, number | string> = {}) {
  const s = rhythm;
  const base = s.pattern;
  const options = make(base, params);
  if (!options.length) { s.say('這段節奏裡沒有可以這樣改的地方。'); return; }
  s.setCandidate({ kind: 'sculpt', title: `${title}${s.sel.size ? `（選取的 ${s.sel.size} 下）` : ''}`, base, baseRev: s.rev, options, index: 0, listen: 'B', params, remake: make, label });
}

export function SculptPanel() {
  const s = useRhythm();
  const p = s.pattern;
  const empty = !p.hits.length;
  const quant = () => sculpt('整理時間', '整理時間', (b, pr) => {
    const grid = Number(pr.grid) || 240;
    const st = Number(pr.strength) / 100;
    const r = quantize(b, grid, st, scopeOf());
    return [{ id: 'q', label: `${Math.round(st * 100)}%`, note: `${r.moved} 下移動${r.merged ? `，${r.merged} 下撞在一起合成一下` : ''}。永遠從原本的時間算起。`, pattern: r.p }];
  }, { strength: 40, grid: s.gridTicks || 240 });
  const swing = () => sculpt('搖擺', '搖擺', (b, pr) => {
    const grid = (Number(pr.grid) === 240 ? 240 : 480) as 240 | 480;
    const r = Number(pr.ratio) / 100;
    return [{ id: 'sw', label: `${Math.round(r * 100)}%`, note: r <= 0.5 ? '直的：長短一樣' : `每兩個${grid === 480 ? '八分' : '十六分'}音符，前面的長、後面的短。不會重複疊加。`, pattern: applySwing(b, grid, r, scopeOf()) }];
  }, { ratio: 62, grid: 480 });
  const density = () => sculpt('疏密', '疏密', (b, pr) => {
    const a = Number(pr.amount) / 100;
    const keep = pr.core !== 'off';
    if (a < 0) { const r = thin(b, s.work.voices, -a, scopeOf(), keep); return [{ id: 'd', label: `疏 ${Math.round(-a * 100)}%`, note: `拿掉 ${r.removed} 下${keep ? '，大鼓和主要的小鼓留著' : ''}`, pattern: r.p }]; }
    const r = thicken(b, s.work.voices, a, scopeOf());
    return [{ id: 'd', label: `密 ${Math.round(a * 100)}%`, note: `加上 ${r.added} 下有作用的小聲音`, pattern: r.p }];
  }, { amount: -30, core: 'on' });
  const dyn = () => sculpt('力度形狀', '力度', (b) => DYNAMICS.map((d) => ({ id: d.id, label: d.name, note: d.hint, pattern: shapeDynamics(b, s.work.voices, d.id, scopeOf()) })));
  const small = () => sculpt('小改變', '小改變', (b) => {
    const bar = s.cursorBar;
    return [
      { id: 'last', label: '最後一拍換個說法', note: '只改最後一拍，前面都一樣', pattern: varyLastBeat(b, s.work.voices, scopeOf()) },
      { id: 'later', label: '重音往後移', note: '強的那下晚一格', pattern: shiftAccents(b, 1, scopeOf()) },
      { id: 'earlier', label: '重音往前移', note: '強的那下早一格', pattern: shiftAccents(b, -1, scopeOf()) },
      { id: 'hush', label: `第 ${bar + 1} 小節先安靜`, note: s.sel.size ? '選取的聲音在這小節變安靜（還在）' : '這小節除了大鼓都變安靜（還在）', pattern: hushRange(b, bar * BAR, (bar + 1) * BAR, s.sel.size ? new Set(b.hits.filter((h) => s.sel.has(h.id)).map((h) => h.voiceId)) : new Set(s.work.voices.filter((v) => v.role !== 'kick').map((v) => v.id))) },
    ];
  });
  const c = s.candidate?.kind === 'sculpt' ? s.candidate : null;
  return (
    <div class="sculpt">
      <p class="tool-note">{s.sel.size ? `只改選取的 ${s.sel.size} 下。` : '改整段（先在畫布上選取，就只改那幾下）。'}先聽 B，再決定要不要。</p>
      <section class="sc-sec">
        <h3>整理時間</h3>
        <div class="row-wrap">
          {QUANTIZE_PRESETS.map((q) => <button type="button" class="pill" disabled={empty} onClick={() => { quant(); rhythm.setCandParam('strength', Math.round(q.strength * 100)); }} data-q={q.id}>{q.name}</button>)}
        </div>
        {c?.title.startsWith('整理時間') && (
          <>
            <Slider label="強度" value={Number(c.params?.strength ?? 40)} min={0} max={100} step={1} valueText={`${c.params?.strength}%`} left="原始" right="整齊" onInput={(v) => s.setCandParam('strength', v)} />
            <Segmented label="往哪個格子" value={Number(c.params?.grid ?? 240)} onChange={(v) => s.setCandParam('grid', v)} options={[{ value: 480, label: '1/8' }, { value: 240, label: '1/16' }, { value: 320, label: '1/8 三連' }, { value: 160, label: '1/16 三連' }]} />
          </>
        )}
      </section>
      <section class="sc-sec">
        <h3>搖擺</h3>
        <button type="button" class="pill" disabled={empty} onClick={swing} data-act="swing">試試搖擺</button>
        {c?.title.startsWith('搖擺') && (
          <>
            <Slider label="長短比" value={Number(c.params?.ratio ?? 62)} min={50} max={75} step={1} valueText={`${c.params?.ratio}%`} left="直" right="很晃" onInput={(v) => s.setCandParam('ratio', v)} />
            <Segmented label="哪種音符" value={Number(c.params?.grid ?? 480)} onChange={(v) => s.setCandParam('grid', v)} options={[{ value: 480, label: '八分' }, { value: 240, label: '十六分' }]} />
          </>
        )}
      </section>
      <section class="sc-sec">
        <h3>疏密</h3>
        <button type="button" class="pill" disabled={empty} onClick={density} data-act="density">試試疏密</button>
        {c?.title.startsWith('疏密') && (
          <>
            <Slider label="疏 ↔ 密" value={Number(c.params?.amount ?? -30)} min={-100} max={100} step={5} left="疏" right="密" valueText={`${c.params?.amount}`} onInput={(v) => s.setCandParam('amount', v)} />
            <Switch checked={c.params?.core !== 'off'} label="保留骨架" hint="大鼓和主要的小鼓不拿掉" onChange={(v) => s.setCandParam('core', v ? 'on' : 'off')} />
          </>
        )}
      </section>
      <section class="sc-sec">
        <h3>力度和小改變</h3>
        <div class="row-wrap">
          <button type="button" class="pill" disabled={empty} onClick={dyn} data-act="dynamics">力度形狀</button>
          <button type="button" class="pill" disabled={empty} onClick={small} data-act="small">小改變</button>
          <button type="button" class="pill" disabled={p.lengthTicks <= BAR || empty} onClick={() => s.repeatBar()} data-act="repeat-bar">第 {s.cursorBar + 1} 小節重複到其他小節</button>
          <button type="button" class="pill" disabled={!p.hits.some((h) => h.raw !== undefined)} onClick={() => s.restoreSel()} data-act="restore">回到原本敲的時間</button>
        </div>
      </section>
      <AdvancedSculpt />
      <section class="sc-sec">
        <h3>鎖住的聲音</h3>
        <p class="tool-note">鎖住的聲音，整理、搖擺、疏密都不會動它。</p>
        <div class="row-wrap">
          {rowOrderUsed(s.work.voices, p).map((v) => {
            const on = !!v.locked;
            return <button type="button" class={`rs-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => s.setVoice(v.id, { locked: !on })} data-lock={v.id}>{on && <Icon name="lock" size={12} />}{v.name}</button>;
          })}
        </div>
      </section>
    </div>
  );
}

/** §7.2 進階 + §8 感覺: each a candidate (A = before, B = after), from the same source, never permanent until 採用. */
function AdvancedSculpt() {
  const s = useRhythm();
  const p = s.pattern;
  const empty = !p.hits.length;
  const V = s.work.voices;
  const bar = s.cursorBar;
  const where = (b: Pattern, q: Pattern, pr: Record<string, number | string>) => (pr.where === 'bar' ? onlyInRange(b, q, bar * BAR, (bar + 1) * BAR) : q);
  const ops: Array<{ id: string; name: string; hint: string; run: () => void }> = [
    { id: 'laid-back', name: '稍微靠後', hint: '二、四拍的小鼓、拍手晚一點', run: () => sculpt('稍微靠後', '稍微靠後', (b, pr) => { const r = laidBack(b, V, Number(pr.amount), scopeOf(), pr.edge === 'wrap' ? 'wrap' : 'clamp'); return [{ id: 'lb', label: `晚 ${pr.amount} tick`, note: `${r.moved} 下往後（最多 60 tick，約 1/64 拍子）`, pattern: where(b, r.p, pr) }]; }, { amount: 30 }) },
    { id: 'rush', name: '急著往前', hint: '選取的幾下（沒選就是鈸）早一點', run: () => sculpt('急著往前', '急著往前', (b, pr) => { const r = rush(b, V, Number(pr.amount), scopeOf(), pr.edge === 'wrap' ? 'wrap' : 'clamp'); return [{ id: 'ru', label: `早 ${pr.amount} tick`, note: `${r.moved} 下往前${pr.edge === 'wrap' ? '（越過開頭的折到結尾）' : '（不會早過開頭）'}`, pattern: where(b, r.p, pr) }]; }, { amount: 18, edge: 'clamp' }) },
    { id: 'swing-bit', name: '搖擺一下', hint: '輕輕的 58%，照這段用的音符', run: () => sculpt('搖擺一下', '搖擺一下', (b, pr) => { const r = swingABit(b, scopeOf()); return [{ id: 'sb', label: '58%', note: `${r.grid === 240 ? '十六分' : '八分'}音符前長後短；不會疊加兩次`, pattern: where(b, r.p, pr) }]; }) },
    { id: 'breath', name: '留一口氣', hint: `第 ${bar + 1} 小節的尾巴只留骨架`, run: () => sculpt('留一口氣', '留一口氣', (b) => [
      { id: 'beat', label: '最後一拍', ...(() => { const r = breath(b, V, bar * BAR + 3 * 960, (bar + 1) * BAR, scopeOf()); return { note: `拿掉 ${r.removed} 下（大鼓、二四拍小鼓留著）`, pattern: r.p }; })() },
      { id: 'half', label: '後半小節', ...(() => { const r = breath(b, V, bar * BAR + 2 * 960, (bar + 1) * BAR, scopeOf()); return { note: `拿掉 ${r.removed} 下`, pattern: r.p }; })() },
    ]) },
    { id: 'one-more', name: '多說一句', hint: '找一個聲音在小鼓後面回話', run: () => sculpt('多說一句', '多說一句', (b, pr) => { const r = oneMore(b, V, scopeOf()); return [{ id: 'om', label: r.voice ? `${r.voice.name}回話` : '沒有可以回話的聲音', note: `加 ${r.added} 下，落在二、四拍後面的十六分音符`, pattern: where(b, r.p, pr) }]; }) },
    { id: 'heart-same', name: '心跳不變', hint: '大鼓一下都不動，其他換', run: () => sculpt('心跳不變', '心跳不變', (b) => [
      { id: 'hats', label: '鈸換走法', note: '鈸的重音晚一格，每小節最後一個八分音符打開', pattern: heartSame(b, V, 'hats', scopeOf()) },
      { id: 'snare', label: '小鼓多說話', note: '二、四拍前加鬼音，最後一拍換筒鼓', pattern: heartSame(b, V, 'snare', scopeOf()) },
      { id: 'sparse', label: '鈸變少', note: '鈸只留在拍子上，鼓邊在第四拍後半回一下', pattern: heartSame(b, V, 'sparse', scopeOf()) },
    ]) },
    { id: 'swap', name: '交換角色', hint: '節奏不變，換一種樂器打', run: () => sculpt('交換角色', '交換角色', (b) => ROLE_SWAPS.map((x) => ({ x, r: swapRole(b, V, x.from, x.to, scopeOf()) })).filter((y) => y.r).map(({ x, r }) => ({ id: `${x.from}>${x.to}`, label: x.label, note: `${r!.moved} 下，時間和力度都不變`, pattern: r!.p }))) },
    { id: 'rotate', name: '移動重心', hint: '同一段節奏，從別的地方開始', run: () => sculpt('移動重心', '移動重心', (b) => [
      { id: 'r16', label: '晚一個十六分', note: '整段往後轉 1/16（越過結尾的從開頭出來）', pattern: rotate(b, 240, scopeOf()) },
      { id: 'r8', label: '晚一個八分', note: '整段往後轉 1/8', pattern: rotate(b, 480, scopeOf()) },
      { id: 'r4', label: '晚一拍', note: '整段往後轉一拍', pattern: rotate(b, 960, scopeOf()) },
    ]) },
    { id: 'small-var', name: '小小變奏', hint: `第 ${bar + 1} 小節只改一個地方`, run: () => sculpt('小小變奏', '小小變奏', (b) => [
      { id: 'open', label: '打開一下鈸', ...(() => { const r = smallVariation(b, V, bar, 'open', scopeOf()); return { note: r.changed ? '最後一個反拍的閉合鈸變開放鈸' : '這小節沒有可以打開的鈸', pattern: r.p }; })() },
      { id: 'kick', label: '大鼓切分', ...(() => { const r = smallVariation(b, V, bar, 'kick', scopeOf()); return { note: r.changed ? '最接近第三拍的大鼓晚一個十六分' : '這小節沒有大鼓', pattern: r.p }; })() },
      { id: 'swell', label: '鈸漸強', ...(() => { const r = smallVariation(b, V, bar, 'swell', scopeOf()); return { note: `${r.changed} 下鈸從輕到重`, pattern: r.p }; })() },
    ]) },
    { id: 'end-fill', name: '結尾過門', hint: '最後半小節或一小節帶到下一段', run: () => sculpt('結尾過門', '結尾過門', (b) => [
      { id: 'half', label: '最後半小節', note: '十六分音符的小鼓漸強，兩下筒鼓收尾（鈸先停）', pattern: endingFill(b, V, 'half', scopeOf()) },
      { id: 'bar', label: '最後一小節', note: '小鼓八分音符，最後一拍變十六分，越來越強', pattern: endingFill(b, V, 'bar', scopeOf()) },
      { id: 'beat', label: '最後一拍', note: '小鼓加筒鼓往下走', pattern: endingFill(b, V, 'beat', scopeOf()) },
    ]) },
  ];
  const feels = () => sculpt('感覺', '換一種感覺', (b, pr) => FEELS.map((f) => ({ id: f.id, label: f.name, note: `${f.how}${pr.where === 'bar' ? `（只用在第 ${bar + 1} 小節）` : ''}`, pattern: where(b, feelOf(b, V, f.id, scopeOf()), pr) })), { where: 'all' });
  const c = s.candidate?.kind === 'sculpt' ? s.candidate : null;
  const tunable = c && (c.title.startsWith('稍微靠後') || c.title.startsWith('急著往前'));
  const scoped = c && ['稍微靠後', '急著往前', '搖擺一下', '多說一句', '感覺'].some((t) => c.title.startsWith(t));
  return (
    <>
      <section class="sc-sec" data-sec="advanced">
        <h3>進階</h3>
        <div class="adv-grid">
          {ops.map((o) => <button type="button" class="adv-btn" disabled={empty} onClick={o.run} data-adv={o.id}><b>{o.name}</b><small>{o.hint}</small></button>)}
        </div>
        {tunable && <Slider label={c!.title.startsWith('稍微靠後') ? '晚多少' : '早多少'} value={Number(c!.params?.amount ?? 20)} min={0} max={c!.title.startsWith('稍微靠後') ? 60 : 40} step={2} valueText={`${c!.params?.amount} tick`} onInput={(v) => s.setCandParam('amount', v)} />}
        {c?.title.startsWith('急著往前') && <Segmented label="越過開頭" value={String(c.params?.edge ?? 'clamp')} onChange={(v) => s.setCandParam('edge', v)} options={[{ value: 'clamp', label: '停在開頭' }, { value: 'wrap', label: '折到結尾' }]} />}
      </section>
      <section class="sc-sec" data-sec="feel">
        <h3>感覺</h3>
        <p class="tool-note">緊緻、慵懶、彈跳、輕盈、極簡、劇烈、奇異：每一種都是看得到的改變（時間、力度、疏密、樂器），在下一小節切換比較。</p>
        <button type="button" class="pill" disabled={empty} onClick={feels} data-act="feels">換一種感覺聽聽</button>
        {scoped && <Segmented label="用在哪裡" value={String(c!.params?.where ?? 'all')} onChange={(v) => s.setCandParam('where', v)} options={[{ value: 'all', label: '整段' }, { value: 'bar', label: `只有第 ${bar + 1} 小節` }]} />}
      </section>
    </>
  );
}

// ── 家族 ─────────────────────────────────────────────

function FamilyPanel() {
  const s = useRhythm();
  const fam = familyOf(s.work.patterns, s.work.activeId);
  const others = s.work.patterns.filter((p) => !fam.includes(p));
  const playing = s.drums.kind === 'pattern' ? s.drums.id : null;
  const card = (p: Pattern) => (
    <div class={`fcard${p.id === s.work.activeId ? ' is-active' : ''}${playing === p.id ? ' is-heard' : ''}`} data-pattern={p.id} style={{ marginLeft: `${depth(p) * 14}px` }}>
      <button type="button" class="fcard-main" onClick={() => s.setActive(p.id)}>
        <span class="fcard-name">{p.name}</span>
        <span class="fcard-role">{[p.name === FAMILY_NAMES[p.familyRole] ? '' : FAMILY_NAMES[p.familyRole], p.lineage?.label ?? ''].filter(Boolean).map((x) => `${x} · `).join('')}{p.lengthTicks / BAR} 小節 · {p.hits.length} 下</span>
        <PatternThumb p={p} voices={s.work.voices} w={210} h={30} />
      </button>
      <div class="fcard-acts">
        <IBtn icon="ear" label={playing === p.id ? '回到正在編輯的' : '下一小節換成這段聽聽'} size="sm" pressed={playing === p.id} onClick={() => { if (!s.playing) void s.play(); s.pickDrums(playing === p.id ? { kind: 'mine' } : { kind: 'pattern', id: p.id }); }} />
        <IBtn icon="trash" label="刪掉" size="sm" disabled={s.work.patterns.length <= 1} onClick={() => void s.deletePattern(p.id)} />
      </div>
    </div>
  );
  const depth = (p: Pattern) => { let d = 0, cur = p; while (cur.parentId && d < 4) { const up = s.work.patterns.find((x) => x.id === cur.parentId); if (!up) break; cur = up; d++; } return d; };
  return (
    <div class="family">
      <p class="tool-note">從「{s.familyRoot(s.pattern).name}」長出不同段落用的鼓。原版永遠不會被改。</p>
      <div class="row-wrap">
        {(['quiet', 'peak', 'fill', 'ending'] as const).map((r) => <button type="button" class="pill" disabled={!s.familyRoot(s.pattern).hits.length} onClick={() => s.makeVersion(r)} data-make={r}>長出{FAMILY_NAMES[r]}</button>)}
        <button type="button" class="pill" onClick={() => s.duplicatePattern()} data-act="dup">複製成變體</button>
      </div>
      <div class="fam-list">{fam.map(card)}</div>
      {others.length > 0 && <><h3>其他節奏</h3><div class="fam-list">{others.map(card)}</div></>}
      <ChainBox />
      <h3>再加一段</h3>
      <div class="row-wrap">
        <button type="button" class="pill" onClick={() => s.addEmptyPattern()}>空白的一段</button>
      </div>
      <GroovePicker onPick={(id) => s.newPatternFromGroove(id)} />
    </div>
  );
}

export function GroovePicker({ onPick, limit = 80 }: { onPick: (id: string) => void; limit?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div class="gpick">
      <button type="button" class="link-btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '收起鼓點素材庫' : `從鼓點素材庫加一段（${GROOVES.length} 種）`}</button>
      {open && <div class="rs-groove-grid">{GROOVES.slice(0, limit).map((g) => <button type="button" class="groove-chip" title={g.feel} onClick={() => onPick(g.id)} data-groove={g.id}><span>{g.name}</span><small>{g.suggestedBpm}</small></button>)}</div>}
    </div>
  );
}

// ── 聲音 ─────────────────────────────────────────────

function MixPanel() {
  const s = useRhythm();
  const [pick, setPick] = useState<string | null>(null);
  const used = new Set(s.pattern.hits.map((h) => h.voiceId));
  const voices = s.work.voices.filter((v) => v.pad >= 0 || used.has(v.id)).sort((a, b) => (a.pad < 0 ? 99 : a.pad) - (b.pad < 0 ? 99 : b.pad));
  const peak = useRef(0);
  peak.current = player.peak();
  return (
    <div class="mix">
      <h3>鼓組</h3>
      <div class="kit-row" role="radiogroup" aria-label="鼓組">
        {KITS.map((k) => <button type="button" role="radio" aria-checked={s.work.kitId === k.id} class={`kit-card${s.work.kitId === k.id ? ' is-on' : ''}`} onClick={() => s.setKit(k.id)} data-kit={k.id}><b>{k.name}</b><small>{k.feel}</small></button>)}
      </div>
      <Slider label="總音量" value={s.settings.master ?? 0.7} min={0} max={1} step={0.01} onInput={(v) => s.setPref({ master: v })} />
      <h3>每個聲音</h3>
      <div class="vlist">
        {voices.map((v) => (
          <div class={`vrow${v.mute ? ' is-muted' : ''}`} data-voice={v.id}>
            <div class="vrow-top">
              <RoleMark role={v.role} size={16} />
              <span class="vrow-name">{v.name}{!used.has(v.id) && <small> · 沒用到</small>}</span>
              <button type="button" class="vrow-sound" onClick={() => setPick(pick === v.id ? null : v.id)} aria-expanded={pick === v.id}>{SOUND_NAMES[v.sound]}</button>
              <IBtn icon={v.mute ? 'mute' : 'volume'} label={v.mute ? '取消靜音' : '靜音'} size="sm" pressed={v.mute} onClick={() => s.setVoice(v.id, { mute: !v.mute })} />
              <IBtn icon="solo" label={v.solo ? '取消獨奏' : '獨奏'} size="sm" pressed={v.solo} active={v.solo} onClick={() => s.setVoice(v.id, { solo: !v.solo })} />
              <IBtn icon="record" label={s.recReplace === v.id ? '取消重錄' : '下次錄音只重錄這個聲音'} size="sm" pressed={s.recReplace === v.id} onClick={() => s.setRecReplace(s.recReplace === v.id ? null : v.id)} />
            </div>
            <Slider label="音量" value={v.gain} min={0} max={1} step={0.01} onInput={(x) => s.setVoice(v.id, { gain: x })} />
            {pick === v.id && (
              <div class="sound-pick">
                {SOUND_GROUPS.map((g) => (
                  <div class="sound-group"><small>{g.name}</small>
                    <div class="row-wrap">{g.sounds.map((x) => <button type="button" class={`rs-chip${v.sound === x ? ' is-on' : ''}`} onClick={() => { s.setVoice(v.id, { sound: x }, `${v.name}換成${SOUND_NAMES[x]}`); void s.ensureAudio().then(() => player.audition({ ...v, sound: x })); }}>{SOUND_NAMES[x]}</button>)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <p class="tool-note">{ROLE_NAMES.kick}、{ROLE_NAMES.snare}…每個鼓墊都有一個角色；換聲音不會改變節奏，匯出的節奏檔照樣通用。</p>
      <button type="button" class="link-btn" onClick={() => s.resetPads()}>鼓墊回到鼓組原本的聲音</button>
    </div>
  );
}

// ── 音樂 ─────────────────────────────────────────────

function MusicPanel() {
  const s = useRhythm();
  const a = s.work.accompaniment;
  const file = useRef<HTMLInputElement>(null);
  return (
    <div class="music">
      {a ? (
        <>
          <div class="acc-card">
            <Icon name="music" size={20} />
            <div><b>{a.title}</b><small>{a.wmf.tracks.length} 個聲部 · {a.wmf.notes.length} 個音 · {Math.round((a.wmf.lengthTicks / BAR) * 10) / 10} 小節 · {a.wmf.tempoBpm} BPM{a.source.tool !== 'file' ? ` · 來自 ${a.source.tool}` : ''}</small></div>
          </div>
          <Slider label="音樂音量" value={a.gain} min={0} max={1} step={0.01} onInput={(v) => s.setMusicGain(v)} />
          {a.groove && <p class="tool-note">它原本的鼓（{a.groove.rhythm?.title ?? GROOVES.find((g) => g.id === a.groove!.preset)?.name}）留著：在下方「比較」切換聽。</p>}
          {a.notes?.map((n) => <p class="tool-note">{n}</p>)}
          <div class="row-wrap">
            <button type="button" class="pill" onClick={() => file.current?.click()}>換一首音樂</button>
            <button type="button" class="pill" onClick={() => s.removeAccompaniment()}>拿掉伴奏</button>
          </div>
        </>
      ) : (
        <>
          <p class="tool-note">放一首你在 01／02／04 做的音樂（.wild.json），跟著它敲。音樂只用來聽，不會被改動。</p>
          <button type="button" class="btn btn-ink" onClick={() => file.current?.click()} data-act="import-music"><Icon name="upload" size={18} /><span>匯入音樂</span></button>
        </>
      )}
      <input ref={file} type="file" accept=".json,.wild.json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; if (f) void f.text().then((t) => s.importMusicText(t, f.name)); }} data-music-file />
    </div>
  );
}

/** 連起來聽: A, A, B, 過門 … one after another (or just the join between two). Listening only — the song form lives in 04. */
function ChainBox() {
  const s = useRhythm();
  const ps = s.chainPatterns;
  const heard = s.drums.kind === 'chain' && s.playing ? s.drums.label : null;
  return (
    <section class="chain" data-chain>
      <h3><Icon name="chain" size={16} />連起來聽</h3>
      <p class="tool-note">點下面的名字排順序（同一段可以放好幾次）。只是試聽：歌曲的段落還是在 04 排。</p>
      <div class="row-wrap">{s.work.patterns.map((p) => <button type="button" class="rs-chip" disabled={ps.length >= 12} onClick={() => s.chainAdd(p.id)} data-chain-add={p.id}>+ {p.name}</button>)}</div>
      {ps.length > 0 && (
        <>
          <ol class="chain-list">
            {ps.map((p, i) => (
              <li>
                <span class="chain-item">{p.name}<small>{p.lengthTicks / BAR} 小節</small><button type="button" class="link-btn" aria-label={`拿掉第 ${i + 1} 個`} onClick={() => s.chainRemove(i)}><Icon name="close" size={12} /></button></span>
                {i < ps.length - 1 && <button type="button" class="chain-join" onClick={() => void s.playChain(i)} title="只聽這兩段的交界（前一段最後一小節＋後一段第一小節）" data-chain-join={i}><Icon name="ear" size={14} /></button>}
              </li>
            ))}
          </ol>
          <div class="row-wrap">
            <button type="button" class="btn btn-sm btn-ink" onClick={() => void s.playChain()} data-act="chain-play"><Icon name="play" size={14} /><span>從頭聽（{ps.reduce((n, p) => n + p.lengthTicks / BAR, 0)} 小節）</span></button>
            <button type="button" class="btn btn-sm" onClick={() => void s.exportChainWav({ withMusic: !!s.work.accompaniment, repeats: 1, tail: 'natural' }).then((f) => { if (f) download(f.name, f.blob); })} data-act="chain-wav"><Icon name="download" size={14} /><span>存成 WAV</span></button>
            <button type="button" class="link-btn" onClick={() => s.chainClear()}>清掉</button>
          </div>
          {heard && <p class="tool-note" role="status">正在聽：{heard}</p>}
        </>
      )}
    </section>
  );
}

/** RHYTHM FIRST: the rhythm's time shape becomes a melody; you choose the pitches. */
function RhythmFirstPanel() {
  const s = useRhythm();
  const p = s.pattern;
  const rf = s.rf;
  const [cur, setCur] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const used = rowOrderUsed(s.work.voices, p).filter((v) => p.hits.some((h) => h.voiceId === v.id && !h.muted));
  if (!p.hits.length) return <div class="rf"><p class="tool-note">先敲一段節奏（木魚、拍手、什麼都可以），再回來讓它長成旋律。</p></div>;
  const r = s.rfResult;
  const sel = rf.voiceIds ?? null;
  const toggleVoice = (id: string) => {
    const now = new Set(sel ?? []);
    if (now.has(id)) now.delete(id); else now.add(id);
    s.rfSet({ voiceIds: now.size ? [...now] : null, hitIds: [] });
  };
  const paths: Array<{ value: PitchPath; label: string }> = [{ value: 'same', label: '同一個音' }, { value: 'three', label: '三個音' }, ...(s.work.accompaniment ? [{ value: 'chord' as PitchPath, label: '跟著和聲' }] : []), { value: 'contour', label: '起伏' }];
  const curOnset = r.onsets.find((o) => o.id === cur);
  const curEdit = cur ? rf.edits[cur] ?? {} : {};
  return (
    <div class="rf" data-rf>
      <p class="tool-note">節奏照原樣變成旋律的時間（不會被對齊）；音高你決定。原本的鼓不會改變。</p>
      <section class="sc-sec">
        <h3>哪個聲音當旋律</h3>
        <div class="row-wrap">
          <button type="button" class={`rs-chip${!sel && !rf.hitIds?.length ? ' is-on' : ''}`} onClick={() => s.rfSet({ voiceIds: null, hitIds: [] })} data-rf-voice="all">全部（同時的合成一下）</button>
          {used.map((v) => <button type="button" class={`rs-chip${sel?.includes(v.id) ? ' is-on' : ''}`} onClick={() => toggleVoice(v.id)} data-rf-voice={v.role}>{v.name}</button>)}
          <button type="button" class={`rs-chip${rf.hitIds?.length ? ' is-on' : ''}`} disabled={!s.sel.size} onClick={() => s.rfSet({ hitIds: [...s.sel], voiceIds: null })} data-rf-voice="sel">只用選取的 {s.sel.size} 下</button>
        </div>
      </section>
      <section class="sc-sec">
        <h3>音高從哪裡開始</h3>
        <Segmented label="音高" value={rf.path} onChange={(v: PitchPath) => s.rfSet({ path: v })} options={paths} />
        {rf.path === 'three' && <Segmented label="三個音" value={rf.three} onChange={(v: string) => s.rfSet({ three: v, edits: rf.edits })} options={THREE_SETS.map((x) => ({ value: x.id, label: x.name }))} />}
        {rf.path === 'contour' && <Segmented label="起伏" value={rf.contour} onChange={(v) => s.rfSet({ contour: v, edits: rf.edits })} options={CONTOURS.map((x) => ({ value: x.id, label: x.name }))} />}
        <Segmented label="每個音多長" value={rf.gate} onChange={(v: Gate) => s.rfSet({ gate: v, edits: rf.edits })} options={[{ value: 'legato', label: '連起來' }, { value: 'half', label: '一半' }, { value: 'short', label: '短短的' }]} />
        <div class="row-wrap">
          <IBtn icon="down" label="整體低一點" size="sm" onClick={() => s.rfSet({ center: Math.max(40, rf.center - 5), edits: rf.edits })} />
          <span class="tool-note">中心 {pitchName(rf.center)}</span>
          <IBtn icon="up" label="整體高一點" size="sm" onClick={() => s.rfSet({ center: Math.min(88, rf.center + 5), edits: rf.edits })} />
        </div>
      </section>
      <section class="sc-sec">
        <h3>一個一個改（{r.notes.length} 個音）</h3>
        <div class="rf-notes" role="listbox" aria-label="音">
          {r.onsets.map((o) => {
            const e = rf.edits[o.id] ?? {};
            const n = r.notes.find((x) => x.onsetId === o.id);
            return <button type="button" role="option" aria-selected={cur === o.id} class={`rf-note${cur === o.id ? ' is-on' : ''}${e.rest ? ' is-rest' : ''}${e.tie ? ' is-tie' : ''}`} onClick={() => setCur(cur === o.id ? null : o.id)} data-rf-note={o.id}>{e.rest ? '休' : e.tie ? '—' : n ? pitchName(n.pitch) : ''}</button>;
          })}
        </div>
        {curOnset && (
          <div class="row-wrap" data-rf-edit>
            <IBtn icon="up" label="高一個音" size="sm" onClick={() => s.rfEdit(cur!, { step: (curEdit.step ?? 0) + 1, same: false, tie: false, rest: false })} data="rf-up" />
            <IBtn icon="down" label="低一個音" size="sm" onClick={() => s.rfEdit(cur!, { step: (curEdit.step ?? 0) - 1, same: false, tie: false, rest: false })} data="rf-down" />
            <button type="button" class="pill" onClick={() => s.rfEdit(cur!, { same: true, step: 0, tie: false, rest: false })} data-act="rf-same">跟前一個一樣</button>
            <button type="button" class="pill" onClick={() => s.rfEdit(cur!, { tie: true, rest: false })} data-act="rf-tie">延長前一個</button>
            <button type="button" class="pill" onClick={() => s.rfEdit(cur!, { rest: true, tie: false })} data-act="rf-rest">留白</button>
            <button type="button" class="link-btn" onClick={() => s.rfEdit(cur!, null)}>還原</button>
          </div>
        )}
      </section>
      <div class="row-wrap">
        <button type="button" class={`btn btn-sm${s.rfHearing ? ' btn-ink' : ''}`} onClick={() => void s.rfListen(!s.rfHearing)} data-act="rf-listen"><Icon name={s.rfHearing ? 'stop' : 'ear'} size={14} /><span>{s.rfHearing ? '不聽旋律' : '和鼓一起聽'}</span></button>
        <button type="button" class="btn btn-sm btn-ink" disabled={!r.notes.length} onClick={() => void s.rfSendTo01().then((x) => { if (!x.opened) { for (const f of x.files) download(f.name, f.blob); setMsg('已存成 .wild.json：在 01 按「匯入」打開，就能用和聲導引繼續畫。'); } })} data-act="rf-send01"><Icon name="send" size={14} /><span>帶去 01 繼續畫</span></button>
        <button type="button" class="btn btn-sm" disabled={!r.notes.length} onClick={() => { const w = s.rfProject(); download(`${w.title}.wild.json`, new Blob([JSON.stringify(w, null, 2)], { type: 'application/json' })); }} data-act="rf-wmf">存成 .wild.json</button>
        <button type="button" class="btn btn-sm" disabled={!r.notes.length || !!s.busy} onClick={() => void s.rfExportWav().then((f) => download(f.name, f.blob))} data-act="rf-wav">WAV</button>
      </div>
      {msg && <p class="tool-note" role="status">{msg}</p>}
      {s.work.accompaniment && (
        <section class="sc-sec">
          <h3>反過來</h3>
          <p class="tool-note">把伴奏裡旋律的起音拿來當節奏（先聽，喜歡再採用）。</p>
          <button type="button" class="pill" onClick={() => s.rhythmFromMusic('woodblock')} data-act="rhythm-from-music">旋律的節奏 → 木魚</button>
        </section>
      )}
    </div>
  );
}
