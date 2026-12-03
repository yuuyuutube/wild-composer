/** 02 CHORD PALETTE 導覽：這裡能做出什麼、核心能力、會練到什麼、下一站。 */
import type { TourStep } from '@core/ui/tour';
import type { palette } from '../app/palette';

type Tab = 'lib' | 'mix' | 'idea';

export function tour02Steps(s: typeof palette, setTab: (t: Tab) => void): TourStep[] {
  const has = s.regions.some((r) => r.upper.length);
  return [
    {
      id: 'colours', lens: 'make', target: '.cp-lib', live: true, prepare: () => setTab('lib'),
      title: '和弦，就是顏色',
      body: <><p>旋律是一首歌的臉，和聲是它背後的光線和天氣。這裡<b>不用背和弦名稱</b>：點一張色票聽它的感覺，挑喜歡的顏色鋪在旋律底下。</p></>,
      tryIt: { label: '聽一張色票', icon: 'ear', run: () => { s.bp.setLibTab('chips'); setTimeout(() => document.querySelector<HTMLElement>('.cp-lib .pchip-face')?.click(), 60); } },
    },
    {
      id: 'band', lens: 'core', target: '.band-wrap', live: true, prepare: () => setTab('mix'),
      title: '同一句旋律，換一個背景',
      body: <><p>這條色帶就是你的歌，每一格是一個顏色。核心能力是<b>替同一句旋律換上不同的背景</b>：明亮、懸疑、想回家，聽起來就是不同的故事。</p><p>每個建議都是先聽，按「採用」才會改。</p></>,
      tryIt: has ? { label: '播放聽聽', icon: 'play', run: () => s.togglePlay() } : undefined,
    },
    {
      id: 'compare', lens: 'grow', target: '.cp-idea', live: true, prepare: () => setTab('idea'),
      title: '練出「比較」的耳朵',
      body: <><p>右邊的煉金、驚喜卡、平行世界，都是把現在的和聲<b>改一點點</b>：柔一點、暗一點、換個世界。</p><p>你會練到分辨哪一個更像你心裡的聲音，這是之後編曲、寫歌都會一直用到的能力。</p></>,
      tryIt: has ? { label: '換個世界聽聽', icon: 'layers', run: () => s.ex.previewWorld('dream') } : undefined,
    },
    {
      id: 'next', lens: 'next', target: '.cp-top [aria-label="匯出"]',
      title: '和聲讓旋律有地方站',
      body: <><p>從「匯出」按<b>「帶去 01 畫旋律」</b>，和聲會變成伴奏，你在上面畫的每一筆都有依靠。</p><p>也可以帶到 04，把幾段拼成一首完整的小曲。</p></>,
    },
    {
      id: 'start', lens: 'start', target: () => (document.querySelector('.cp-top [aria-label="帶我一步步做"]') ? '.cp-top [aria-label="帶我一步步做"]' : null),
      title: '不知道從哪開始？',
      body: <><p>按<b>「帶我一步步做」</b>，它會問你想要什麼感覺，再給你幾組可以直接聽的和聲。</p><p>這個導覽隨時可以從上方的指南針按鈕再打開。</p></>,
    },
  ];
}
