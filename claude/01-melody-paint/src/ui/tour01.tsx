/** 01 MELODY PAINT 導覽：這裡能做出什麼、核心能力、會練到什麼、下一站。 */
import type { TourStep } from './tour';
import type { studio } from './studio';

export function tour01Steps(s: typeof studio): TourStep[] {
  return [
    {
      id: 'canvas', lens: 'make', target: '[data-tour="canvas"]', live: true,
      title: '用畫的，寫出一段旋律',
      body: <><p>這張畫布就是一段音樂：<b>線越高，聲音越高；由左往右，就是時間</b>。</p><p>不用看懂五線譜，也不用會樂器。畫下去，就會聽到。</p></>,
      tryIt: { label: '給我一筆靈感', icon: 'dice', run: () => s.rollDice('inspire') },
    },
    {
      id: 'listen', lens: 'core', target: '[data-tour="transport"]', live: true,
      title: '畫、聽、改',
      body: <><p>作曲最核心的能力，是<b>聽見自己想要的聲音</b>。</p><p>畫一筆，按播放聽聽看；不對勁就改一點再聽。這個來回，就是作曲本身。</p></>,
      tryIt: { label: '播放聽聽', icon: 'play', run: () => s.togglePlay() },
    },
    {
      id: 'phrase', lens: 'grow', target: '.mode-seg', live: true,
      title: '慢慢長出「句子」的感覺',
      body: <><p>玩久了，你會發現旋律像在說話：<b>哪裡想停一下、哪裡想往上、哪裡想回家</b>。</p><p>「溫室」會先把音放在彼此好聽的位置；熟了，再去「野生」和「無重力」冒險。</p></>,
    },
    {
      id: 'next', lens: 'next', target: '.top-actions [aria-label="匯出"]',
      title: '旋律是一首歌的臉',
      body: <><p>畫好之後，從「匯出」按<b>「帶去 02 配和聲」</b>，同一句旋律會多出背景和情緒。</p><p>再到 04，就能把幾段拼成一首有開頭、有結尾的小曲。</p></>,
    },
    {
      id: 'start', lens: 'start', target: () => (document.querySelector('.entry-wizard') ? '.entry-wizard' : '.top-actions [aria-label="作品"]'),
      title: '不知道從哪開始？',
      body: <><p>按<b>「帶我一步步做」</b>（畫布空白時在正中間，也在「作品」裡），它會一題一題問你，最後完成一段屬於你的旋律。</p><p>這個導覽隨時可以從上方的指南針按鈕再打開。</p></>,
    },
  ];
}
