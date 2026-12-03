import { useEffect } from 'preact/hooks';
import { trackExt } from '../domain/project';
import { IconButton } from './controls';
import { Icon } from './icons';
import { liveKeys, type Pad } from './livekeys';
import { useStudio } from './studio';
import { pigment } from './theme';

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

/** Computer keys → notes while the bar is open (capture phase, so the tool shortcuts stay quiet). */
export function useLiveKeysKeyboard() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!liveKeys.open || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('.tour-dialog, .scrim')) return;
      if (e.code === 'KeyZ' || e.code === 'KeyX') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) liveKeys.setShift(e.code === 'KeyZ' ? -1 : 1);
        return;
      }
      const p = liveKeys.pitchOf(e.code);
      if (p === null) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) void liveKeys.noteOn(`k:${e.code}`, p);
    };
    const up = (e: KeyboardEvent) => {
      if (liveKeys.held.has(`k:${e.code}`)) { e.preventDefault(); liveKeys.noteOff(`k:${e.code}`); }
    };
    const blur = () => liveKeys.releaseAll();
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); window.removeEventListener('blur', blur); };
  }, []);
}

function PadKey({ pad, color, down }: { pad: Pad; color: string; down: boolean }) {
  const id = `p:${pad.code}`;
  const on = (e: PointerEvent) => {
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    void liveKeys.noteOn(id, pad.pitch);
  };
  const off = () => liveKeys.noteOff(id);
  return (
    <button
      type="button"
      class={`lk-pad${pad.black ? ' is-black' : ''}${down ? ' is-down' : ''}`}
      style={down ? { background: color, borderColor: color } : undefined}
      aria-label={`彈 ${pad.label}`}
      aria-pressed={down}
      data-pitch={pad.pitch}
      onPointerDown={on}
      onPointerUp={off}
      onPointerCancel={off}
      onLostPointerCapture={off}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); e.stopPropagation(); void liveKeys.noteOn(id, pad.pitch); } }}
      onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); off(); } }}
    >
      <span>{pad.label}</span>
    </button>
  );
}

/** 鍵盤即興: on-screen keys, octave, record, and a MIDI keyboard. */
export function LiveKeysBar() {
  const s = useStudio();
  const k = liveKeys;
  if (!k.open) return null;
  const pads = k.pads();
  const sounding = new Set([...k.held.values()].map((h) => h.pitch));
  const ti = s.project.tracks.findIndex((t) => t.id === s.activeTrackId);
  const color = pigment(trackExt(s.activeTrack).color ?? Math.max(0, ti));
  // upper row = higher notes (scale) or the black keys (chromatic), like a keyboard seen from above
  const rows = k.scaleMode ? [pads.slice(11), pads.slice(0, 11)] : [pads.filter((p) => p.black), pads.filter((p) => !p.black)];
  const midiText = k.midi === 'on' ? (k.midiInputs ? `MIDI 鍵盤 ${k.midiInputs}` : '等待 MIDI 鍵盤') : k.midi === 'asking' ? '連接中' : k.midi === 'unsupported' ? '這個瀏覽器不支援 MIDI' : k.midi === 'denied' ? '沒有取得 MIDI 權限' : '連接 MIDI 鍵盤';
  return (
    <div class="livekeys" role="group" aria-label="鍵盤即興" data-livekeys>
      <div class="lk-top">
        <span class="lk-voice"><span class="swatch-sm" style={{ background: color }} />{s.activeTrack.name}</span>
        <IconButton icon="left" label="低八度（Z）" size="sm" disabled={k.shift <= -3} onClick={() => k.setShift(-1)} />
        <IconButton icon="right" label="高八度（X）" size="sm" disabled={k.shift >= 3} onClick={() => k.setShift(1)} />
        <button type="button" class={`chip lk-rec${k.recording ? ' is-rec' : ''}`} aria-pressed={k.recording} data-lk-rec onClick={() => (k.recording ? k.stopRecording() : void k.startRecording())}>
          <Icon name={k.recording ? 'stop' : 'record'} size={18} /><span>{k.recording ? '停止錄音' : '錄音'}</span>
        </button>
        <button type="button" class="chip" data-lk-midi disabled={k.midi === 'asking' || k.midi === 'unsupported'} onClick={() => void k.connectMidi()}>
          <Icon name="piano" size={18} /><span>{midiText}</span>
        </button>
        <IconButton icon="close" label="收起鍵盤" size="sm" onClick={() => k.toggle(false)} />
      </div>
      {rows.map((r) => (
        <div class="lk-row">
          {r.map((pad) => <PadKey pad={pad} color={color} down={sounding.has(pad.pitch)} />)}
        </div>
      ))}
    </div>
  );
}
