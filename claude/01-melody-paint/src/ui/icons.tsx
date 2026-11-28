/** One consistent line-icon set (24 grid, 1.75 stroke, round caps). Drawn for this tool. */
import type { JSX } from 'preact';

const paths: Record<string, JSX.Element> = {
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />,
  pause: <g fill="currentColor" stroke="none"><rect x="6.5" y="5.5" width="3.8" height="13" rx="1" /><rect x="13.7" y="5.5" width="3.8" height="13" rx="1" /></g>,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" stroke="none" />,
  loop: <g><path d="M4 11.5V10a3.5 3.5 0 0 1 3.5-3.5H18" /><path d="M15.5 4 18 6.5 15.5 9" /><path d="M20 12.5V14a3.5 3.5 0 0 1-3.5 3.5H6" /><path d="M8.5 20 6 17.5 8.5 15" /></g>,
  undo: <g><path d="M9 7.5 5 11.5l4 4" /><path d="M5 11.5h9.5a4.5 4.5 0 0 1 0 9H11" /></g>,
  redo: <g><path d="m15 7.5 4 4-4 4" /><path d="M19 11.5H9.5a4.5 4.5 0 0 0 0 9H13" /></g>,
  draw: <g><path d="M4.5 19.5c3-.5 4.5-3 7-6.5s4.5-6.5 8-8" /><circle cx="4.5" cy="19.5" r="1.2" fill="currentColor" /></g>,
  select: <path d="M6 4.5v13.5l3.6-3.4 2.6 5.4 2.3-1.1-2.6-5.3 4.9-.3z" stroke-linejoin="round" />,
  erase: <g><path d="m9.5 19.5-4.2-4.2a1.5 1.5 0 0 1 0-2.1l8.4-8.4a1.5 1.5 0 0 1 2.1 0l3.5 3.5a1.5 1.5 0 0 1 0 2.1L12 17.7" /><path d="M9.5 19.5h10" /><path d="m8.5 10.5 5.5 5.5" /></g>,
  pencil: <g><path d="M5 19l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18z" stroke-linejoin="round" /><path d="m14.5 6.5 3 3" /></g>,
  ink: <g><path d="M5 19.5c1.5-3 1-5 3-7s5.5-2 7.5-4L19 5" /><path d="M5 19.5c3.5.2 6-1.2 7.5-3.5" /></g>,
  spray: <g fill="currentColor" stroke="none"><circle cx="6" cy="16" r="1.4" /><circle cx="10" cy="12.5" r="1.1" /><circle cx="7.5" cy="9" r="0.9" /><circle cx="12.5" cy="17" r="1" /><circle cx="14" cy="9.5" r="1.3" /><circle cx="17.5" cy="13" r="0.9" /><circle cx="17" cy="6" r="1.1" /><circle cx="11" cy="5.5" r="0.8" /><circle cx="19" cy="18" r="0.8" /></g>,
  wash: <g><path d="M12 4.5c3 4 5.5 6.8 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2.7 2.5-5.5 5.5-9.5z" /><path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.6" /></g>,
  stardust: <g><path d="M9 5.5v5M6.5 8h5" /><path d="M16.5 4v3M15 5.5h3" /><path d="M15 11.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" stroke-linejoin="round" /><path d="M4.5 19.5c2-1 3.5-2.5 5-5" /></g>,
  echo: <g><circle cx="6" cy="12" r="2" fill="currentColor" stroke="none" /><path d="M11 8.5a5 5 0 0 1 0 7" /><path d="M15 6a8.5 8.5 0 0 1 0 12" opacity=".7" /><path d="M19 3.8a12 12 0 0 1 0 16.4" opacity=".4" /></g>,
  twin: <g><path d="M4.5 13c3-1 4.5-6 8-6.5s4.5 2.5 7 2" /><path d="M4.5 18c3-1 4.5-6 8-6.5s4.5 2.5 7 2" opacity=".55" /></g>,
  trash: <g><path d="M5 7h14" /><path d="M9.5 7V5h5v2" /><path d="M7 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7" /></g>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  folder: <path d="M4 7.5V17a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 17V9.5A1.5 1.5 0 0 0 18.5 8h-6.8L9.8 5.5H5.5A1.5 1.5 0 0 0 4 7v.5z" stroke-linejoin="round" />,
  download: <g><path d="M12 4.5v10" /><path d="m7.5 10.5 4.5 4.5 4.5-4.5" /><path d="M5 19.5h14" /></g>,
  upload: <g><path d="M12 15V5" /><path d="M7.5 9 12 4.5 16.5 9" /><path d="M5 19.5h14" /></g>,
  sliders: <g><path d="M5 7h8M17 7h2M5 17h2M11 17h8" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></g>,
  metronome: <g><path d="M9 4.5h6l3 15H6z" stroke-linejoin="round" /><path d="M12 15.5 16.5 7" /><path d="M7.5 15.5h9" /></g>,
  volume: <g><path d="M4.5 9.5v5h3.5l4.5 4V5.5L8 9.5z" stroke-linejoin="round" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></g>,
  mute: <g><path d="M4.5 9.5v5h3.5l4.5 4V5.5L8 9.5z" stroke-linejoin="round" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></g>,
  copy: <g><rect x="8.5" y="8.5" width="11" height="11" rx="1.5" /><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></g>,
  paste: <g><path d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5v12A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-12A1.5 1.5 0 0 0 17.5 5H15" /><rect x="9" y="3.5" width="6" height="3" rx="1" /></g>,
  up: <path d="m6.5 14.5 5.5-5.5 5.5 5.5" />,
  down: <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  left: <path d="m14.5 6.5-5.5 5.5 5.5 5.5" />,
  right: <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />,
  stretch: <g><path d="M4 12h16" /><path d="m7 9-3 3 3 3M17 9l3 3-3 3" /><path d="M12 6v12" opacity=".4" /></g>,
  squeeze: <g><path d="M4 12h5M15 12h5" /><path d="m6.5 9 3 3-3 3M17.5 9l-3 3 3 3" /><path d="M12 6v12" opacity=".4" /></g>,
  flipv: <g><path d="M4 12h16" stroke-dasharray="2 2.5" /><path d="M8 4.5 12 8.5l4-4" /><path d="M8 19.5l4-4 4 4" /></g>,
  fliph: <g><path d="M12 4v16" stroke-dasharray="2 2.5" /><path d="M4.5 8 8.5 12l-4 4" /><path d="M19.5 8l-4 4 4 4" /></g>,
  dice: <g><rect x="4.5" y="4.5" width="15" height="15" rx="3" /><g fill="currentColor" stroke="none"><circle cx="9" cy="9" r="1.3" /><circle cx="15" cy="15" r="1.3" /><circle cx="15" cy="9" r="1.3" /><circle cx="9" cy="15" r="1.3" /><circle cx="12" cy="12" r="1.3" /></g></g>,
  hand: <g><path d="M8 13V7.5a1.5 1.5 0 0 1 3 0V12" /><path d="M11 11V5.5a1.5 1.5 0 0 1 3 0V12" /><path d="M14 11.5V7a1.5 1.5 0 0 1 3 0v6.5a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L3.8 14a1.5 1.5 0 0 1 2.5-1.6L8 14.5" /></g>,
  soften: <g><path d="M4 16c2.5 0 3.5-8 8-8s5.5 8 8 8" /><path d="M4 19.5h16" opacity=".4" /></g>,
  louder: <g><path d="M4 18 20 6v12z" stroke-linejoin="round" /></g>,
  quieter: <g><path d="M4 6l16 12H4z" stroke-linejoin="round" /></g>,
  thin: <g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" opacity=".3" /><circle cx="18" cy="12" r="1.6" /></g>,
  magnet: <g><path d="M6 4.5v7a6 6 0 0 0 12 0v-7" /><path d="M10 4.5v7a2 2 0 0 0 4 0v-7" /><path d="M6 8h4M14 8h4" /></g>,
  layers: <g><path d="m12 4.5 8 4-8 4-8-4z" stroke-linejoin="round" /><path d="m4 12.5 8 4 8-4" /><path d="m4 16.5 8 4 8-4" opacity=".5" /></g>,
  more: <g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></g>,
  wave: <path d="M3.5 12c1.5-5 3-5 4.5 0s3 5 4.5 0 3-5 4.5 0 3 5 3.5 2" />,
  sparkle: <path d="M12 4l1.6 5.4L19 11l-5.4 1.6L12 18l-1.6-5.4L5 11l5.4-1.6z" stroke-linejoin="round" />,
  ear: <g><path d="M7.5 9.5a4.5 4.5 0 0 1 9 0c0 2.5-2 3.5-3 5s-1 4-3.5 4a2.5 2.5 0 0 1-2.5-2.5" /><path d="M10 10a2 2 0 0 1 4 0c0 1-.8 1.5-1.5 2" /></g>,
  power: <g><path d="M12 4v7" /><path d="M7 7a7 7 0 1 0 10 0" /></g>,
  edit: <g><path d="M5 19h4L19 9l-4-4L5 15z" stroke-linejoin="round" /></g>,
  solo: <g><circle cx="12" cy="12" r="7" /><path d="M14.5 9.5a2.5 2.5 0 0 0-5 .2c0 2.6 5 1.6 5 4.4a2.5 2.5 0 0 1-5 .2" /></g>,
  library: <g><path d="M5 5v14M9 5v14" /><path d="m13 5.5 3.5-1 3 14-3.5 1z" stroke-linejoin="round" /></g>,
  octUp: <g><path d="m6.5 12.5 5.5-5.5 5.5 5.5" /><path d="m6.5 17.5 5.5-5.5 5.5 5.5" opacity=".5" /></g>,
  octDown: <g><path d="m6.5 6.5 5.5 5.5 5.5-5.5" opacity=".5" /><path d="m6.5 11.5 5.5 5.5 5.5-5.5" /></g>,
  zoomIn: <g><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4.5 4.5M8 10.5h5M10.5 8v5" /></g>,
  zoomOut: <g><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4.5 4.5M8 10.5h5" /></g>,
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22 }: { name: IconName | string; size?: number }) {
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {paths[name] ?? null}
    </svg>
  );
}
