/** GEN=1 npx vitest run tests/gen-docs.test.ts → docs/MATERIALS.md (the auditable material list). */
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { GENRES, PUBLIC_ORDER } from '../src/music/genres';
import type { GenreId, StepId } from '../src/music/types';
import { STEPS } from '../src/music/types';
import type { ArrangeMat, DevMat, EndingMat, HarmonyMat, MelodyMat, RhythmMat } from '../src/music/catalog';
import { feelName } from '../src/music/feel';

const USE: Record<StepId, string> = { harmony: '伴奏（和弦＋低音＋伴奏樂器）', rhythm: '節奏（鼓、速度、律動）', melodyA: '主旋律 A（4 小節）', melodyB: '第二段旋律 B（4 小節，接在 A 後）', arrange: '整首安排（8 段 × 4 小節）', ending: '結尾（只改第 8 段）' };
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const sec = (a: ArrangeMat) => a.sections.map((s) => `${s.label}:${s.mel}/鼓${s.drums}${s.bass ? '/低' : ''}${s.comp ? `/伴${s.comp}` : ''}${s.pad ? '/墊' : ''}${s.double ? '/疊' : ''}`).join(' → ');

function facts(step: StepId, m: unknown): string {
  switch (step) {
    case 'harmony': { const h = m as HarmonyMat; return `進行 ${h.prog}（對比段 ${h.alt}）；${h.home === 9 ? '以關係小調為家' : '大調'}；伴奏 ${h.comp.voicing}、節奏 \`${h.comp.rhythm}\`${h.comp.arp ? '、分解' : ''}；低音 ${h.bassMode}${h.compTimbre ? `；音色 ${h.compTimbre}` : ''}`; }
    case 'rhythm': { const r = m as RhythmMat; return `${r.tempo} BPM、${feelName(r.feel)}${r.half ? '、半速感' : ''}${r.bassMode ? `、低音 ${r.bassMode}` : ''}；鼓 ${Object.entries(r.steps).map(([v, s]) => `${v} \`${s}\``).join(' ')}`; }
    case 'melodyA': { const d = (m as MelodyMat).design; return `節奏 ${d.rhythm.map((r) => `\`${r}\``).join(' / ')}；動機 [${d.motif.join(',')}]；小節做法 ${d.plan.join('-')}；終止 ${d.cadence}${d.start ? `；起音 ${d.start}` : ''}${d.lift ? `；音域 ${d.lift > 0 ? '+' : ''}${d.lift}` : ''}`; }
    case 'melodyB': return `發展方法 ${(m as DevMat).method}`;
    case 'arrange': return sec(m as ArrangeMat);
    case 'ending': return `類型 ${(m as EndingMat).kind}`;
  }
}

it.runIf(!!process.env.GEN)('write docs/MATERIALS.md', () => {
  const order: GenreId[] = [...PUBLIC_ORDER, 'citypop'];
  let md = `# CLAUDE LITE 素材清單\n\n由 \`tests/gen-docs.test.ts\` 從程式裡的素材資料直接產生（\`GEN=1 npx vitest run tests/gen-docs.test.ts\`），所以和網站用的是同一份。\n\n- ID 永久不變；畫面順序和 ID、種子無關。\n- 「設計依據」的 R-xx 對應 [RESEARCH.md](RESEARCH.md)。\n- 「實際差異」是程式裡的真實參數：進行、伴奏節奏字串（16 格＝一小節，數字＝力度，\`-\`＝延長，\`.\`＝休止）、鼓譜、旋律設計、段落表。\n- 段落表記號：A/B＝主旋律／第二段，C＝稀疏版，A8＝高八度，\`-\`＝沒有旋律；鼓 0–3；低＝低音；伴 1＝只彈第一下、伴 2＝照寫；墊＝長音和聲；疊＝第二個聲音疊旋律。\n\n`;
  let total = 0;
  for (const gid of order) {
    const g = GENRES[gid];
    md += `## ${g.scene}（${gid}${g.public ? '' : '，不出現在新作品與實驗室；舊作品仍可開啟'}）\n\n風格方向：${g.style}。主旋律 ${g.lead.timbre}（${g.lead.lo}–${g.lead.hi}），第二聲部 ${g.double.timbre}，長音 ${g.pad.timbre}，低音 ${g.bass.timbre}，伴奏 ${g.compTimbre}。\n\n`;
    for (const step of STEPS) {
      const list = (g as unknown as Record<StepId, Array<{ id: string; name: string; desc: string; basis: string }>>)[step];
      md += `### ${USE[step]}\n\n| ID | 名稱 | 卡片說明（聽得到的差異） | 設計依據 | 實際差異（參數） |\n|---|---|---|---|---|\n`;
      for (const m of list) { md += `| ${m.id} | ${cell(m.name)} | ${cell(m.desc)} | ${cell(m.basis)} | ${cell(facts(step, m))} |\n`; total++; }
      md += '\n';
    }
  }
  md += `共 ${total} 個素材（公開 ${total - 54} 個）。\n`;
  writeFileSync('docs/MATERIALS.md', md);
});
