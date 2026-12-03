/** MUSIC BLOCKS: the user's blocks, the common reference, grooves, and 01 / 02 works on this site. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { GROOVES } from '@core/domain/grooves';
import { recipeOf } from '@core/audio/patches';
import { collage, download, useCollage } from '../app/store';
import { ROLES, type Block, type Role } from '../model/types';
import { blockColor, BlockThumb, barsText, RoleDot, roleName, secText } from './util';
import { IBtn, Icon } from './icons';

type Tab = 'mine' | 'ref' | 'groove' | 'works';

export function Library({ onImport }: { onImport: () => void }) {
  const s = useCollage();
  const [tab, setTab] = useState<Tab>('mine');
  const [ref, setRef] = useState<Block[]>([]);
  useEffect(() => { if (tab === 'ref') void collage.ensureReference().then(setRef); if (tab === 'works') void collage.refreshSiblings(); }, [tab]);
  const mine = s.library.filter((b) => b.source.tool !== 'reference' && b.source.tool !== 'groove').slice().sort((a, b) => Number(b.fav) - Number(a.fav) || b.createdAt - a.createdAt);
  const grooves = s.library.filter((b) => b.source.tool === 'groove');
  return (
    <div class="lib">
      <div class="lib-tabs" role="tablist" aria-label="素材">
        {([['mine', '我的素材'], ['ref', '共同素材'], ['groove', '鼓點'], ['works', '01・02 作品']] as const).map(([id, name]) => (
          <button type="button" role="tab" aria-selected={tab === id} class={`lib-tab${tab === id ? ' is-active' : ''}`} onClick={() => setTab(id)}>{name}</button>
        ))}
      </div>
      <div class="lib-body">
        {tab === 'mine' && (
          <>
            <div class="lib-actions">
              <button type="button" class="btn btn-sm" onClick={onImport} data-act="import"><Icon name="upload" size={18} /><span>匯入檔案</span></button>
              <button type="button" class="btn btn-sm" onClick={() => collage.addRest(1)} data-act="rest"><Icon name="rest" size={18} /><span>加一段留白</span></button>
            </div>
            {!mine.length && <p class="lib-empty">從 02 或 01 存成 .wild.json 匯入，或到「01・02 作品」「共同素材」挑一段。</p>}
            {mine.map((b) => <BlockCard key={b.id} b={b} />)}
          </>
        )}
        {tab === 'ref' && (
          <>
            <p class="lib-note">三段同樣速度的四小節素材（主旋律、和聲、低音），用來比較編排。</p>
            {ref.map((b) => <BlockCard key={b.id} b={s.library.find((x) => x.id === b.id) ?? b} />)}
          </>
        )}
        {tab === 'groove' && <GrooveShelf have={grooves} />}
        {tab === 'works' && <Siblings />}
      </div>
    </div>
  );
}

function GrooveShelf({ have }: { have: Block[] }) {
  const s = useCollage();
  return (
    <>
      <p class="lib-note">01、02 共用的鼓點。放進作品後就是一位鼓手，可以擦掉、休息或過門。</p>
      {have.map((b) => <BlockCard key={b.id} b={b} />)}
      <div class="groove-grid">
        {GROOVES.slice(0, 24).map((g) => (
          <button type="button" class="groove-chip" title={g.feel} onClick={() => void collage.addGroove(g.id, 4)} data-groove={g.id}>
            <Icon name="drum" size={16} /><span>{g.name}</span>
          </button>
        ))}
      </div>
      {!s.song.lanes.length && <p class="lib-note">沒有鼓也可以完成作品。</p>}
    </>
  );
}

function Siblings() {
  const s = useCollage();
  if (!s.siblings.length) {
    return <p class="lib-empty">這裡會列出同一個網站上 01、02 存的作品（只讀取，不會改它們）。開發伺服器或不同網址看不到彼此的作品：請在 01／02 匯出 .wild.json，再用「匯入檔案」。</p>;
  }
  return (
    <ul class="sib-list">
      {s.siblings.slice(0, 60).map((w) => (
        <li class="sib-row">
          <span class={`tool-tag tool-${w.tool}`}>{w.tool}</span>
          <span class="sib-name">{w.title}</span>
          <span class="sib-meta">{barsText(w.project.lengthTicks)}</span>
          <IBtn icon="plus" label={`把「${w.title}」放進素材庫`} size="sm" onClick={() => void collage.addSibling(w)} data="add-sibling" />
        </li>
      ))}
    </ul>
  );
}

export function BlockCard({ b }: { b: Block }) {
  const s = useCollage();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [rolePart, setRolePart] = useState<string | null>(null);
  const playing = s.playing && s.auditioning === b.id;
  const family = s.library.filter((x) => x.familyId === b.familyId).length;
  const fallback = b.snapshot.patches.some((p) => !recipeOf(p) && b.snapshot.tracks.some((t) => t.patchId === p.id && b.snapshot.notes.some((n) => n.trackId === t.id)));
  return (
    <article class={`bcard${playing ? ' is-playing' : ''}`} style={{ '--c': blockColor(b) }} data-block={b.id}>
      <div class="bcard-top">
        <button type="button" class="bcard-play" aria-label={playing ? '停止' : `試聽「${b.name}」`} onClick={() => void collage.auditionBlock(b)} data-act="audition">
          <Icon name={playing ? 'stop' : 'play'} size={20} />
        </button>
        <div class="bcard-head">
          <span class="bcard-name">{b.fav && <Icon name="heart" size={14} />}{b.name}</span>
          <span class="bcard-meta">{barsText(b.lengthTicks)}・{secText(b.lengthTicks, b.tempoBpm)}・{b.tempoBpm} BPM</span>
        </div>
        <IBtn icon="more" label="更多" size="sm" onClick={() => setMenu(!menu)} pressed={menu} />
      </div>
      <BlockThumb b={b} w={220} h={30} />
      <div class="bcard-parts">
        {b.parts.map((p) => (
          <button type="button" class="part-chip" onClick={() => setRolePart(rolePart === p.id ? null : p.id)} title={`${p.name}：${roleName(p.role)}（點一下改）`} aria-expanded={rolePart === p.id}>
            <RoleDot role={p.role} /><span>{roleName(p.role)}</span>
          </button>
        ))}
      </div>
      {rolePart && (
        <div class="role-pick" role="group" aria-label="這個聲部是誰">
          {ROLES.map((r: Role) => (
            <button type="button" class={`role-opt${b.parts.find((p) => p.id === rolePart)?.role === r ? ' is-active' : ''}`} onClick={() => { void collage.setPartRole(b, rolePart, r); setRolePart(null); }}>
              <RoleDot role={r} /><span>{roleName(r)}</span>
            </button>
          ))}
        </div>
      )}
      <div class="bcard-acts">
        <button type="button" class="btn btn-sm btn-ink" onClick={() => void collage.useBlock(b, 'section')} data-act="use-section"><Icon name="plus" size={16} /><span>新段落</span></button>
        <button type="button" class="btn btn-sm" disabled={!s.sel.sectionId} onClick={() => void collage.useBlock(b, 'layer')} data-act="use-layer" title="疊在選中的段落上"><Icon name="layers" size={16} /><span>疊在這段</span></button>
        <button type="button" class="btn btn-sm" onClick={() => setOpen(!open)} aria-expanded={open}><span>{open ? '收起' : '細節'}</span></button>
      </div>
      {open && (
        <dl class="bcard-detail">
          <dt>來源</dt><dd>{b.source.tool === 'reference' ? '共同素材' : b.source.tool === 'groove' ? '鼓點' : b.source.tool === 'file' ? `檔案 ${b.source.fileName ?? ''}` : b.source.tool === '04' ? '在 04 變化出來的' : `${b.source.tool}：${b.source.title}`}</dd>
          {b.transform && <><dt>怎麼來的</dt><dd>{b.transform.label}</dd></>}
          {family > 1 && <><dt>同一家族</dt><dd>{family} 段 <button type="button" class="btn btn-sm" onClick={() => collage.openTree(b)} data-act="family-tree"><Icon name="sprout" size={16} /><span>家族樹</span></button></dd></>}
          <dt>聲部</dt><dd>{b.parts.map((p) => `${p.name}（${p.noteCount || '鼓'}）`).join('、')}</dd>
          {fallback && <><dt>音色</dt><dd>有音色來自別的實作，會用檔案裡的可攜版本播放</dd></>}
        </dl>
      )}
      {menu && (
        <div class="bcard-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setMenu(false); void collage.toggleFav(b); }}><Icon name="heart" size={16} />{b.fav ? '取消收藏' : '收藏'}</button>
          <RenameItem b={b} onDone={() => setMenu(false)} />
          <button type="button" role="menuitem" onClick={() => { setMenu(false); void collage.duplicateBlock(b); }}><Icon name="copy" size={16} />複製一份</button>
          {b.source.tool !== 'groove' && <button type="button" role="menuitem" onClick={() => { setMenu(false); const f = collage.exportBlockFile(b); if (f) download(f.name, f.blob); }} data-act="export-block"><Icon name="download" size={16} />匯出原檔（.wild.json）</button>}
          <button type="button" role="menuitem" class="is-danger" onClick={() => { setMenu(false); void collage.removeFromLibrary(b); }}><Icon name="trash" size={16} />從素材庫移除</button>
        </div>
      )}
    </article>
  );
}

function RenameItem({ b, onDone }: { b: Block; onDone: () => void }) {
  const [edit, setEdit] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (edit) ref.current?.select(); }, [edit]);
  if (!edit) return <button type="button" role="menuitem" onClick={() => setEdit(true)}><Icon name="edit" size={16} />改名字</button>;
  const done = (v: string) => { void collage.renameBlock(b, v); onDone(); };
  return <input ref={ref} class="textfield" aria-label="素材名稱" defaultValue={b.name} maxLength={80} onKeyDown={(e) => { if (e.key === 'Enter') done((e.currentTarget as HTMLInputElement).value); if (e.key === 'Escape') onDone(); }} onBlur={(e) => done((e.currentTarget as HTMLInputElement).value)} />;
}
