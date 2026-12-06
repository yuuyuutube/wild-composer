/** 「我的節奏」 inside the groove companion (01 and 02): your own WRF rhythm, edited in 03. */
import { useRef } from 'preact/hooks';
import type { CustomRhythm } from '../domain/grooves';
import { Icon } from './icons';

function RhythmStrip({ r, w = 220, h = 26 }: { r: CustomRhythm; w?: number; h?: number }) {
  const bars = r.lengthTicks / 3840;
  return (
    <svg class="my-rhythm-strip" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      {Array.from({ length: bars + 1 }, (_, i) => <line x1={(i / bars) * w} x2={(i / bars) * w} y1={2} y2={h - 2} stroke="currentColor" stroke-opacity=".18" />)}
      {r.hits.slice(0, 600).map((x) => {
        const low = /kick|taiko|tom|conga|bongo/i.test(x.voice);
        const high = /hat|ride|crash|shaker|tamb|triangle/i.test(x.voice);
        const y = low ? h - 7 : high ? 7 : h / 2;
        return <circle cx={(x.tick / r.lengthTicks) * w} cy={y} r={1.2 + x.vel * 2} fill="currentColor" fill-opacity={0.35 + x.vel * 0.6} />;
      })}
    </svg>
  );
}

export function MyRhythmSection(props: {
  rhythm: CustomRhythm | null | undefined;
  presetName: string;
  onImport: (text: string, fileName: string) => void;
  onEdit03: () => void;
  onExport: () => void;
  onClear: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const r = props.rhythm;
  const pick = () => file.current?.click();
  const onFile = async (e: Event) => {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    if (!f) return;
    props.onImport(await f.text(), f.name);
  };
  return (
    <section data-my-rhythm>
      <h3>我的節奏</h3>
      {r ? (
        <div class="my-rhythm-card">
          <div class="my-rhythm-head">
            <Icon name="drum" size={18} />
            <span class="my-rhythm-name">{r.title}</span>
            <small>{r.lengthTicks / 3840} 小節 · {r.hits.length} 下</small>
          </div>
          <RhythmStrip r={r} />
          <p class="panel-note">照你做的樣子播放；上面的鬆緊、疏密、起伏只影響「{props.presetName}」。</p>
        </div>
      ) : (
        <p class="panel-note">用 03 節奏印章工作室親手敲一段鼓，或匯入一個 .wild-rhythm.json，就會用你的節奏取代上面的鼓點。</p>
      )}
      <div class="row-2 my-rhythm-acts">
        <button type="button" class="pill" data-act="rhythm-import" onClick={pick}><Icon name="upload" size={16} />匯入自己的節奏</button>
        <button type="button" class="pill" data-act="rhythm-edit03" onClick={props.onEdit03}><Icon name="edit" size={16} />在 03 編輯</button>
        <button type="button" class="pill" data-act="rhythm-export" onClick={props.onExport}><Icon name="download" size={16} />將目前節奏匯出為 WRF</button>
        {r && <button type="button" class="pill" data-act="rhythm-clear" onClick={props.onClear}><Icon name="undo" size={16} />改回「{props.presetName}」</button>}
      </div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={onFile} data-rhythm-file />
    </section>
  );
}
