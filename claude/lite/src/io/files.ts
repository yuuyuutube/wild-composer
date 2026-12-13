/** Downloads: WAV, backups, exchange files, cover picture. */
import { encodeWav } from '@core/storage/wav';
import { exportWild } from '@core/storage/wmf';
import { serializeWrf } from '@core/storage/wrf';
import { drawScene } from '../art/scenes';
import { stats } from '../audio/render';
import { player } from '../audio/player';
import { songRequest } from '../audio/previews';
import { genre } from '../music/genres';
import { makeLiteBackup } from '../store/db';
import { APP_REV, type Work } from '../store/work';
import { collageBackup, harmonyWmf, melodyWmf, rhythmWrf, sanitizeName } from './exchange';

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const text = (s: string, type = 'application/json') => new Blob([s], { type });

export const baseName = (w: Work) => sanitizeName(w.name || `${genre(w.genre).scene}的作品`);

/** The full mix as it plays (no loudness matching; the safety limiter only). */
export async function wavOf(w: Work): Promise<{ blob: Blob; peak: number; seconds: number }> {
  const r = songRequest(w);
  const buf = await player.buffer(r.key, r.make); // the same buffer the page plays
  const chs = [buf.getChannelData(0), buf.getChannelData(1)];
  const st = stats(buf);
  return { blob: new Blob([encodeWav(chs, buf.sampleRate) as BlobPart], { type: 'audio/wav' }), peak: st.peak, seconds: buf.duration };
}

export type ExportKind = 'wav' | 'backup' | 'cover' | 'melodyA' | 'melodyB' | 'harmony' | 'rhythm' | 'collage';

export async function exportFile(w: Work, kind: ExportKind): Promise<{ blob: Blob; name: string }> {
  const n = baseName(w);
  switch (kind) {
    case 'wav': return { blob: (await wavOf(w)).blob, name: `${n}.wav` };
    case 'backup': return { blob: text(makeLiteBackup([w], `CLAUDE LITE ${APP_REV}`)), name: `${n}.lite-backup.json` };
    case 'cover': return { blob: await coverSvg(w), name: `${n}-封面.svg` };
    case 'melodyA': return { blob: text(exportWild(melodyWmf(w, 'melodyA'))), name: `${n}-主旋律.wild-music.json` };
    case 'melodyB': return { blob: text(exportWild(melodyWmf(w, 'melodyB'))), name: `${n}-第二段旋律.wild-music.json` };
    case 'harmony': return { blob: text(exportWild(harmonyWmf(w))), name: `${n}-和聲.wild-music.json` };
    case 'rhythm': return { blob: text(serializeWrf(rhythmWrf(w))), name: `${n}-節奏.wild-rhythm.json` };
    case 'collage': return { blob: text(collageBackup(w)), name: `${n}-04專案.collage-backup.json` };
  }
}

/** Cover: the scene picture with the title on a paper band below it (text never on the picture). */
export async function coverPng(w: Work, size = 1200): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const g = cv.getContext('2d')!;
  const artH = Math.round(size * 0.78);
  g.save();
  g.beginPath(); g.rect(0, 0, size, artH); g.clip();
  drawScene(g, w.genre, size, artH, 6.5, { energy: 1 });
  g.restore();
  g.fillStyle = '#f1e6d2'; g.fillRect(0, artH, size, size - artH);
  g.fillStyle = '#232b3a';
  g.font = `700 ${Math.round(size * 0.06)}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  g.textBaseline = 'middle';
  const title = baseName(w);
  g.fillText(title, size * 0.06, artH + (size - artH) * 0.42, size * 0.88);
  g.font = `400 ${Math.round(size * 0.028)}px "Noto Sans TC", "PingFang TC", sans-serif`;
  g.fillStyle = '#4b5563';
  g.fillText(`${genre(w.genre).scene}・CLAUDE LITE`, size * 0.06, artH + (size - artH) * 0.75);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('cover'))), 'image/png'));
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** SVG cover: the scene picture (embedded image) and the title as real SVG text below it. */
export async function coverSvg(w: Work, size = 1200): Promise<Blob> {
  const artH = Math.round(size * 0.78);
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = artH;
  drawScene(cv.getContext('2d')!, w.genre, size, artH, 6.5, { energy: 1 });
  const png = cv.toDataURL('image/jpeg', 0.9); // the paper grain makes a PNG ten times larger
  const font = `'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <title>${esc(baseName(w))}</title>
  <rect width="${size}" height="${size}" fill="#f1e6d2"/>
  <image x="0" y="0" width="${size}" height="${artH}" href="${png}" xlink:href="${png}"/>
  <text x="${size * 0.06}" y="${artH + (size - artH) * 0.47}" font-family="${font}" font-weight="700" font-size="${Math.round(size * 0.06)}" fill="#232b3a">${esc(baseName(w))}</text>
  <text x="${size * 0.06}" y="${artH + (size - artH) * 0.8}" font-family="${font}" font-size="${Math.round(size * 0.028)}" fill="#4b5563">${esc(genre(w.genre).scene)}・CLAUDE LITE</text>
</svg>
`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

export function readFileText(f: File, max = 30 * 1024 * 1024): Promise<string> {
  if (f.size > max) return Promise.reject(new Error('檔案太大'));
  return f.text();
}
