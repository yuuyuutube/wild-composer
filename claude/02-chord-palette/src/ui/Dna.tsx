/** P2: 私人和聲基因 and 跳出舒適圈. Counts with their denominators, no scores, nothing uploaded. */
import { Dialog, Switch } from '@core/ui/controls';
import { Icon } from '@core/ui/icons';
import { download, usePalette } from '../app/palette';
import { rangeText, type DnaSection } from '../blueprint/dna';
import { recipeById, STYLE_NAMES } from '../blueprint/recipes';
import { RecipeCard } from './Recipes';

function Section({ x, theory }: { x: DnaSection; theory: boolean }) {
  const max = Math.max(1, ...x.rows.map((r) => r.count));
  return (
    <section class="dna-sec" data-dna={x.id} aria-label={x.title}>
      <h4>{x.title}</h4>
      <small class="dna-scope">{x.scope}</small>
      {!x.enough ? (
        <p class="dna-explore" data-exploring>還在探索：再多{x.total ? `一些（現在 ${x.total}）` : '用幾次'}才看得出傾向</p>
      ) : (
        <ul class="dna-rows">
          {x.rows.slice(0, 6).map((r) => (
            <li data-row={r.key}>
              <span class="dna-label">{r.label}{theory && r.theory ? <small>（{r.theory}）</small> : null}</span>
              <span class="dna-bar" aria-hidden="true"><span style={{ width: `${(r.count / max) * 100}%` }} /></span>
              <span class="dna-count">{r.count} / {x.total}</span>
            </li>
          ))}
          {x.rows.length > 6 && <li class="dna-more"><small>還有 {x.rows.length - 6} 種，各出現較少次</small></li>}
          {x.unknown && <li class="dna-unknown" data-row="unknown"><span class="dna-label">{x.unknown.label}（分不出是哪一種，另外算）</span><span class="dna-count">{x.unknown.count} / {x.total}</span></li>}
        </ul>
      )}
    </section>
  );
}

export function DnaDialog() {
  const s = usePalette();
  const me = s.me;
  const r = me.report;
  const theory = !!s.settings.showTheory;
  return (
    <Dialog open={me.dnaOpen} title="我的和聲基因" wide onClose={() => me.closeDna()} actions={<button type="button" class="pill" onClick={() => me.closeDna()}>關閉</button>}>
      <div class="dna" data-dna-dialog>
        <p class="dna-intro">只算你留下來的東西：收藏、存起來的作品，和按了「採用」的操作。試聽不算喜歡，也不會上傳。</p>
        {r && <p class="dna-meta" data-dna-meta>{r.counts.saved} 組收藏・{r.counts.works} 首作品・{r.counts.events} 次採用・{rangeText(r.range)}</p>}
        {me.busy && !r && <p class="hint-line">正在數…</p>}
        {r && <div class="dna-grid">{r.sections.map((x) => <Section x={x} theory={theory} key={x.id} />)}</div>}
        <div class="dna-ctl">
          <Switch checked={me.logging} onChange={(v) => me.setLogging(v)} label="記錄採用的操作" hint={me.logging ? '只記在這台裝置：哪一種操作、用了哪組配方或世界' : '關著：之後的採用都不會被記下'} />
          <div class="opt-row opt-wrap">
            <button type="button" class="pill pill-sm" onClick={() => void me.recompute()} data-dna-recompute><Icon name="redo" size={14} />重新計算</button>
            <button type="button" class="pill pill-sm" disabled={!r?.counts.events} onClick={() => void me.clearLog()} data-dna-clear><Icon name="trash" size={14} />清除採用紀錄</button>
            <button type="button" class="pill pill-sm" disabled={!r} onClick={() => { const f = me.exportDna(); if (f) download(f.name, f.blob); }} data-dna-export><Icon name="download" size={14} />匯出</button>
          </div>
        </div>
        <section class="zone" aria-label="跳出舒適圈" data-zone>
          <div class="zone-head">
            <h4>跳出舒適圈</h4>
            <button type="button" class="pill pill-sm" onClick={() => me.drawZone()} data-zone-reroll><Icon name="dice" size={14} />換三張</button>
            <button type="button" class="pill pill-sm" onClick={() => me.randomZone()} data-zone-random><Icon name="sparkle" size={14} />完全隨機</button>
          </div>
          <small class="dna-scope">{me.zone.some((z) => z.random) ? '從全部配方隨機抽，不看你的紀錄' : '從你最少用到的風格各挑一組；沒有「比較好」的意思，只是你比較少去的地方'}</small>
          <div class="rlist">
            {me.zone.map((z) => {
              const rc = recipeById(z.recipeId);
              return rc ? (
                <div class="zone-card" data-zone-card={z.recipeId} onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-use]')) me.closeDna(); }}>
                  {!z.random && <small class="zone-why">{STYLE_NAMES[rc.style]}・{z.uses ? `用過 ${z.uses} 次` : '還沒用過'}</small>}
                  <RecipeCard id={z.recipeId} transpose={0} />
                </div>
              ) : null;
            })}
          </div>
        </section>
      </div>
    </Dialog>
  );
}
