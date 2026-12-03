/**
 * WIZARD 我的第一首作品 — a real way to make the piece (not a tour). Every step plays real
 * sound and changes the same song the Studio shows; Back never throws away Studio edits,
 * candidates never touch the song until accepted, and Undo works throughout.
 */
import { useEffect, useState } from 'preact/hooks';
import { GROOVES } from '@core/domain/grooves';
import { Dialog, TextField } from '@core/ui/controls';
import { collage, download, useCollage } from '../app/store';
import { blockOf, layout, songLength, transitionAfter } from '../model/song';
import { GROWS } from '../model/grow';
import { canGrow } from '../model/grow';
import { GROOVE_PART, type Block } from '../model/types';
import { ENTRIES, LAYOUT_PICKS, STEPS, type Entry } from '../wizard/flow';
import { CandidateBar } from './Inspector';
import { Icon } from './icons';
import { barsText, blockColor, BlockThumb, clock, secText } from './util';
import { TRANSITION_NAMES } from './Storyboard';

export function WizardStart({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useCollage();
  if (!open) return null;
  const resume = s.wiz;
  const busy = s.song.sections.length > 0;
  const go = (e: Entry) => { onClose(); void collage.startWizard(e, busy); };
  return (
    <Dialog open title="我的第一首作品" wide onClose={onClose} actions={<button type="button" class="btn" onClick={onClose}>先不要</button>}>
      <div class="wiz-start">
        {resume && (
          <button type="button" class="ask-opt is-primary" onClick={() => { onClose(); collage.setView('wizard'); }} data-wiz-resume data-autofocus>
            <span class="ask-label">繼續上次：第 {resume.step + 1} 步「{STEPS[resume.step].q}」</span>
            <span class="ask-hint">「{s.song.title}」</span>
          </button>
        )}
        <div class="ask-opts">
          {ENTRIES.map((e, i) => (
            <button type="button" class={`ask-opt${!resume && i === 0 ? ' is-primary' : ''}`} onClick={() => go(e.id)} data-wiz-entry={e.id} data-autofocus={!resume && i === 0 ? true : undefined}>
              <span class="ask-label">{e.title}</span>
              <span class="ask-hint">{e.hint}</span>
            </button>
          ))}
        </div>
        {busy && <p class="dlg-note">會另開一首新作品，現在的「{s.song.title}」保留不動。</p>}
      </div>
    </Dialog>
  );
}

export function WizardPanel({ onImport, onSend }: { onImport: () => void; onSend: (tool: '01' | '02') => void }) {
  const s = useCollage();
  const w = s.wiz;
  if (!w) return null;
  const st = STEPS[w.step];
  const next = () => collage.wizGo(w.step + 1);
  const canNext = w.step === 0 ? w.seeds.length > 0 : w.step === 1 ? s.song.sections.length > 0 : true;
  return (
    <section class="wiz" aria-label="我的第一首作品" data-wiz-step={w.step}>
      <ol class="wiz-dots" aria-label="步驟">
        {STEPS.map((x, i) => (
          <li><button type="button" class={`wiz-dot${i === w.step ? ' is-now' : ''}${w.done.includes(i) ? ' is-done' : ''}`} aria-current={i === w.step ? 'step' : undefined} aria-label={`第 ${i + 1} 步：${x.q}`} disabled={i > 1 && !s.song.sections.length} onClick={() => collage.wizGo(i)}>{i + 1}</button></li>
        ))}
      </ol>
      <h2 class="wiz-q">{st.q}</h2>
      <p class="wiz-hint">{st.hint}</p>
      <div class="wiz-body">
        {w.step === 0 && <StepPick onImport={onImport} />}
        {w.step === 1 && <StepLayout />}
        {w.step === 2 && <StepAgain />}
        {w.step === 3 && <StepPlayers />}
        {w.step === 4 && <StepMelody onSend={onSend} />}
        {w.step === 5 && <StepSeams />}
        {w.step === 6 && <StepEnd />}
        {w.step === 7 && <StepName />}
      </div>
      {s.candidate && <CandidateBar />}
      <div class="wiz-nav">
        <button type="button" class="btn" disabled={w.step === 0} onClick={() => collage.wizGo(w.step - 1)} data-wiz="back"><Icon name="left" size={18} /><span>上一步</span></button>
        <button type="button" class="btn" onClick={() => { void collage.saveNow(); collage.setView('studio'); collage.say('已存好。隨時按「我的第一首作品」回來繼續'); }} data-wiz="save-exit"><Icon name="save" size={18} /><span>存好，先離開</span></button>
        <button type="button" class="btn" onClick={() => collage.setView('studio')} data-wiz="studio"><Icon name="sliders" size={18} /><span>到 Studio 自己改</span></button>
        <span class="grow-sp" />
        {st.skippable && <button type="button" class="btn" onClick={next} data-wiz="skip"><span>跳過</span></button>}
        {w.step < 7 && <button type="button" class="btn btn-ink" disabled={!canNext} onClick={next} data-wiz="next"><span>下一步</span><Icon name="right" size={18} /></button>}
      </div>
    </section>
  );
}

// 1 ── pick the music ──
function StepPick({ onImport }: { onImport: () => void }) {
  const s = useCollage();
  const w = s.wiz!;
  const [ref, setRef] = useState<Block[]>([]);
  useEffect(() => { void collage.refreshSiblings(); }, []);
  const pool = s.library.filter((b) => b.source.tool !== 'groove');
  const toggle = (id: string) => {
    const cur = collage.wiz ?? w;
    const seeds = cur.seeds.includes(id) ? cur.seeds.filter((x) => x !== id) : [...cur.seeds, id].slice(-3);
    collage.setWiz({ ...cur, seeds });
  };
  const letters = ['主角 A', 'A′', 'A″'];
  return (
    <div class="wiz-pick">
      <div class="wiz-sources">
        <button type="button" class="btn" onClick={onImport} data-wiz-src="file"><Icon name="upload" size={18} /><span>匯入 .wild.json</span></button>
        <button type="button" class="btn" onClick={() => void collage.ensureReference().then(setRef)} data-wiz-src="ref"><Icon name="library" size={18} /><span>用共同素材試試</span></button>
        {s.siblings.slice(0, 6).map((x) => (
          <button type="button" class="btn" onClick={() => void collage.addSibling(x)} data-wiz-src="sibling"><span class={`tool-tag tool-${x.tool}`}>{x.tool}</span><span>{x.title}</span></button>
        ))}
      </div>
      {!pool.length && !ref.length && <p class="lib-empty">先把一段音樂放進來：從 02 存成 .wild.json 匯入，或用共同素材試試。</p>}
      <div class="wiz-cards">
        {pool.map((b) => {
          const k = w.seeds.indexOf(b.id);
          const playing = s.playing && s.auditioning === b.id;
          return (
            <div class={`wcard${k >= 0 ? ' is-on' : ''}`} style={{ '--c': blockColor(b) }} data-wcard={b.id}>
              <button type="button" class="bcard-play" aria-label={playing ? '停止' : `聽「${b.name}」`} onClick={() => void collage.auditionBlock(b)}><Icon name={playing ? 'stop' : 'play'} size={20} /></button>
              <div class="wcard-main">
                <span class="bcard-name">{b.name}</span>
                <span class="bcard-meta">{barsText(b.lengthTicks)}・{secText(b.lengthTicks, b.tempoBpm)}</span>
                <BlockThumb b={b} w={180} h={26} />
              </div>
              <button type="button" class={`ibtn ibtn-sm${b.fav ? ' is-active' : ''}`} aria-pressed={b.fav} aria-label="收藏" title="收藏" onClick={() => void collage.toggleFav(b)}><Icon name="heart" size={18} /></button>
              <button type="button" class={`btn btn-sm${k >= 0 ? ' btn-ink' : ''}`} aria-pressed={k >= 0} onClick={() => toggle(b.id)} data-wiz-seed={b.id}>{k >= 0 ? letters[k] : '選它'}</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 2 ── layouts ──
function StepLayout() {
  const s = useCollage();
  const w = s.wiz!;
  const [round, setRound] = useState(0);
  const seeds = w.seeds.map((id) => s.library.find((b) => b.id === id)).filter(Boolean) as Block[];
  const picks = LAYOUT_PICKS[w.entry];
  const ids = picks[round % picks.length];
  const show = () => collage.layoutCandidate(seeds, 'all', ids);
  useEffect(() => { if (seeds.length && !s.song.sections.length && !s.candidate) show(); }, [round]);
  return (
    <div class="wiz-step">
      {!seeds.length && <p class="tool-note">上一步還沒有選素材。</p>}
      {s.song.sections.length > 0 && !s.candidate && (
        <p class="tool-note">已經排好 {s.song.sections.length} 段（{clock(songLength(s.song), s.song.tempoBpm)}）。可以按下一步，或換一種排法。</p>
      )}
      <div class="tool-acts">
        <button type="button" class="btn" disabled={!seeds.length} onClick={() => { setRound(round + 1); collage.layoutCandidate(seeds, 'all', picks[(round + 1) % picks.length]); }} data-wiz="reroll"><Icon name="dice" size={18} /><span>換三種</span></button>
        {s.song.sections.length > 0 && !s.candidate && <button type="button" class="btn" onClick={show}><span>換一種排法</span></button>}
        <button type="button" class="btn" disabled={!seeds.length} onClick={async () => { for (const b of seeds) await collage.useBlock(b, 'section'); }} data-wiz="self"><Icon name="cards" size={18} /><span>我自己排（一段一段放）</span></button>
      </div>
    </div>
  );
}

// 3 ── hear it again ──
function StepAgain() {
  const s = useCollage();
  const secs = s.song.sections;
  const sel = s.sel.sectionId ?? secs[0]?.id ?? null;
  const melClip = s.song.clips.find((c) => c.sectionId === sel && c.partId !== GROOVE_PART && ['melody', 'response'].includes(s.song.lanes.find((l) => l.id === c.laneId)?.role ?? ''))
    ?? s.song.clips.find((c) => c.sectionId === sel && c.partId !== GROOVE_PART);
  const b = melClip ? blockOf(s.song, melClip.blockId) : null;
  const growWhy = melClip && b ? canGrow(b, melClip) : '這段沒有旋律可以變化';
  return (
    <div class="wiz-step">
      <SectionChips />
      <div class="tool-acts">
        <button type="button" class="btn" disabled={!sel} onClick={() => sel && collage.duplicateSection(sel)} data-wiz="dup"><Icon name="copy" size={18} /><span>這段再一次</span></button>
        <button type="button" class="btn" disabled={secs.length < 1} onClick={() => collage.repriseFirst()} data-wiz="reprise"><Icon name="reply" size={18} /><span>讓開頭回來當結尾</span></button>
      </div>
      <h3 class="tool-h">讓這段的旋律變一點</h3>
      {growWhy ? <p class="tool-note">{growWhy}</p> : (
        <div class="grow-grid">
          {GROWS.filter((g) => g.tier === 'p0').map((g) => (
            <button type="button" class="grow-btn" onClick={() => { collage.selectClips([melClip!.id]); collage.growCandidate(g.id); }} title={g.hint} data-grow={g.id}>
              <span class="grow-name">{g.name}</span><span class="grow-hint">{g.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// 4 ── who plays ──
function StepPlayers() {
  const s = useCollage();
  const sel = s.sel.sectionId;
  const hasDrums = s.song.lanes.some((l) => l.role === 'drums' && s.song.clips.some((c) => c.laneId === l.id));
  return (
    <div class="wiz-step">
      <SectionChips />
      <div class="tool-acts">
        <button type="button" class="btn btn-ink" disabled={!sel} onClick={() => collage.sculptCandidate()} data-wiz="sculpt"><Icon name="eraser" size={18} /><span>這段誰出場？聽建議</span></button>
        <button type="button" class="btn" onClick={() => collage.sculptCandidate(collage.song.sections.map((x) => x.id))}><span>整首一起決定</span></button>
      </div>
      <h3 class="tool-h">{hasDrums ? '換一位鼓手' : '請鼓手加入（可以不要）'}</h3>
      <div class="groove-grid">
        {GROOVES.slice(0, 8).map((g) => (
          <button type="button" class="groove-chip" title={g.feel} onClick={() => void collage.layerGroove(g.id)} data-wiz-groove={g.id}><Icon name="drum" size={16} /><span>{g.name}</span></button>
        ))}
      </div>
      <p class="tool-note">鼓加進來之後，也可以在上面的建議裡讓鼓手休息。加錯了按「復原」。</p>
    </div>
  );
}

// 5 ── your own melody ──
function StepMelody({ onSend }: { onSend: (tool: '01' | '02') => void }) {
  const s = useCollage();
  return (
    <div class="wiz-step">
      <SectionChips />
      <p class="tool-note">選一段，帶去 01。那一段的伴奏會鎖住，你在上面畫旋律；畫好按「帶回 04」，就會問你要怎麼放回來。</p>
      <button type="button" class="btn btn-ink" disabled={!s.sel.sectionId} onClick={() => onSend('01')} data-wiz="send01"><Icon name="send" size={18} /><span>帶去 01 畫旋律</span></button>
    </div>
  );
}

// 6 ── seams ──
function StepSeams() {
  const s = useCollage();
  const secs = s.song.sections;
  return (
    <div class="wiz-step">
      <div class="seam-chips">
        {secs.slice(0, -1).map((x, i) => {
          const t = transitionAfter(s.song, x.id);
          return (
            <button type="button" class={`part-chip${s.candidate?.kind === 'transition' && s.sel.sectionId === x.id ? ' is-on' : ''}`} onClick={() => { collage.selectSection(x.id); collage.transitionCandidate(x.id, t?.beats ?? 2); void collage.auditionCandidate(); }} data-wiz-seam={i}>
              <Icon name="seam" size={16} /><span>{i + 1}→{i + 2}：{t ? TRANSITION_NAMES[t.kind] : '直接'}</span>
            </button>
          );
        })}
        {secs.length < 2 && <p class="tool-note">只有一段，沒有接縫。</p>}
      </div>
    </div>
  );
}

// 7 ── the ending ──
function StepEnd() {
  const s = useCollage();
  const last = s.song.sections[s.song.sections.length - 1];
  const whole = s.playing && s.playMode === 'song' && !s.loopOn;
  return (
    <div class="wiz-step">
      <div class="tool-acts">
        <button type="button" class={`btn${whole ? ' btn-ink' : ''}`} onClick={() => (whole ? collage.stop() : void collage.playWhole())} data-wiz="play-whole"><Icon name={whole ? 'stop' : 'play'} size={18} /><span>{whole ? '停' : `從頭聽到尾（${clock(songLength(s.song), s.song.tempoBpm)}）`}</span></button>
      </div>
      {last && (
        <div class="tool-acts">
          <button type="button" class="btn" onClick={() => { collage.selectSection(last.id); collage.sculptCandidate([last.id]); }} data-wiz="ending"><Icon name="flag" size={18} /><span>修一修最後一段「{last.title}」</span></button>
        </div>
      )}
      <div class="seg" role="radiogroup" aria-label="結尾">
        <button type="button" role="radio" aria-checked={s.song.tail !== 'exact'} class={`seg-btn${s.song.tail !== 'exact' ? ' is-active' : ''}`} onClick={() => collage.commit({ ...collage.song, tail: 'natural', updatedAt: Date.now() }, '結尾')}>讓聲音自然消失</button>
        <button type="button" role="radio" aria-checked={s.song.tail === 'exact'} class={`seg-btn${s.song.tail === 'exact' ? ' is-active' : ''}`} onClick={() => collage.commit({ ...collage.song, tail: 'exact', updatedAt: Date.now() }, '結尾')}>剛好停在最後一拍</button>
      </div>
      <p class="tool-note">整首 {layout(s.song).length} 段，{clock(songLength(s.song), s.song.tempoBpm)}。</p>
    </div>
  );
}

// 8 ── name it, keep it ──
function StepName() {
  const s = useCollage();
  const [done, setDone] = useState<string[]>([]);
  const add = (t: string) => setDone((x) => [...x, t]);
  return (
    <div class="wiz-step">
      <TextField class="wiz-title" value={s.song.title} label="作品名稱" maxLength={200} onCommit={(v) => collage.rename(v)} />
      <div class="export-grid">
        <button type="button" class="export-card" onClick={() => void collage.saveNow().then(() => add('已存在這台裝置'))} data-wiz-out="save"><Icon name="save" size={22} /><span class="ex-name">存起來</span></button>
        <button type="button" class="export-card" disabled={!!s.busy} onClick={() => void collage.renderWav('song', s.song.tail).then((r) => { if (r) { download(r.name, r.blob); add(`WAV ${r.seconds.toFixed(1)} 秒`); } })} data-wiz-out="wav"><Icon name="wave" size={22} /><span class="ex-name">{s.busy ?? '輸出 WAV'}</span></button>
        <button type="button" class="export-card" onClick={() => void collage.exportBackupFile().then((f) => { download(f.name, f.blob); add('完整備份'); })} data-wiz-out="backup"><Icon name="download" size={22} /><span class="ex-name">完整備份</span></button>
        <button type="button" class="export-card" onClick={() => { const r = collage.exportWmfFiles('song'); r.files.forEach((f, i) => setTimeout(() => download(f.name, f.blob), i * 300)); add('WMF'); }} data-wiz-out="wmf"><Icon name="chords" size={22} /><span class="ex-name">WMF（給 01、02）</span></button>
      </div>
      {done.length > 0 && <p class="tool-note" role="status">{done.join('・')}</p>}
      <div class="tool-acts">
        <button type="button" class="btn btn-ink" onClick={() => { collage.setWiz(null); collage.setView('studio'); collage.say('完成了！在 Studio 裡可以繼續改'); }} data-wiz="finish"><Icon name="check" size={18} /><span>完成，回 Studio</span></button>
      </div>
    </div>
  );
}

function SectionChips() {
  const s = useCollage();
  return (
    <div class="sec-chips" role="radiogroup" aria-label="段落">
      {s.song.sections.map((x, i) => (
        <button type="button" role="radio" aria-checked={s.sel.sectionId === x.id} class={`part-chip${s.sel.sectionId === x.id ? ' is-on' : ''}`} onClick={() => collage.selectSection(x.id)} data-wiz-sec={i}>
          <span>{i + 1}. {x.title}</span>
        </button>
      ))}
    </div>
  );
}
