/** The specimen picture: the vessel, its name, and how it was made. */
import type { Instrument } from '@kit/instrument';
import { fileName } from '@kit/io';
import { FAMILIES, skinOf, specimenById } from '../library';
import { drawVessel, lookOf } from './form';

export async function takeCard(i: Instrument) {
  const W = 1200, H = 1500, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.fillStyle = '#eeeae2'; x.fillRect(0, 0, W, H);
  x.save(); x.scale(2.4, 2.4); drawVessel(x, { x: 30, y: 30, w: 440, h: 460 }, lookOf(i, skinOf(i)), { spin: 0.5, notes: [], wobbleT: 0, level: 0, reduced: true, handles: false, active: null, hint: [0, 0, 0, 0], press: 0 }); x.restore();
  const font = '"Helvetica Neue", Helvetica, "PingFang TC", sans-serif', fam = FAMILIES.find((f) => f.id === i.family)?.name ?? '', from = i.lineage?.parents.map((p) => p.name).join('、'); x.textAlign = 'center'; x.fillStyle = '#1e1c1a'; x.font = `600 58px ${font}`; x.fillText(i.name, W / 2, 1300, W - 160); x.fillStyle = '#5e5850'; x.font = `400 28px ${font}`; x.fillText([fam, from && `來自${from}`, specimenById(i.id)?.made].filter(Boolean).join('　').slice(0, 60), W / 2, 1362, W - 160);
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png')); if (!b) throw new Error('這個瀏覽器畫不出圖片'); const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = fileName(i.name, '.png'); a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}
