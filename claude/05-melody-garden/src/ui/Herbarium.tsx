/** 標本館 (§9.3): collected specimens with their lineage, notes and tags; search, reopen, rebranch, send. */
import { useState } from 'preact/hooks';
import { download, useGarden } from '../app/store';
import { ancestors, revById, usesOf } from '../engine/garden';
import { ORIGIN_NAMES, type Origin, type Revision } from '../engine/types';
import { Btn, Ico, Plant, PlayBtn, barsText } from './parts';

type Filter = 'collected' | 'all' | Origin;

export function Herbarium() {
  const s = useGarden();
  const g = s.garden;
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>(g.revisions.some((r) => r.collected) ? 'collected' : 'all');
  const [open, setOpen] = useState<string | null>(null);
  const [luck, setLuck] = useState<string | null>(null);
  const needle = q.trim().toLowerCase();
  const list = g.revisions
    .filter((r) => (filter === 'collected' ? r.collected : filter === 'all' ? true : r.origin === filter))
    .filter((r) => !needle || [r.name, r.userNotes, ...r.tags, r.op.label, r.source?.title ?? ''].join(' ').toLowerCase().includes(needle))
    .slice().reverse();
  const tags = [...new Set(g.revisions.flatMap((r) => r.tags))].slice(0, 20);
  return (
    <div class="herb">
      <header class="herb-head">
        <h2><Ico name="book" /> 標本館<small>{g.revisions.filter((r) => r.collected).length} 個收藏・{g.revisions.length} 個版本</small></h2>
        <input class="search" type="search" placeholder="找名字、筆記、標籤…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="搜尋標本" />
      </header>
      <div class="chips" role="radiogroup" aria-label="顯示哪些">
        {([['collected', '收藏'], ['all', '全部'], ['human', '親手'], ['seed', '種子'], ['rule', '演化'], ['cross', '雜交'], ['grow', '生長'], ['gym', '實驗室'], ['import', '匯入']] as Array<[Filter, string]>).map(([id, l]) => (
          <button type="button" role="radio" aria-checked={filter === id} class={`g-chip ${filter === id ? 'is-active' : ''}`} onClick={() => setFilter(id)}>{l}</button>
        ))}
        {tags.map((t) => <button type="button" class="g-chip is-tag" onClick={() => setQ(t)}>#{t}</button>)}
      </div>
      <div class="row-wrap">
        <Btn sm kind="ghost" icon="shuffle" onClick={() => { const r = s.serendipity(); if (r) { setLuck(r.id); setOpen(r.id); } else s.say('收藏幾顆之後，這裡會帶你遇見很久沒聽的那一顆', 'info'); }}>偶遇一顆舊種子</Btn>
        {luck && revById(g, luck) && <span class="muted">好久不見：「{revById(g, luck)!.name}」</span>}
      </div>
      {!list.length && <p class="empty">{filter === 'collected' ? '還沒有收藏。在任何一顆種子上按「收藏」，它就會被做成標本放在這裡。' : '沒有符合的版本。'}</p>}
      <ul class="herb-grid">
        {list.map((r) => <Specimen r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />)}
      </ul>
      <Journal />
      <Gardens />
    </div>
  );
}

function Specimen({ r, open, onToggle }: { r: Revision; open: boolean; onToggle: () => void }) {
  const s = useGarden();
  const g = s.garden;
  const line = ancestors(g, r.id).slice(0, 6);
  const [tag, setTag] = useState('');
  const uses = usesOf(g, r.id);
  const send = async (tool: '01' | '02' | '03' | '04') => { const f = await s.sendTo(tool, r.id); if (f) download(f); };
  return (
    <li class={`herb-card ${open ? 'is-open' : ''} ${r.archived ? 'is-archived' : ''}`}>
      <div class="herb-top">
        <Plant mel={r.mel} seedKey={r.id} width={open ? 120 : 84} height={open ? 180 : 126} blind={!!s.settings.blind} label={r.name} />
        <div class="herb-label">
          <b>{r.name}</b>
          <small>{ORIGIN_NAMES[r.origin]}・{r.op.label}・{barsText(r.mel.lengthTicks)}・{r.mel.notes.length} 音</small>
          <small>{new Date(r.createdAt).toLocaleDateString('zh-TW')}</small>
          {r.tags.length > 0 && <small>{r.tags.map((t) => `#${t}`).join(' ')}</small>}
          <div class="row-wrap">
            <PlayBtn target={{ kind: 'rev', id: r.id }} label={r.name} sm />
            <Btn sm kind={r.collected ? 'leaf' : undefined} icon={r.collected ? 'starfill' : 'star'} onClick={() => s.collect(r.id, !r.collected)}>{r.collected ? '已收藏' : '收藏'}</Btn>
            <button type="button" class="link" aria-expanded={open} onClick={onToggle}>{open ? '收起' : '打開標本'}</button>
          </div>
        </div>
      </div>
      {open && (
        <div class="herb-more">
          {line.length > 0 && <p class="lineage">來自：{line.map((a) => <button type="button" class="link" onClick={() => { s.select(a.id); s.setMode('studio'); }}>{a.name}</button>).reduce((acc: preact.JSX.Element[], el, i) => (i ? [...acc, <span> ← </span>, el] : [el]), [])}</p>}
          {r.summary && <p class="muted">改了：{r.summary.changed.slice(0, 4).join('；')}{r.summary.kept.length ? `。保留：${r.summary.kept.slice(0, 3).join('；')}` : ''}</p>}
          {r.source?.title && <p class="muted">出處：{r.source.title}{r.source.tool ? `（${r.source.tool}）` : ''}{r.source.fileName ? `・${r.source.fileName}` : ''}</p>}
          <label class="field"><span>為什麼喜歡它（可不寫）</span>
            <textarea rows={2} value={r.userNotes} onChange={(e) => s.setNotes(r.id, (e.target as HTMLTextAreaElement).value)} placeholder="例如：第二小節的停頓、最後一個音懸著" /></label>
          <div class="row-wrap">
            <input class="cand-name" value={tag} placeholder="加標籤" aria-label="加標籤" onInput={(e) => setTag((e.target as HTMLInputElement).value)} onKeyDown={(e) => { if (e.key === 'Enter' && tag.trim()) { s.setTags(r.id, [...r.tags, tag]); setTag(''); } }} />
            {r.tags.map((t) => <button type="button" class="g-chip" aria-label={`拿掉標籤 ${t}`} onClick={() => s.setTags(r.id, r.tags.filter((x) => x !== t))}>#{t} ×</button>)}
          </div>
          <div class="row-wrap">
            <Btn sm icon="edit" onClick={() => { s.select(r.id); s.setMode('studio'); }}>在工作室打開</Btn>
            <Btn sm icon="sparkle" onClick={() => { s.select(r.id); s.setMode('studio'); s.evolve(); }}>從它再長出新的一枝</Btn>
            <Btn sm icon="journey" onClick={() => s.addToJourney(r.id)}>放進旅程</Btn>
            <Btn sm icon="stamp" onClick={async () => { const f = await s.saveAsStamp(r.id); if (f) download(f); }}>存成私人印章</Btn>
          </div>
          <div class="row-wrap">
            <span class="muted">帶去</span>
            <Btn sm onClick={() => send('01')}>01 畫布</Btn>
            <Btn sm onClick={() => send('02')}>02 和聲</Btn>
            <Btn sm onClick={() => send('03')}>03 節奏</Btn>
            <Btn sm onClick={() => send('04')}>04 拼貼</Btn>
          </div>
          <div class="row-wrap">
            <span class="muted">下載</span>
            <Btn sm onClick={() => { const f = s.exportRevisionWmf(r.id, false); if (f) download(f); }}>.wild.json</Btn>
            {s.env && <Btn sm onClick={() => { const f = s.exportRevisionWmf(r.id, true); if (f) download(f); }}>.wild.json（含伴奏）</Btn>}
            <Btn sm onClick={async () => { const f = await s.exportWav({ kind: 'rev', id: r.id }, !!s.env); if (f) download(f); }}>WAV</Btn>
            <Btn sm onClick={() => { const m = s.exportMid({ kind: 'rev', id: r.id }, !!s.env); if (m) { download(m.file); if (m.losses.length) s.say(`MIDI：${m.losses.join('；')}`, 'warn', 7000); } }}>MIDI</Btn>
            <Btn sm onClick={() => { const f = s.exportRhythm(r.id); if (f) download(f); }}>節奏 .wild-rhythm.json</Btn>
          </div>
          <div class="row-wrap">
            <Btn sm kind="ghost" onClick={() => s.archive(r.id, !r.archived)}>{r.archived ? '拿出來' : '收起來（不刪除）'}</Btn>
            <Btn sm kind="ghost" disabled={uses.length > 0} title={uses.length ? `還有 ${uses.length} 個地方用到它` : ''} onClick={() => void s.remove(r.id)}>刪除</Btn>
            {uses.length > 0 && <small class="muted">有後代或在旅程裡，不能刪除（可以收起來）</small>}
          </div>
        </div>
      )}
    </li>
  );
}

function Journal() {
  const s = useGarden();
  const [t, setT] = useState('');
  const j = s.garden.journal;
  return (
    <section class="journal" aria-label="創作筆記">
      <h3>創作筆記<small>想寫才寫，不寫也沒關係</small></h3>
      <div class="row-wrap">
        <input class="search" value={t} placeholder="例如：我發現我喜歡先停一下再往上跳" onInput={(e) => setT((e.target as HTMLInputElement).value)} onKeyDown={(e) => { if (e.key === 'Enter' && t.trim()) { s.journal(t, s.current?.id); setT(''); } }} aria-label="寫一句筆記" />
        <Btn sm disabled={!t.trim()} onClick={() => { s.journal(t, s.current?.id); setT(''); }}>記下</Btn>
      </div>
      {j.length > 0 && <ul class="journal-list">{j.slice().reverse().slice(0, 30).map((x) => <li><small>{new Date(x.at).toLocaleDateString('zh-TW')}</small> {x.text}{x.revId && revById(s.garden, x.revId) ? <small>（{revById(s.garden, x.revId)!.name}）</small> : null}</li>)}</ul>}
    </section>
  );
}

function Gardens() {
  const s = useGarden();
  return (
    <section class="gardens" aria-label="我的花園">
      <h3>我的花園<small>存在這台裝置的瀏覽器裡</small></h3>
      <ul>
        {s.gardens.map((x) => (
          <li class={x.key === s.key ? 'is-current' : ''}>
            <b>{x.title}</b><small>{x.revisions} 個版本・{new Date(x.updatedAt).toLocaleString('zh-TW')}</small>
            <span class="grow-sp" />
            {x.key !== s.key ? <Btn sm onClick={() => void s.openGarden(x.key)}>打開</Btn> : <span class="muted">正在用</span>}
            <Btn sm kind="ghost" onClick={() => void s.deleteGardenAction(x.key)}>刪除</Btn>
          </li>
        ))}
      </ul>
      <div class="row-wrap">
        <Btn sm icon="plus" onClick={() => void s.newGardenAction()}>新的花園</Btn>
        <Btn sm icon="download" onClick={() => download(s.backup())}>下載這座花園的備份</Btn>
      </div>
    </section>
  );
}
