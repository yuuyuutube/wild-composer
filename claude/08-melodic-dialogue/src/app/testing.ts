/** Only loaded with ?test: lets the end-to-end checks read the state behind the screen. */
import { parseWild } from '@core/storage/wmf';
import { wav } from '@kit/io';
import { cutPlan } from './io';
import { deskJam } from './jam';
import { desk } from './lab';
import type { store } from './store';
import { projectOf, trial } from './work';

export function open(s: typeof store) { (window as unknown as { __t: unknown }).__t = { s, projectOf, parseWild, trial, deskJam, desk, async loud(cut: string, seconds = 8) { const r = await wav(cutPlan(s.w, cut), { seconds }); return { peak: r.peak, seconds: r.seconds }; } }; }
