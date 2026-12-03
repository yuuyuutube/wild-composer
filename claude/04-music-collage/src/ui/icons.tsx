/** 04's extra line icons, same grid and stroke as the shared set; anything else falls back to it. */
import type { JSX } from 'preact';
import { Icon as CoreIcon } from '@core/ui/icons';

const extra: Record<string, JSX.Element> = {
  scissors: <g><circle cx="6.5" cy="7" r="2.5" /><circle cx="6.5" cy="17" r="2.5" /><path d="M8.6 8.4 19 16M8.6 15.6 19 8" /></g>,
  lock: <g><rect x="5.5" y="10.5" width="13" height="9" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></g>,
  unlock: <g><rect x="5.5" y="10.5" width="13" height="9" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2" /></g>,
  eraser: <g><path d="m14 5 5 5-8.5 8.5H6L4 16.5z" stroke-linejoin="round" /><path d="m9.5 9.5 5 5M11 18.5h8" /></g>,
  cards: <g><rect x="3.5" y="7" width="5" height="10" rx="1.2" /><rect x="9.5" y="7" width="5" height="10" rx="1.2" /><rect x="15.5" y="7" width="5" height="10" rx="1.2" /></g>,
  seam: <g><path d="M4 7h6M4 12h6M4 17h6M14 7h6M14 12h6M14 17h6" /><path d="M12 4v16" stroke-dasharray="1.5 2.5" /></g>,
  sprout: <g><path d="M12 20v-8" /><path d="M12 12c0-3.5-2.5-6-6.5-6 0 3.5 2.5 6 6.5 6z" /><path d="M12 14c0-3 2.2-5.5 6.5-5.5 0 3-2.2 5.5-6.5 5.5z" /></g>,
  curve: <g><path d="M3.5 17c3 0 3.5-9 7-9s3.5 6 6 6 2.5-4 4-4" /><path d="M3.5 20.5h17" opacity=".4" /></g>,
  send: <g><path d="M4.5 12h10" /><path d="m11 8 4 4-4 4" /><rect x="16.5" y="6" width="3.5" height="12" rx="1" /></g>,
  people: <g><circle cx="8.5" cy="9" r="2.6" /><circle cx="16" cy="9.5" r="2.2" /><path d="M3.8 18.5c.6-3 2.4-4.5 4.7-4.5s4.1 1.5 4.7 4.5" /><path d="M14 14.3c.6-.2 1.3-.3 2-.3 2 0 3.5 1.3 4 4" /></g>,
  rest: <g><rect x="4" y="9" width="16" height="6" rx="1.5" stroke-dasharray="2 2.2" /></g>,
  split: <g><rect x="3.5" y="7" width="7" height="10" rx="1.2" /><rect x="13.5" y="7" width="7" height="10" rx="1.2" /></g>,
  wizard: <g><path d="M5 19 15.5 8.5" /><path d="m14 7 3 3" /><path d="M18 3.5v3M16.5 5h3M7 4.5v2M6 5.5h2M19.5 14v2M18.5 15h2" /></g>,
  ab: <g><path d="M4 17 7 7l3 10M5 14h4" /><path d="M14 7v10h3.2a2.6 2.6 0 0 0 0-5.2H14M14 11.8h2.8a2.4 2.4 0 0 0 0-4.8H14" /></g>,
  repeat: <g><rect x="3.5" y="7.5" width="7" height="9" rx="1.2" /><rect x="13.5" y="7.5" width="7" height="9" rx="1.2" stroke-dasharray="2 2" /></g>,
  grip: <g fill="currentColor" stroke="none"><circle cx="9" cy="7" r="1.3" /><circle cx="15" cy="7" r="1.3" /><circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" /><circle cx="9" cy="17" r="1.3" /><circle cx="15" cy="17" r="1.3" /></g>,
  flag: <g><path d="M6 20V4.5" /><path d="M6 5h11l-2.5 3.5L17 12H6" stroke-linejoin="round" /></g>,
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const e = extra[name];
  if (!e) return <CoreIcon name={name} size={size} />;
  return (
    <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{e}</svg>
  );
}

export function IBtn(props: { icon: string; label: string; onClick?: (e: MouseEvent) => void; active?: boolean; disabled?: boolean; size?: 'sm' | 'md' | 'lg'; showLabel?: boolean; pressed?: boolean; class?: string; data?: string }) {
  const { icon, label, size = 'md' } = props;
  return (
    <button type="button" class={`ibtn ibtn-${size}${props.active ? ' is-active' : ''}${props.showLabel ? ' has-label' : ''} ${props.class ?? ''}`}
      aria-label={label} title={label} aria-pressed={props.pressed} disabled={props.disabled} onClick={props.onClick} data-act={props.data}>
      <Icon name={icon} size={size === 'lg' ? 26 : size === 'sm' ? 18 : 22} />
      {props.showLabel && <span class="ibtn-label">{label}</span>}
    </button>
  );
}
