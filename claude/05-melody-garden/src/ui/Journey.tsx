/** 樂句旅程 (§9.2): phrases laid end to end — order, repetition, return, rests, an ending. */
import { useState } from 'preact/hooks';
import { useGarden } from '../app/store';
import { layout, journeyLength } from '../engine/journey';
import { revById } from '../engine/garden';
import { BAR, type Revision } from '../engine/types';
import { Btn, Ico, Plant, PlayBtn, barsText } from './parts';

export function JourneyStrip({ big }: { big?: boolean }) {
  const s = useGarden();
  const j = s.journey;
  const [draftOpen, setDraftOpen] = useState(false);
  const g = s.garden;
  if (!j && !big) {
    return (
      <section class="journey is-empty" aria-label="樂句旅程">
        <Ico name="journey" /> <span class="muted">樂句旅程：把喜歡的句子按「放進旅程」排起來，就能長成 4／8／16 小節。</span>
      </section>
    );
  }
  const laid = j ? layout(g, j) : [];
  const total = j ? journeyLength(g, j) : 0;
  return (
    <section class={`journey ${big ? 'is-big' : ''}`} aria-label="樂句旅程">
      <div class="jr-head">
        <h3><Ico name="journey" size={18} /> {j?.title ?? '樂句旅程'}<small>{barsText(total)}</small></h3>
        {j && j.clips.length > 0 && <PlayBtn target={{ kind: 'journey', id: j.id }} label={j.title} text="聽整段" sm />}
        <span class="grow-sp" />
        {g.journeys.length > 1 && (
          <span class="row-wrap">{g.journeys.map((x) => <button type="button" class={`g-chip ${x.id === j?.id ? 'is-active' : ''}`} onClick={() => s.selectJourney(x.id)}>{x.title}</button>)}</span>
        )}
        <Btn sm kind="ghost" icon="plus" onClick={() => s.newJourneyAction()}>新的旅程</Btn>
        <Btn sm kind="ghost" icon="sparkle" disabled={!g.revisions.length} onClick={() => setDraftOpen(!draftOpen)}>排一個草稿</Btn>
      </div>
      {draftOpen && <DraftForm onDone={() => setDraftOpen(false)} />}
      {j && (
        <ol class="jr-strip">
          {laid.map((l, i) => {
            const r = l.clip.revId ? revById(g, l.clip.revId) : null;
            const w = Math.max(56, Math.min(240, (l.len / BAR) * 64));
            return (
              <li class={`clip ${r ? '' : 'is-rest'} ${l.missing ? 'is-missing' : ''}`} style={{ width: `${w}px` }}>
                <div class="clip-top">
                  <b title={l.clip.label}>{l.clip.label}</b>
                  <small>{barsText(l.len)}</small>
                </div>
                {r && big && <Plant mel={r.mel} seedKey={r.id} small width={44} height={64} blind={!!s.settings.blind} />}
                {l.missing && <small class="warn-t">這個版本已經不在了</small>}
                <div class="clip-act">
                  <button type="button" class="mini" aria-label="往前" disabled={i === 0} onClick={() => s.moveClip(l.clip.id, -1)}>‹</button>
                  <button type="button" class="mini" aria-label="往後" disabled={i === laid.length - 1} onClick={() => s.moveClip(l.clip.id, 1)}>›</button>
                  {r && <button type="button" class="mini" aria-label="後面加半小節留白" title="後面留白" onClick={() => s.setClip(l.clip.id, { gapAfter: l.clip.gapAfter ? 0 : BAR / 2 })}>{l.clip.gapAfter ? '⌫' : '␣'}</button>}
                  <button type="button" class="mini" aria-label="拿掉這一段" onClick={() => s.removeClip(l.clip.id)}>×</button>
                </div>
              </li>
            );
          })}
          <li class="clip is-add">
            <button type="button" class="mini-wide" disabled={!s.current} onClick={() => s.current && s.addToJourney(s.current.id)}>＋ 目前這顆</button>
            <button type="button" class="mini-wide" onClick={() => s.addRestToJourney()}>＋ 留白</button>
          </li>
        </ol>
      )}
      {j && j.clips.length > 1 && (
        <div class="row-wrap jr-foot">
          <span class="muted">重複一段 = 再放一次同一顆；回歸 = 把開頭那顆放到最後附近。</span>
          <span class="grow-sp" />
          <Btn sm icon="seed" onClick={() => { const r = s.journeyToRevision(); if (r) s.say(`整段旅程變成一顆新種子「${r.name}」：可以再育種、親手改或帶去其他工具`, 'info', 6000); }}>整段變成一顆種子</Btn>
        </div>
      )}
    </section>
  );
}

function DraftForm({ onDone }: { onDone: () => void }) {
  const s = useGarden();
  const g = s.garden;
  const pool = g.revisions.filter((r) => !r.archived && r.mel.notes.length);
  const [ids, setIds] = useState<{ statement: string; answer: string; contrast: string; close: string }>({ statement: s.current?.id ?? pool[0]?.id ?? '', answer: '', contrast: '', close: '' });
  const [bars, setBars] = useState<8 | 16>(8);
  const pick = (k: keyof typeof ids, label: string, optional: boolean) => (
    <div class="draft-row" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      <div class="chips">
        {optional && <button type="button" role="radio" aria-checked={!ids[k]} class={`g-chip ${!ids[k] ? 'is-active' : ''}`} onClick={() => setIds({ ...ids, [k]: '' })}>不用</button>}
        {pool.slice(-14).map((r: Revision) => <button type="button" role="radio" aria-checked={ids[k] === r.id} class={`g-chip ${ids[k] === r.id ? 'is-active' : ''}`} onClick={() => setIds({ ...ids, [k]: r.id })}>{r.name}</button>)}
      </div>
    </div>
  );
  return (
    <div class="draft">
      <p class="muted">選你自己的句子，排成「陳述—回應—對比—回歸／結尾」的草稿。只是一個起點，每一段都可以再換、再改。</p>
      {pick('statement', '陳述', false)}
      {pick('answer', '回應', true)}
      {pick('contrast', '對比', true)}
      {pick('close', '結尾', true)}
      <div class="row-wrap">
        <button type="button" class={`g-chip ${bars === 8 ? 'is-active' : ''}`} onClick={() => setBars(8)}>8 小節</button>
        <button type="button" class={`g-chip ${bars === 16 ? 'is-active' : ''}`} onClick={() => setBars(16)}>16 小節</button>
        <span class="grow-sp" />
        <Btn sm kind="ghost" onClick={onDone}>取消</Btn>
        <Btn sm kind="ink" disabled={!ids.statement} onClick={() => { s.draft(bars, { statement: ids.statement, answer: ids.answer || null, contrast: ids.contrast || null, close: ids.close || null }); onDone(); }}>排出草稿</Btn>
      </div>
    </div>
  );
}
