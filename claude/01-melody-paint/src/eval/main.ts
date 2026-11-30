/**
 * Dev-only evaluation page (eval.html). Renders through the same audio code the
 * app uses (OfflineAudioContext in this browser) and writes real files into
 * ./evaluation via the dev server. Nothing here ships in the production build.
 *
 *   ?task=loudness   → per-timbre RMS / peak of the reference lead (for calibration)
 *   ?task=all        → every evaluation asset + report.json
 */
import refFixture from '../contracts/melody-reference.wild.json';
import freeFixture from '../contracts/free-pitch.wild.json';
import { patchFromTimbre, TIMBRES } from '../audio/patches';
import { bufferChannels, renderProject, safetyScale } from '../audio/render';
import { DEMOS } from '../domain/demos';
import type { Project } from '../domain/types';
import { exportMidi, parseMidi } from '../storage/midi';
import { audioStats, decodeWav, encodeWav } from '../storage/wav';
import { exportWild, parseWild, semanticEqual } from '../storage/wmf';

const log = (s: string) => { const el = document.getElementById('log')!; el.textContent += s + '\n'; };

async function write(path: string, data: Uint8Array | string) {
  const body = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const r = await fetch(`/__eval/write?path=${encodeURIComponent(path)}`, { method: 'POST', body: body.slice().buffer as ArrayBuffer });
  if (!r.ok) throw new Error(`write ${path}: ${r.status}`);
}

async function renderWav(p: Project, portable: boolean) {
  const buf = await renderProject(p, { portable, trackIds: new Set(p.tracks.map((t) => t.id)) });
  const chs = bufferChannels(buf);
  const pre = audioStats(chs, buf.sampleRate);
  const scaled = safetyScale(chs);
  const bytes = encodeWav(chs, buf.sampleRate);
  const back = decodeWav(bytes);
  return { bytes, info: { sampleRate: back.sampleRate, channels: back.channels, bits: back.bits, seconds: +back.seconds.toFixed(4), peakFloat: +pre.peak.toFixed(4), peakPcm: +back.peak.toFixed(4), rmsDb: +(20 * Math.log10(pre.rms || 1e-9)).toFixed(2), nonFinite: pre.nonFinite, safetyScale: scaled } };
}

/** Reference lead melody (same tempo/time/pitch/velocity), one house timbre. */
function leadWith(timbreId: string): Project {
  const src = structuredClone(refFixture) as unknown as Project;
  const t = TIMBRES.find((x) => x.id === timbreId)!;
  const patch = patchFromTimbre(t);
  return {
    ...src,
    id: `eval-lead-${t.id}`,
    title: `參考旋律 · ${t.name}`,
    tracks: [{ ...src.tracks[0], patchId: patch.id }],
    patches: [patch],
    notes: src.notes.filter((n) => n.trackId === 'lead').map(({ sourceStrokeId: _s, ...n }) => n),
    strokes: [],
  };
}

async function loudness() {
  const rows: Array<Record<string, unknown>> = [];
  for (const t of TIMBRES) {
    const { info } = await renderWav(leadWith(t.id), false);
    const portable = await renderWav(leadWith(t.id), true);
    rows.push({ id: t.id, name: t.name, rmsDb: info.rmsDb, peak: info.peakFloat, portableRmsDb: portable.info.rmsDb });
    log(`${t.id.padEnd(8)} rich ${info.rmsDb} dB  peak ${info.peakFloat}   portable ${portable.info.rmsDb} dB`);
  }
  await write('loudness.json', JSON.stringify(rows, null, 2));
  return rows;
}

async function all() {
  const report: Record<string, unknown> = { generatedAt: new Date().toISOString(), userAgent: navigator.userAgent, renderer: 'OfflineAudioContext (this browser), shared voice code with live playback' };
  // 1. fixture round trips + portable WAV
  const fixtures: Array<[string, unknown]> = [['melody-reference', refFixture], ['free-pitch', freeFixture]];
  const rt: Record<string, unknown> = {};
  for (const [name, fx] of fixtures) {
    const text = JSON.stringify(fx);
    const r = parseWild(text);
    if (!r.ok || !r.project) throw new Error(`${name}: ${r.errors.join(' ')}`);
    const out = exportWild(r.project);
    const again = parseWild(out);
    const equal = semanticEqual(JSON.parse(text), JSON.parse(out));
    await write(`roundtrip/${name}.roundtrip.wild.json`, out);
    const wav = await renderWav(r.project, true);
    await write(`wav/${name}.portable.wav`, wav.bytes);
    const rich = await renderWav(r.project, false);
    const midi = exportMidi(r.project);
    const parsed = parseMidi(midi);
    await write(`midi/${name}.mid`, midi);
    rt[name] = { semanticEqual: equal, reimportOk: again.ok, wavPortable: wav.info, wavHouseEngine: rich.info, midi: { tracks: parsed.tracks.length, notes: parsed.tracks.reduce((s, t) => s + t.notes.length, 0), endTicks: parsed.tracks.map((t) => t.endTick), tempo: parsed.tracks[0].tempo } };
    log(`${name}: semantic=${equal} wav ${wav.info.seconds}s peak ${wav.info.peakFloat}`);
  }
  report.fixtures = rt;
  // 2. reference lead × every house timbre (rich), same gain reference
  const tim: Record<string, unknown> = {};
  for (const t of TIMBRES) {
    const p = leadWith(t.id);
    const wav = await renderWav(p, false);
    await write(`timbres/reference-lead-${t.id}.wav`, wav.bytes);
    tim[t.id] = { name: t.name, ...wav.info };
    log(`timbre ${t.id}: ${wav.info.rmsDb} dB peak ${wav.info.peakFloat}`);
  }
  report.timbres = tim;
  // 3. original demos
  const demos: Record<string, unknown> = {};
  for (const d of DEMOS) {
    const p = d.make();
    const text = exportWild(p);
    const ok = parseWild(text);
    if (!ok.ok) throw new Error(`demo ${d.id} invalid: ${ok.errors.join(' ')}`);
    await write(`demos/${d.id}.wild.json`, text);
    const wav = await renderWav(p, false);
    await write(`demos/${d.id}.wav`, wav.bytes);
    demos[d.id] = { title: p.title, notes: p.notes.length, tracks: p.tracks.length, fractionalPitches: p.notes.filter((n) => !Number.isInteger(n.pitch)).length, curves: p.notes.filter((n) => n.pitchCurve).length, ...wav.info };
    log(`demo ${d.id}: ${wav.info.seconds}s peak ${wav.info.peakFloat}`);
  }
  report.demos = demos;
  await write('report.json', JSON.stringify(report, null, 2));
  log('done');
}

const task = new URLSearchParams(location.search).get('task') ?? 'all';
(task === 'loudness' ? loudness() : task === 'phase11' ? import('./phase11').then((m) => m.phase11()) : task === 'phase12' ? import('./phase12').then((m) => m.phase12()) : all())
  .then(() => { document.body.dataset.done = '1'; })
  .catch((e) => { log(`ERROR ${(e as Error).message}`); document.body.dataset.done = 'error'; });
