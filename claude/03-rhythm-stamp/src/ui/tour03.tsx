/** 03 RHYTHM STAMP 導覽：這裡能做出什麼、核心能力、會練到什麼、下一站、從這裡開始。 */
import type { TourStep } from '@core/ui/tour';
import type { rhythm } from '../app/store';

/** On a phone the studio is one long column: put the target where the sheet can sit beside it (instant, so the light lands at once). */
const phone = () => window.innerWidth <= 760;
const toTop = () => { if (phone()) window.scrollTo({ top: 0, behavior: 'auto' }); };
const padsLow = () => { if (phone()) document.querySelector('.pads')?.scrollIntoView({ block: 'end', behavior: 'auto' }); };

export function tour03Steps(s: typeof rhythm): TourStep[] {
  const has = s.pattern.hits.length > 0;
  const kick = s.work.voices.find((v) => v.role === 'kick' && v.pad >= 0);
  return [
    {
      id: 'pads', lens: 'make', target: '.pads', live: true, prepare: padsLow,
      title: '用手敲出自己的節奏',
      body: <><p>這 16 個鼓墊就是你的鼓組。按<b>「錄音」</b>一圈一圈錄下來，你敲的時間原樣保存。</p></>,
      tryIt: kick ? { label: '敲一下大鼓', icon: 'play', run: () => s.pad(kick.pad) } : undefined,
    },
    {
      id: 'time', lens: 'core', target: '.rs-center', live: true,
      title: '節奏就是時間的形狀',
      body: <><p>核心能力是<b>感覺時間</b>：同樣幾下，早一點、晚一點、重一點、空一拍，感覺就完全不同。</p><p>畫布上每一點都能拖、能改力度；按播放一直循環，邊聽邊改。</p></>,
      tryIt: has ? { label: s.playing ? '停下來' : '播放聽聽', icon: 'play', run: () => s.togglePlay() } : undefined,
    },
    {
      id: 'compare', lens: 'grow', live: true,
      target: () => (document.querySelector('.tools') ? '.tools' : document.querySelector('.rs-wizard-card') ? '.rs-wizard-card' : null),
      prepare: () => { if (!s.work.wizard && s.tab !== 'stamps') { s.tab = 'stamps'; s.emit(); } },
      title: '練出「比較」的耳朵',
      body: <><p>蓋印章、雕塑、長出安靜版和高潮版，每一個都先變成候選，可以 A／B 切換著聽。</p><p>你會練到分辨：<b>哪一種律動讓你的歌想動起來</b>。</p></>,
    },
    {
      id: 'next', lens: 'next', target: '[data-act="export"]', prepare: toTop,
      title: '鼓點是一首歌的心跳',
      body: <><p>做好的節奏可以<b>帶回 01／02</b> 當作品的鼓，或放進 04 當一段節奏積木。</p><p>也可以在「長旋律」把節奏長成一段旋律，帶去 01 繼續畫。</p></>,
    },
    {
      id: 'start', lens: 'start', prepare: toTop,
      target: () => (document.querySelector('[data-act="wizard"]') ? '[data-act="wizard"]' : document.querySelector('.rs-wizard-card') ? '.rs-wizard-card' : null),
      title: '不知道從哪開始？',
      body: <><p>按<b>「精靈」</b>：七個小步驟，每一步都先聽再決定，最後完成一段你自己的鼓。</p><p>這個導覽隨時可以從上方的指南針按鈕再打開。</p></>,
    },
  ];
}
