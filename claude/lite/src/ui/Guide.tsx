/**
 * What this place is for, told on the real screen: a hole in a paper sheet around the thing itself, and a short text
 * beside it. Never opens by itself; every page can be left.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
const KEY = 'claude-lite-2:guide';
export const guideSeen = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
const PAGES: Array<{ at: string | null; title: string; text: string }> = [
  { at: '.stage-hole', title: '做出一首完整的器樂曲', text: '選六次，五位樂手會依序上台。最後是一首有開頭、主題、變化和結尾的曲子，不用先會樂理。' },
  { at: '[data-guide="cards"]', title: '用耳朵比較', text: '每一步有三張卡，先聽再決定。同一首歌換一種鼓、換一個結尾，感覺會差很多，這就是編曲在做的事。' },
  { at: '[data-guide="redraw"]', title: '說得出自己喜歡哪一種', text: '不喜歡就重新抽選，有點喜歡就先保留。多比幾次，你會慢慢分得出伴奏、節奏、旋律各自的作用。' },
  { at: '[data-guide="path"]', title: '隨時可以回頭改', text: '完成後可以換掉任何一步，原本的作品會留著。也能下載音檔，或把旋律、和弦、鼓帶到其他工具繼續編輯。' },
];
export function Guide({ onClose, screen, toStep }: { onClose: () => void; screen: string; toStep: () => void }) {
  const [i, setI] = useState(0), [r, setR] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null), p = PAGES[i], last = i === PAGES.length - 1;
  const leave = () => { try { localStorage.setItem(KEY, 'yes'); } catch { /* only a convenience */ } onClose(); };
  useEffect(() => { if (screen !== 'step') toStep(); }, []);
  useLayoutEffect(() => {
    let id = 0, was = '';
    const look = () => { id = requestAnimationFrame(look); let q: DOMRect | null = null; if (p.at === '.stage-hole') { const s = document.querySelector('.sheet')?.getBoundingClientRect(); if (s) q = new DOMRect(0, 56, innerWidth, s.top - 60); } else if (p.at) q = document.querySelector(p.at)?.getBoundingClientRect() ?? null; const k = q ? [q.x, q.y, q.width, q.height].map(Math.round).join() : ''; if (k !== was) { was = k; setR(q ? { x: q.x - 6, y: q.y - 6, w: q.width + 12, h: q.height + 12 } : null); } };
    look(); return () => cancelAnimationFrame(id);
  }, [i]);
  useEffect(() => { box.current?.querySelector<HTMLElement>('.main')?.focus(); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); leave(); } if (e.key === 'Tab') { const l = [...box.current!.querySelectorAll<HTMLElement>('button')], j = l.indexOf(document.activeElement as HTMLElement); e.preventDefault(); l[(j + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); } }; document.addEventListener('keydown', f, true); return () => document.removeEventListener('keydown', f, true); }, [i]);
  const W = innerWidth, H = innerHeight, q = r ?? { x: W / 2, y: H / 2, w: 0, h: 0 };
  const wob = `M${q.x + 4} ${q.y + 2}L${q.x + q.w * 0.5} ${q.y - 1}L${q.x + q.w - 3} ${q.y + 3}L${q.x + q.w} ${q.y + q.h * 0.55}L${q.x + q.w - 4} ${q.y + q.h - 2}L${q.x + q.w * 0.45} ${q.y + q.h + 1}L${q.x + 3} ${q.y + q.h - 3}L${q.x} ${q.y + q.h * 0.4}Z`;
  const below = q.y + q.h / 2 < H / 2, tall = q.h > H * 0.55;
  const style = tall ? { bottom: '16px' } : below ? { top: `${Math.min(H - 230, q.y + q.h + 14)}px` } : { bottom: `${Math.min(H - 230, H - q.y + 14)}px` };
  return (
    <div class="guide">
      <svg width={W} height={H} aria-hidden="true"><path fill-rule="evenodd" d={`M0 0H${W}V${H}H0Z${wob}`} /><path class="rim" d={wob} /></svg>
      <div class="gsay" role="dialog" aria-modal="true" aria-label={p.title} ref={box} style={style}>
        <h2>{p.title}</h2><p>{p.text}</p>
        <div><button class="text" onClick={leave}>{last ? '關閉' : '跳過'}</button>{i > 0 && <button class="line" onClick={() => setI(i - 1)}>上一頁</button>}<button class="main" onClick={() => (last ? leave() : setI(i + 1))}>{last ? '開始選' : '下一頁'}</button></div>
      </div>
    </div>
  );
}
