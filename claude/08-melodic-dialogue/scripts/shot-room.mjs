// The rehearsal room without the app: node scripts/shot-room.mjs <outDir> [name-filter]
// Mounts the real component in Chrome with the pieces of src/ui/room/demo.ts. `openRoom` is also what the gesture check uses.
import http from 'node:http'; import { mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { bundle, chromium } from '../../kit/scripts/_build.mjs';
const here = fileURLToPath(new URL('..', import.meta.url));
const entry = `
import { render } from 'preact'; import { useState } from 'preact/hooks';
import { Room } from '${here}src/ui/Room.tsx'; import { Player } from '${here}src/ui/Player.tsx'; import { demos } from '${here}src/ui/room/demo.ts';
import { spaceOf, roughPhrases, linksOf } from '${here}src/ui/room/layout.ts'; import { drawRoom, drawLive, strandsOf, arcsOf } from '${here}src/ui/room/scene.ts'; import { PEOPLE, still } from '${here}src/ui/room/people.ts'; import { looksFor, LOOKS } from '${here}src/ui/room/looks.ts';
const W = window; W.lib = { demos, spaceOf, roughPhrases, linksOf, drawRoom, drawLive, strandsOf, arcsOf, PEOPLE, still, looksFor, LOOKS }; W.log = [];
function Host() { const [s, set] = useState(W.init); W.state = s; W.set = (x) => set((o) => ({ ...o, ...x }));
  return <Room {...s} getPos={() => W.pos ?? null} onFocus={(focus) => W.set({ focus })} onSelect={(selected) => W.set({ selected })} onRange={(range) => W.set({ range })} onSeek={(t) => W.log.push(['seek', t])} onHear={(v, p) => W.log.push(['hear', v, p])} onKept={(v) => W.log.push(['kept', v])} onCut={(v, l, r, at) => W.log.push(['cut', v, l, r, at])}
    onEdit={(v, notes, phase, label) => { W.log.push(['edit', v, phase, label, notes.length]); if (phase !== 'start') set((o) => ({ ...o, voices: o.voices.map((q) => (q.id === v ? { ...q, notes } : q)) })); }} />; }
W.open = (k, x = {}) => { const d = typeof k === 'object' ? k : demos()[k]; W.pos = null; W.log = []; W.init = { ground: d.ground, voices: d.voices, focus: d.voices[0].id, look: d.look, players: d.players, links: d.links, turns: d.turns, ...x }; render(null, document.body); document.body.innerHTML = '<div id=a style="position:fixed;inset:0;background:#eeeae2"></div>'; render(<Host />, document.getElementById('a')); };
W.people = (state, size, ink) => { document.body.innerHTML = '<div id=a style="background:#eeeae2;padding:16px;display:flex;flex-wrap:wrap;gap:14px;align-items:end"></div>'; render(<>{PEOPLE.map((p, i) => <Player key={p} id={p} state={state} size={size} ink={['#1e1c1a', '#7a4a36', '#5b5f3a', '#44566a'][i % 4]} />)}</>, document.getElementById('a')); };
`;
export async function openRoom(o = {}) {
  const out = (await bundle({ contents: entry, resolveDir: here, loader: 'tsx' }, { write: false, format: 'iife', outdir: '/x' })).outputFiles, js = out.find((f) => f.path.endsWith('.js')).text, css = out.find((f) => f.path.endsWith('.css'))?.text ?? '';
  const srv = http.createServer((_, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}</style>'); }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch({ channel: 'chrome' }), ctx = await b.newContext({ deviceScaleFactor: 2, ...o }), p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.addStyleTag({ content: css }); await p.addScriptTag({ content: js });
  return { p, errors, close: async () => { await b.close(); srv.close(); } };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [out = '.', only = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true }); const { p, errors, close } = await openRoom();
  const B = 3840, D = [1000, 620], M = [366, 420], jobs = [];
  ['answer', 'canon', 'tune', 'turns'].forEach((n, i) => { jobs.push([`${n}-d`, D, i, {}, null], [`${n}-m`, M, i, {}, null]); });
  jobs.push(['answer-play', D, 0, {}, 1.6 * B], ['answer-pass', D, 0, {}, 1.95 * B], ['answer-m-play', M, 0, { focus: 'echo' }, 2.4 * B], ['canon-shared', D, 1, { layout: 'shared' }, 2.3 * B], ['tune-shared', D, 2, { layout: 'shared', focus: 'long' }, null], ['turns-play', D, 3, {}, 4.4 * B], ['canon-shared-m', M, 1, { layout: 'shared' }, null],
    ['ghost', D, 0, { ghost: 'echo' }, null], ['names', D, 2, { show: { names: true }, selected: ['tune3', 'tune4'], range: { a: B * 2, b: B * 4 } }, null], ['locked', D, 1, { lock: true }, null], ['wide', [1400, 800], 3, {}, 2.1 * B], ['many', D, 0, { twelve: true }, 1.3 * B]);
  for (const [n, [w, h], k, x, pos] of jobs) { if (only && !n.includes(only)) continue; await p.setViewportSize({ width: w, height: h });
    await p.evaluate(([k, x]) => { const d = lib.demos()[k], o = { ...x }; if (o.ghost) { const e = d.voices.find((v) => v.id === o.ghost), ns = e.notes; o.voices = d.voices.map((v) => (v === e ? { ...v, notes: ns.filter((n) => n.t > 3840 * 5) } : v)); o.ghost = { voice: e.id, notes: ns.filter((n) => n.t < 3840 * 5) }; o.links = []; } if (o.lock) { o.voices = d.voices.map((v, i) => (i === 2 ? { ...v, lock: true } : i === 0 ? { ...v, held: [{ a: 3840 * 4, b: 3840 * 6 }] } : v)); delete o.lock; } delete o.twelve; open(d, o); }, [k, x]);
    await p.waitForTimeout(80); await p.evaluate((q) => { window.pos = q; }, pos); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png` }); }
  if (!only || 'people'.includes(only)) for (const s of ['play', 'listen', 'silent', 'offer']) { await p.setViewportSize({ width: 1180, height: 170 }); await p.evaluate((s) => people(s, 110), s); await p.screenshot({ path: `${out}/people-${s}.png` }); }
  console.log(errors.length ? errors : 'no errors'); await close();
}
