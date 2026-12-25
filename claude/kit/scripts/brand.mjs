// Draws og.png (1200 × 630) and apple-touch-icon.png (180) for 06, 07 and 08 with each tool's own drawing code: node kit/scripts/brand.mjs [06|07|08 …] [--to=DIR]
import { mkdirSync, readFileSync } from 'node:fs'; import { bundle, chromium, root } from './_build.mjs';
const TOOLS = { '06': ['06-sound-sculpture', 'SOUND SCULPTURE'], '07': ['07-bass-weaver', 'BASS WEAVER'], '08': ['08-melodic-dialogue', 'MELODIC DIALOGUE'] };
const args = process.argv.slice(2), only = args.filter((x) => TOOLS[x]), dir = args.find((x) => x.startsWith('--to='))?.slice(5);
const js = (await bundle({ contents: `
import { drawVessel, lookOf, REST } from '@sound/ui/form'; import { skinOf, soundById } from '@sound/library';
import * as P from '@bass/ui/loom/paint'; import * as L from '@bass/ui/loom/layout';
import { drawPerson } from '@dialogue/ui/room/scene'; import { still } from '@dialogue/ui/room/people'; import { paint } from '@dialogue/ui/room/looks'; import { runs } from '@dialogue/ui/room/strand';
import { line } from '@kit/line'; import { BAR } from '@kit/theory'; import { SONGS, songGround, useSounds } from '@kit/songs';
useSounds(soundById);
const W = 1200, H = 630, PAGE = '#eeeae2', INK = '#1e1c1a';
const page = (d = 1) => { const c = document.createElement('canvas'); c.width = W * d; c.height = H * d; const g = c.getContext('2d'); g.scale(d, d); return [c, g]; };
const art = {
  // five sounds, five materials, standing on one shelf; echoes and rooms are left out so each shape is read alone
  '06': (g) => {
    const row = [['snd-bells', 179, 1.06], ['snd-clarinet', 372, 0.84], ['snd-liquid-drop', 558, 0.95], ['snd-tape-memory', 769, 0.93], ['snd-creature-voice', 999, 0.91]], foot = 470;
    g.beginPath(); g.moveTo(72, foot + 9); g.bezierCurveTo(400, foot + 6, 800, foot + 12, 1128, foot + 8); g.strokeStyle = '#2456a6'; g.lineWidth = 11; g.lineCap = 'round'; g.stroke();
    row.forEach(([id, x, k]) => { const i = soundById(id), h = 440 * k, w = 330 * k, l = { ...lookOf(i, skinOf(i)), pool: null, echo: null, behind: [], twin: 0, pan: 0 }; drawVessel(g, { x: x - w / 2, y: foot - h * 0.91 - 4, w, h }, l, { ...REST, spin: 0.5, wheel: false, ground: false }); });
  },
  // a bass line on the loom, the shuttle half way, one note sounding
  '07': (g) => {
    const s0 = songGround('song-overpass'), show = { chords: true, drums: true, melody: false, backing: false }, w = 720, h = 322, k = 1.6, f = L.frameOf(w, h, show), len = 3 * BAR, ln = line('D2:2@92 F#2:1@80 A2:1@84 | C#2:1.5@90 G#2:.5@74 F#2:2@92 | B1:2@94 D2:1@80 F#2:1@84 | E2:4', { id: 'og' });
    const at = L.winOf(f, len, 3, 0), b = L.boundsOf('pitch', s0, [ln]), s = { g: { ...s0, chords: s0.chords.map((c) => ({ ...c, sym: '' })) }, line: ln, view: 'pitch', show, f, w: at, b, selected: new Set(), range: null }, layer = (fn) => { const c = document.createElement('canvas'); c.width = w * 4; c.height = h * 4; const r = fn(c.getContext('2d')); return [c, r]; };
    const [back] = layer((q) => P.paintBack(q, s, 4)), [yarn, d] = layer((q) => P.paintYarn(q, s, 4)), now = ln.find((n) => n.t === 1 * BAR + 1920), pos = now.t + 960;
    g.save(); g.translate(W / 2 - ((f.x0 + f.x1) / 2) * k, -8); g.scale(k, k); g.drawImage(back, 0, 0, w, h); P.pegs(g, s, null); g.drawImage(yarn, 0, 0, w, h); g.fillStyle = PAGE; g.fillRect(0, 0, f.x0 - 8, h); g.fillRect(0, 0, w, f.top.y - 2); P.paintLit(g, s, d, new Set([now.id]), pos, true); P.paintShuttle(g, s, d, pos); g.restore();
  },
  // one says it, the other answers: each line grows out of its own horn
  '08': (g) => {
    const voice = (flip, who, seat, look, ink, body, foot, text, base, x0, bar) => {
      g.save(); if (flip) { g.translate(W, 0); g.scale(-1, 1); } const out = drawPerson(g, who, seat, still('play'), { x: 72, foot, s: 292, ink: body, paper: PAGE }), row = 13, lo = 67, s = { id: who, base, top: 0, h: 300, lo: 60, hi: 80, size: 28, row, x: (t) => x0 + (t / BAR) * bar, y: (p) => base - (p - lo) * row }, ns = line(text, { id: who }), x = s.x(0), y = s.y(ns[0].p);
      g.beginPath(); g.moveTo(...out); g.bezierCurveTo(out[0] + (x - out[0]) * 0.6, out[1] + 4, x - (x - out[0]) * 0.5, y, x + 6, y); g.strokeStyle = ink; g.lineWidth = 3; g.lineCap = 'round'; g.stroke(); paint(g, look, runs(ns, s), { ink, paper: PAGE, size: 28 }); g.restore();
    };
    voice(false, 'you', 'melody', 'ribbon', INK, INK, 372, 'G4:.5@70 C5:.5@80 E5:2@98 D5:1@76 | C5:.5@78 A4:.5@70 G4:2@84 -:1', 214, 372, 330);
    voice(true, 'storyteller', 'answer', 'brush', '#0b7f86', '#7a4a36', 566, 'G4:.5@66 B4:.5@74 D5:2@90 C5:1@72 | B4:.5@72 A4:.5@66 C5:2@86 -:1', 432, 372, 330);
  },
};
window.og = (k, name) => { const [c, g] = page(2); g.fillStyle = PAGE; g.fillRect(0, 0, W, H); art[k](g); g.fillStyle = INK; g.font = '800 34px "Helvetica Neue", Helvetica, Arial'; g.letterSpacing = '4.8px'; g.fillText(name, 96, 580); document.body.replaceChildren(c); c.style.cssText = 'display:block;width:1200px;height:630px'; };
` }, { write: false, format: 'iife' })).outputFiles[0].text;
const b = await chromium.launch({ channel: 'chrome' });
try {
  for (const k of only.length ? only : Object.keys(TOOLS)) {
    const [folder, name] = TOOLS[k], out = dir ? `${dir}/${k}` : `${root}/${folder}/public`; mkdirSync(out, { recursive: true });
    const p = await b.newPage({ viewport: { width: 1200, height: 630 } }); p.on('pageerror', (e) => { console.error('PAGE ERROR', e.message); process.exitCode = 1; }); await p.setContent('<!doctype html><body style="margin:0">'); await p.addScriptTag({ content: js });
    await p.evaluate(([x, n]) => window.og(x, n), [k, name]); await p.screenshot({ path: `${out}/og.png` });
    const q = await b.newPage({ viewport: { width: 180, height: 180 } }), svg = readFileSync(`${root}/${folder}/public/favicon.svg`, 'utf8').replace('<svg ', '<svg width="180" height="180" style="display:block" ').replace(/(<rect width="64" height="64") rx="\d+"/, '$1');
    await q.setContent(`<body style="margin:0">${svg}</body>`); await q.screenshot({ path: `${out}/apple-touch-icon.png` }); console.log(k, 'ok');
  }
} finally { await b.close(); }
