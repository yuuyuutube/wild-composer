/** The one transport: play / stop, loop, what to play, where we are. Candidates and auditions use the same player. */
import { useEffect, useRef } from 'preact/hooks';
import { Slider } from '@core/ui/controls';
import { collage, useCollage } from '../app/store';
import { player } from '../audio/player';
import { songLength } from '../model/song';
import { Icon } from './icons';
import { barBeat, clock } from './util';

export function Transport() {
  const s = useCollage();
  const pos = useRef<HTMLSpanElement>(null);
  const total = songLength(s.song);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const t = s.playing && s.playMode === 'song' ? player.position() : collage.cursor;
      if (pos.current) pos.current.textContent = `${barBeat(t)}・${clock(t, s.song.tempoBpm)}`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [s.playing, s.playMode, s.song.tempoBpm]);
  const songPlaying = s.playing && s.playMode === 'song';
  return (
    <div class="transport">
      <button type="button" class={`play-btn${songPlaying ? ' is-on' : ''}`} onClick={() => (s.playing && s.playMode === 'preview' ? collage.stop() : void collage.togglePlay())} aria-label={s.playing ? '停止' : '播放'} data-act="play">
        <Icon name={s.playing ? 'stop' : 'play'} size={26} />
      </button>
      <button type="button" class="ibtn ibtn-md" aria-label="回到開頭" title="回到開頭" onClick={() => collage.seek(0)} data-act="to-start"><Icon name="left" size={20} /></button>
      <div class="seg scope" role="radiogroup" aria-label="播放範圍">
        {([['song', '整首'], ['section', '這段'], ['selection', '選取']] as const).map(([id, name]) => (
          <button type="button" role="radio" aria-checked={s.scope === id} class={`seg-btn${s.scope === id ? ' is-active' : ''}`} disabled={(id === 'section' && !s.sel.sectionId) || (id === 'selection' && !s.sel.clipIds.length)} onClick={() => collage.setScope(id)} data-scope={id}>{name}</button>
        ))}
      </div>
      <button type="button" role="switch" aria-checked={s.loopOn} class={`ibtn ibtn-md${s.loopOn ? ' is-active' : ''}`} aria-label="循環" title={s.loopOn ? '循環播放中' : '播到結尾就停'} onClick={() => collage.setLoop(!s.loopOn)} data-act="loop"><Icon name="loop" size={20} /></button>
      <span class="pos" aria-live="off"><span ref={pos} /><span class="pos-total"> / {clock(total, s.song.tempoBpm)}</span></span>
      {s.playing && s.playMode === 'preview' && <span class="audition-tag">{s.auditioning === 'cand' ? '試聽候選' : '試聽素材'}</span>}
      <span class="grow-sp" />
      <Slider class="master" label="主音量" min={0} max={1} step={0.01} value={s.settings.master ?? 0.8} valueText={`${Math.round((s.settings.master ?? 0.8) * 100)}`} onInput={(v) => collage.setSetting({ master: v })} />
    </div>
  );
}
