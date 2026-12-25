// Renders the ten listening sets of §32 in Chrome, reads every file back and writes WAV + note names + a README. node scripts/listening-pack.mjs [--set=01,09]
import { createServer } from 'node:http';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle, chromium } from '../../kit/scripts/_build.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = resolve(HERE, '../../evaluation/08-melodic-dialogue/listening'), t0 = Date.now(); mkdirSync(OUT, { recursive: true });
const SETS = [['01', '四個音的多種回答'], ['02', '相同主旋律的八種副旋律'], ['03', '不同音樂人格的演奏'], ['04', '不同對位關係'], ['05', '有留白與無留白'], ['06', '主角交換'], ['07', '主旋律與低音對話'], ['08', '一個動機在多個樂手之間傳遞'], ['09', '一段完整多輪排練'], ['10', '由共同創作發展出的完整片段']], want = process.argv.find((x) => x.startsWith('--set='))?.slice(6).split(',');
const js = (await bundle(join(HERE, 'listening.ts'), { write: false, format: 'iife' })).outputFiles[0].text, srv = createServer((_, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset=utf-8>'); }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ channel: 'chrome' }), got = {}, todo = SETS.map((s) => s[0]).reverse().filter((id) => !want || want.includes(id)); let bad = 0;
const work = async () => { for (let id; (id = todo.shift());) { const p = await b.newPage(); p.setDefaultTimeout(0); try { await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.addScriptTag({ content: js }); got[id] = await p.evaluate((x) => window.go(x), id); } catch (e) { bad++; got[id] = []; console.log(`FAIL ${id} ${e.message.split('\n')[0]}`); } await p.close(); } };
await Promise.all(Array.from({ length: 6 }, work)); await b.close(); srv.close();
const n = (x, k = 1) => x.toFixed(k), cell = (x) => String(x).replace(/\|/g, '／').replace(/\n/g, ' ');
if (!want) for (const f of readdirSync(OUT)) if (/^\d\d-.*\.(wav|txt|wild\.json)$/.test(f)) rmSync(join(OUT, f));
const man = SETS.filter(([id]) => got[id]).map(([id, title]) => ({ id, title, items: got[id].map(({ wav, notes, work, ...x }) => {
  writeFileSync(join(OUT, `${x.file}.wav`), Buffer.from(wav, 'base64')); writeFileSync(join(OUT, `${x.file}.txt`), `${notes}\n`); writeFileSync(join(OUT, `${x.file}.wild.json`), work);
  const why = [x.peak <= 0.02 && '沒有聲音', x.peak >= 1 && '爆音', x.sounding < 0.2 && '幾乎都是靜音', x.seconds < x.want - 0.01 && '太短', !x.readable && '作品檔讀不回來', !x.intact && '原本的旋律變了'].filter(Boolean); if (why.length) { bad++; console.log(`FAIL ${x.file} ${why}`); } return { ...x, ok: !why.length }; }) }));
const all = man.flatMap((s) => s.items), dup = []; for (const s of man) { const seen = new Map(); for (const i of s.items) { const k = `${n(i.lufs, 3)} ${n(i.peak, 5)} ${n(i.sounding, 5)}`; if (seen.has(k)) dup.push(`${seen.get(k)} = ${i.file}`); seen.set(k, i.file); } } if (dup.length) { bad++; console.log('FAIL 一模一樣的檔案', dup.join('；')); }
if (!want) { writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ listened: false, sets: man }, null, 1)); writeFileSync(join(OUT, 'README.md'), `# 08 聽測包

這裡只寫每一段可以聽什麼，以及檔案的技術數字。沒有人或程式評過好不好聽，請你自己聽。

每一段有三個檔：\`.wav\` 聲音、\`.txt\` 每個聲部的音名與當下和弦、\`.wild.json\` 作品檔（01–08 都能打開）。

- 峰值：最大音量，0 dBFS 是上限。
- 響度：LUFS，K 加權的整段平均，數字越大越大聲。比較兩段時先把音量調到差不多。
- 有聲：音量高於 −80 dBFS 的時間比例。

${man.map((s) => `## ${s.id} ${s.title}\n\n| 檔案 | 聽什麼 | 這一段的事實 | 秒 | 峰值 dBFS | LUFS | 有聲 |\n|---|---|---|---|---|---|---|\n${s.items.map((i) => `| ${i.file} | **${cell(i.name)}**　${cell(i.hear)} | ${cell(i.facts)} | ${n(i.seconds)} | ${n(i.peakDb)} | ${n(i.lufs)} | ${Math.round(i.sounding * 100)}% |`).join('\n')}\n`).join('\n')}
重新產生：在 \`08-melodic-dialogue\` 執行 \`node scripts/listening-pack.mjs\`。
`); }
const r = (k) => `${n(Math.min(...all.map((i) => i[k])))} 到 ${n(Math.max(...all.map((i) => i[k])))}`; console.log(`${all.length} 段，${bad} FAIL，峰值 ${r('peakDb')} dBFS，${r('lufs')} LUFS，${r('seconds')} 秒，用了 ${n((Date.now() - t0) / 1000)} 秒`); process.exit(bad ? 1 : 0);
