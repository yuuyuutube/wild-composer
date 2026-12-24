/**
 * Writes docs/MATERIALS.md from the library itself: `node scripts/materials.mjs` (add --check to only compare).
 * Numbers are measured on the finished notes under the listening room's fixed conditions, so they can be repeated.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = resolve(root, 'docs/MATERIALS.md');
const vite = await createServer({ root, configFile: resolve(root, 'vite.config.ts'), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const [L, F, C, M, T, P] = await Promise.all(['/src/music/lib/index.ts', '/src/lab/fixed.ts', '/src/lab/compare.ts', '/src/lab/measure.ts', '/src/music/theory.ts', '/src/state/piece.ts'].map((u) => vite.ssrLoadModule(u)));
  const { BAR, BEAT, noteName } = T, STEPS = ['comp', 'rhythm', 'melody', 'second', 'form', 'ending'];
  const lines = [], put = (...x) => lines.push(...x), esc = (s) => String(s).replaceAll('|', '／').replace(/\s*\n\s*/g, ' '), code = (s) => `\`${s}\``, r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
  const feelName = (f) => (f === 'swing' ? '搖擺' : '直拍'), chords = (t) => t.split('|').map((x) => x.trim()).join(' － ');
  const LEAD = { A: 'A', A2: 'A′', B: 'B', B2: 'B′', C: 'C（疏）', head: 'A 開頭', tail: 'A 尾', '-': '無旋律' }, OTHER = { answer: '對句', third: '三度', long: '長音', octave: '八度' };
  const DRUM = { full: '全鼓', light: '輕鼓', top: '只有鈸', kick: '只有大鼓', '-': '無鼓' }, BASS = { full: '低音', two: '二拍低音', root: '長低音', '-': '無低音' }, CHORD = { full: '和弦', soft: '輕和弦', hold: '長和弦', one: '一拍和弦', '-': '無和弦' };

  const facts = {
    comp: { head: '速度・調・拍感／和弦（前四；後四；結尾）／前兩小節起音／八小節的量', of: (scene, m) => {
      const s = F.soundOf(scene, 'comp', m.id), h = s.music.flatMap((x) => M.notesOf(x, 'harmony')), b = s.music.flatMap((x) => M.notesOf(x, 'bass')), a = s.music[0], mean = (ns) => r2(ns.reduce((q, n) => q + n.d, 0) / ns.length / BEAT);
      return [`${m.bpm}・${F.keyName(s.key)}・${feelName(m.feel)}`, `${chords(m.a)}；${chords(m.b)}；${chords(m.z)}`, `和弦 ${code(M.grid(M.notesOf(a, 'harmony').map((n) => n.t), m.feel, 2))}`, `低音 ${code(M.grid(M.notesOf(a, 'bass').map((n) => n.t), m.feel, 2))}`, `和弦音 ${h.length}（平均 ${mean(h)} 拍）、低音 ${b.length}（平均 ${mean(b)} 拍）`];
    } },
    rhythm: { head: '拍感・花樣長度／前兩小節：低、中、高聲部／每小節敲擊數／鼓件', of: (scene, m) => {
      const d = F.soundOf(scene, 'rhythm', m.id).music[0].drums, g = (z) => code(M.grid(d.filter((h) => M.band(h.s) === z).map((h) => h.t), m.feel, 2));
      return [`${feelName(m.feel)}・${m.bars} 小節`, `低 ${g('low')}`, `中 ${g('mid')}`, `高 ${g('top')}`, `每小節 ${r1(d.length / 4)} 下`, Object.keys(m.steps).join('、')];
    } },
    melody: { head: '音數・平均長度・休止／音域／起音／走向', of: (scene, m) => tune(M.notesOf(F.soundOf(scene, 'melody', m.id).music[0], 'melody'), F.AROUND[scene].comp, scene) },
    second: { head: '音數・平均長度・休止／音域／起音／走向／和原句相比', of: (scene, m) => {
      const s = F.soundOf(scene, 'second', m.id).music[1], ns = M.notesOf(s, 'melody'), a = M.notesOf(F.soundOf(scene, 'melody', F.AROUND[scene].melody).music[0], 'melody'), f = C.feelOf(scene, 'second', m.id);
      return [...tune(ns, F.AROUND[scene].comp, scene), `和原句：音數 ${a.length} → ${ns.length}，起音差 ${r2(M.far(M.cells(a.map((n) => n.t), f), M.cells(ns.map((n) => n.t), f)))}，輪廓差 ${r2(M.shapeGap(a, ns))} 半音`];
    } },
    form: { head: '前七段（旋律・編制）／每段事件數', of: (scene, m) => {
      const s = F.wholeOf(scene, 'form', m.id).music, n = s.slice(0, 7).map(M.amount);
      return [m.secs.map((d, i) => `${i + 1} ${d.name}：${LEAD[d.lead]}${d.by === 'second' ? '（第二樂手）' : ''}${d.oct ? '（低八度）' : ''}${d.other ? `＋${OTHER[d.other]}` : ''}・${CHORD[d.chords]}・${BASS[d.bass]}・${DRUM[d.drums]}${d.fill ? `・過門 ${d.fill} 拍` : ''}`).join('<br>'), `事件數 ${n.join('、')}（最滿是最疏的 ${r1(Math.max(...n) / Math.min(...n))} 倍）`];
    } },
    ending: { head: '最後四小節：量／鼓停在／最後起音・最後聲音／旋律收在', of: (scene, m) => {
      const s = F.soundOf(scene, 'ending', m.id).music[1], l = M.notesOf(s, 'melody'), z = l.at(-1), gap = quiet(s), dr = s.drums.at(-1);
      return [`旋律 ${l.length}、和弦 ${M.notesOf(s, 'harmony').length}、低音 ${M.notesOf(s, 'bass').length}、鼓 ${s.drums.length}`, dr ? `鼓的最後一下在${M.pos(dr.t)}` : '沒有鼓', `最後起音在${M.pos(M.lastStart(s))}，聲音停在${M.lastSound(s) >= 4 * BAR - 60 ? '第 4 小節結束' : M.pos(M.lastSound(s))}`, z ? `旋律收在 ${noteName(z.p)}，長 ${r1(z.d / BEAT)} 拍` : '沒有旋律', s.fade ? `最後 ${s.fade} 拍淡出` : '', gap >= BEAT ? `中間全體安靜 ${r1(gap / BEAT)} 拍` : ''].filter(Boolean);
    } },
  };
  function tune(ns, comp, scene) { const f = L.matOf(scene, 'comp', comp).feel, l = M.line(ns, f); return [`${l.count} 個音・平均 ${r2(l.mean)} 拍・休止 ${Math.round(l.rest * 100)}%`, `${noteName(l.lo)}–${noteName(l.hi)}，四度以上跳進 ${l.leaps} 次`, code(l.grid), l.contour]; }
  /** The longest moment in which nobody plays, before the last sound. */
  function quiet(s) { const e = [...s.parts.flatMap((p) => p.notes.map((n) => [n.t, n.t + n.d])), ...s.drums.map((h) => [h.t, h.t + 120])].sort((a, b) => a[0] - b[0]); let end = 0, best = 0; for (const [a, b] of e) { best = Math.max(best, a - end); end = Math.max(end, b); } return best; }

  const total = L.SCENES.reduce((m, s) => m + STEPS.reduce((q, k) => q + L.LIB[s][k].length, 0), 0);
  put('# 素材清單', '', '> 由 `node scripts/materials.mjs` 從素材庫產生，請不要手改。', '');
  put(`共 ${total} 項。所有音符、節奏與編排都是原創；設計依據的出處見 [RESEARCH.md](RESEARCH.md)。`, '');
  put('| 場景 | 伴奏 | 節奏 | 主旋律 | 第二段旋律 | 整首安排 | 結尾 | 合計 |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const s of L.SCENES) { const n = STEPS.map((k) => L.LIB[s][k].length); put(`| ${L.SCENE_NAMES[s]} | ${n.map((x, i) => (i === 1 && F.hasFeels(s, 'rhythm') ? `${x}（搖擺 ${F.cardsOf(s, 'rhythm', 'swing').length}、直拍 ${F.cardsOf(s, 'rhythm', 'straight').length}）` : x)).join(' | ')} | ${n.reduce((a, b) => a + b, 0)} |`); }
  put('', '## 怎麼量', '');
  put(`- 固定條件和素材試聽室相同：種子 ${F.LAB_SEED}、不移調、每一步的其他選擇都固定。引擎版本 ${P.ENGINE}。`);
  put('- 起音圖每小節 16 格，`x` 是有聲音開始的位置；搖擺素材先還原成記譜位置再畫。');
  put('- 走向：↑↓ 是四個半音以內，⇑⇓ 是更大的跳進，→ 是同音。');
  put('- 「最接近」是同一步裡實際內容最像的另一張。差 0 表示完全相同，1 表示沒有共同處；音色、力度、音量與名稱都不計入。低於門檻的標「未達門檻」。');
  put('- 節奏的低、中、高聲部：低是大鼓與低音手鼓，中是小鼓、邊擊、拍手與木棒，高是鈸、沙鈴與鼓刷。', '');
  const weak = [];
  for (const scene of L.SCENES) {
    put(`## ${L.SCENE_NAMES[scene]}（\`${scene}\`）`, '');
    for (const step of STEPS) {
      put(`### ${F.STEP_NAMES[step]}`, '', F.conditionLine(scene, step), '');
      if (F.hasFeels(scene, step)) put(`直拍的九種改用：${F.conditionLine(scene, step, 'straight').replace(/^每張都固定：/, '')}`, '');
      put(`| ID | 名稱 | 聽得見的差異 | 設計依據 | 實際內容（${facts[step].head}） | 最接近 |`, '| --- | --- | --- | --- | --- | --- |');
      const L0 = L.LIB[scene][step];
      for (const m of L0) {
        const near = L0.filter((x) => x.id !== m.id && (step !== 'rhythm' || x.feel === m.feel)).map((x) => ({ id: x.id, ...C.gapOf(scene, step, m.id, x.id) })).reduce((a, b) => (b.d < a.d ? b : a));
        if (!near.ok) weak.push(`${m.id} 與 ${near.id}（${near.say}）`);
        put(`| \`${m.id}\` | ${esc(m.name)} | ${esc(m.desc)} | ${esc(m.why)} | ${facts[step].of(scene, m).map(esc).join('<br>')} | \`${near.id}\`<br>${near.say}${near.ok ? '' : '<br>**未達門檻**'} |`);
      }
      put('');
    }
  }
  put('## 未達差異門檻', '', ...(weak.length ? weak.map((x) => `- ${x}`) : ['沒有。']), '');
  const text = lines.join('\n');
  if (process.argv.includes('--check')) { const same = existsSync(out) && readFileSync(out, 'utf8') === text; console.log(same ? 'docs/MATERIALS.md 與素材庫一致' : 'docs/MATERIALS.md 已過期，請重新產生'); process.exitCode = same ? 0 : 1; }
  else { writeFileSync(out, text); console.log(`docs/MATERIALS.md：${total} 項，未達門檻 ${weak.length} 筆`); }
} finally { await vite.close(); }
