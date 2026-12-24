/** Which panel or dialog is open. Kept apart from the garden: none of it is part of the work. */
import { store } from '../app/store';
import type { Incoming } from '../music/exchange';
import type { WrfDoc } from '@core/storage/wrf';

export type Sheet = null | 'world' | 'voice' | 'herb' | 'export' | 'gardens' | 'family' | 'look';
export type Ask = { kind: 'melody'; look: Incoming; from: string; back?: Record<string, unknown>; note?: string } | { kind: 'rhythm'; doc: WrfDoc; name: string } | null;
export const ui = {
  sheet: null as Sheet, ask: null as Ask, aim: null as null | 'melody' | 'backing',
  open(s: Sheet) { ui.sheet = ui.sheet === s ? null : s; store.emit(); },
  close() { ui.sheet = null; ui.ask = null; store.emit(); },
  /** Set by Guide.tsx (avoids a circular import). */
  guide: (_path: 'blank' | 'mine' | 'backing' | 'stuck') => {},
  pickFile: () => {},
};
