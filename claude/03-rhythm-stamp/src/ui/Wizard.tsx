/** The Wizard's guide card (logic in wizard/flow.ts). It edits the same work as the studio: every choice is heard first. */
import { useRef } from 'preact/hooks';
import { KITS } from '../model/kits';
import { padVoice } from '../model/pattern';
import { FAMILY_NAMES, WIZARD_STEPS, type WizardStep } from '../model/types';
import { familyOf } from '../model/family';
import { rhythm, useRhythm } from '../app/store';
import { compareOptions, layerOptions, skeletonOptions, startOptions, WIZ_TEXT, type WizOption } from '../wizard/flow';
import { player } from '../audio/player';
import { Icon, PatternThumb, RoleMark } from './glyphs';

function offer(step: WizardStep, opts: WizOption[], i: number) {
  const s = rhythm;
  s.setCandidate({ kind: 'wizard', title: WIZ_TEXT[step].title, base: s.pattern, baseRev: s.rev, options: opts.map((o) => ({ id: o.id, label: o.label, note: o.hint, pattern: o.pattern, voices: o.voices })), index: i, listen: 'B', label: `精靈・${WIZ_TEXT[step].title}` });
}

function Options({ step, opts }: { step: WizardStep; opts: WizOption[] }) {
  const s = useRhythm();
  const c = s.candidate?.kind === 'wizard' ? s.candidate : null;
  return (
    <div class="wiz-opts">
      {opts.map((o, i) => {
        const on = c?.options[c.index]?.id === o.id;
        return (
          <button type="button" class={`wiz-opt${on ? ' is-on' : ''}`} onClick={() => (c ? s.pickOption(i) : offer(step, opts, i))} data-wiz-opt={o.id}>
            <b>{o.label}</b><small>{o.hint}</small>
            <PatternThumb p={o.pattern} voices={o.voices ?? s.work.voices} w={180} h={26} />
          </button>
        );
      })}
    </div>
  );
}

export function WizardCard({ onExport }: { onExport: () => void }) {
  const s = useRhythm();
  const w = s.work.wizard;
  const file = useRef<HTMLInputElement>(null);
  if (!w) return null;
  const step = w.step;
  const i = WIZARD_STEPS.indexOf(step);
  const t = WIZ_TEXT[step];
  const c = s.candidate?.kind === 'wizard' ? s.candidate : null;
  const p = s.pattern;
  return (
    <aside class="rs-wizard-card" aria-label="精靈" data-wizard={step}>
      <div class="wiz-head">
        <Icon name="wizard" size={20} />
        <b>{i + 1}／7　{t.title}</b>
        <span class="tb-grow" />
        <button type="button" class="link-btn" onClick={() => s.wizClose()} data-act="wiz-close">回到工作室</button>
      </div>
      <ol class="wiz-dots" aria-label="步驟">
        {WIZARD_STEPS.map((x, k) => <li><button type="button" class={`wiz-dot${k === i ? ' is-on' : ''}${k < i ? ' is-done' : ''}`} aria-label={`第 ${k + 1} 步：${WIZ_TEXT[x].title}`} aria-current={k === i ? 'step' : undefined} onClick={() => s.wizGo(x)} /></li>)}
      </ol>
      <p class="wiz-say">{t.say}</p>

      {step === 'listen' && (
        <>
          {!s.work.accompaniment && <button type="button" class="pill" onClick={() => file.current?.click()} data-act="wiz-music"><Icon name="music" size={16} />先放進我的音樂（.wild.json）</button>}
          <Options step={step} opts={startOptions(s.work)} />
          <input ref={file} type="file" accept=".json,.wild.json,application/json" class="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; (e.currentTarget as HTMLInputElement).value = ''; if (f) void f.text().then((x) => s.importMusicText(x, f.name)); }} />
        </>
      )}

      {step === 'sounds' && (
        <>
          <div class="kit-row" role="radiogroup" aria-label="鼓組">
            {KITS.map((k) => <button type="button" role="radio" aria-checked={s.work.kitId === k.id} class={`kit-card${s.work.kitId === k.id ? ' is-on' : ''}`} onClick={() => s.setKit(k.id)} data-kit={k.id}><b>{k.name}</b><small>{k.feel}</small></button>)}
          </div>
          <p class="tool-note">點選想放在前面的聲音（可以不選，全部都能用）：</p>
          <div class="wiz-sounds">
            {Array.from({ length: 16 }, (_, k) => padVoice(s.work, k)).map((v, k) => {
              if (!v) return null;
              const on = w.chosen.includes(v.id);
              return <button type="button" class={`rs-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => { s.wizChoose(on ? w.chosen.filter((x) => x !== v.id) : [...w.chosen, v.id]); void s.ensureAudio().then(() => player.audition(v)); }} data-wiz-sound={v.role}><RoleMark role={v.role} size={14} />{v.name}<kbd>{s.keyLabel(k)}</kbd></button>;
            })}
          </div>
        </>
      )}

      {step === 'skeleton' && (
        <>
          <Options step={step} opts={skeletonOptions(s.work, c ? c.base : p)} />
          <RecordHint />
        </>
      )}

      {step === 'layers' && (
        <>
          <Options step={step} opts={layerOptions(s.work, c ? c.base : p)} />
          <RecordHint />
        </>
      )}

      {step === 'compare' && (p.hits.length ? <Options step={step} opts={compareOptions(s.work, c ? c.base : p)} /> : <p class="tool-note">還沒有節奏可以比：回到上一步放一些鼓。</p>)}

      {step === 'family' && (
        <>
          <div class="row-wrap">
            <button type="button" class="btn btn-ink" disabled={!p.hits.length} onClick={() => { for (const r of ['quiet', 'peak', 'fill', 'ending'] as const) { if (!familyOf(s.work.patterns, s.work.activeId).some((x) => x.familyRole === r)) s.makeVersion(r); } const root = s.familyRoot(s.pattern); s.setActive(root.id); }} data-act="wiz-family">一次長出四個版本</button>
          </div>
          <div class="wiz-fam">
            {familyOf(s.work.patterns, s.work.activeId).map((x) => {
              const heard = s.drums.kind === 'pattern' && s.drums.id === x.id;
              return <button type="button" class={`wiz-opt${heard ? ' is-on' : ''}`} onClick={() => { if (!s.playing) void s.play(); s.pickDrums(x.id === s.work.activeId ? { kind: 'mine' } : { kind: 'pattern', id: x.id }); }}><b>{x.name}</b><small>{FAMILY_NAMES[x.familyRole]}</small><PatternThumb p={x} voices={s.work.voices} w={180} h={26} /></button>;
            })}
          </div>
        </>
      )}

      {step === 'home' && (
        <div class="wiz-home">
          <p class="tool-note">作品已經存在這台裝置。接下來：</p>
          <button type="button" class="btn btn-ink" onClick={onExport} data-act="wiz-export"><Icon name="download" size={18} /><span>匯出或帶回 01／02／04</span></button>
          <button type="button" class="btn" onClick={() => s.wizClose()}>在工作室繼續雕</button>
        </div>
      )}

      {c && (
        <div class="wiz-accept">
          <button type="button" class="btn" onClick={() => s.cancelCandidate()}>不要</button>
          <button type="button" class="btn btn-ink" onClick={() => s.acceptCandidate()} data-act="wiz-use">用「{c.options[c.index]?.label}」</button>
        </div>
      )}
      <div class="wiz-foot">
        <button type="button" class="btn" disabled={i === 0} onClick={() => s.wizBack()} data-act="wiz-back"><Icon name="left" size={18} /><span>上一步</span></button>
        <button type="button" class="btn btn-ink" onClick={() => s.wizNext()} data-act="wiz-next"><span>{i === WIZARD_STEPS.length - 1 ? '完成' : c ? '先不換，下一步' : '下一步'}</span><Icon name="right" size={18} /></button>
      </div>
    </aside>
  );
}

function RecordHint() {
  const s = useRhythm();
  return (
    <div class="wiz-rec">
      <button type="button" class={`rec-btn${s.recording ? ' is-on' : ''}`} onClick={() => void s.toggleRecord()} data-act="wiz-record"><span class="rec-dot" /><span>{s.recording ? '停止錄音' : '我自己敲'}</span></button>
      <small>用鼓墊或鍵盤 1234 / QWER / ASDF / ZXCV。每繞一圈存一次，按復原可拿掉。</small>
    </div>
  );
}
