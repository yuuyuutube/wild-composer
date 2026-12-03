/** 04 MUSIC COLLAGE 導覽：這裡能做出什麼、核心能力、會練到什麼、下一站。 */
import type { TourStep } from '@core/ui/tour';
import type { collage } from '../app/store';

type Tab = 'lib' | 'stage' | 'tools';

export function tour04Steps(s: typeof collage, setTab: (t: Tab) => void, setTool: (t: 'sculpt') => void): TourStep[] {
  const has = s.song.sections.length > 0;
  return [
    {
      id: 'materials', lens: 'make', target: '.mc-lib', live: true, prepare: () => setTab('lib'),
      title: '把片段拼成一首歌',
      body: <><p>這裡<b>不從零開始</b>：你在 01 畫的旋律、在 02 配的和聲，都是這裡的素材；也有現成的共同素材可以先玩。</p></>,
      tryIt: { label: '聽一段共同素材', icon: 'play', run: async () => { const r = await s.ensureReference(); if (r[0]) await s.auditionBlock(r[0]); } },
    },
    {
      id: 'structure', lens: 'core', target: '.story', live: true, prepare: () => setTab('stage'),
      title: '核心是「結構」',
      body: <><p>一首曲子要有<b>開始、變化、結束</b>。這一排段落卡就是你的故事：同樣的四小節，換個順序、換誰出場，就是不同的故事。</p></>,
      tryIt: has ? { label: '從頭聽一次', icon: 'play', run: () => s.togglePlay() } : undefined,
    },
    {
      id: 'choose', lens: 'grow', target: '.mc-tools', live: true, prepare: () => { setTab('tools'); setTool('sculpt'); },
      title: '練習取捨',
      body: <><p>誰出場、誰休息、兩段之間怎麼接。你會發現<b>好聽的編排常常是拿掉東西</b>，而不是加更多。</p><p>每個工具都是先聽候選，再由你決定。</p></>,
    },
    {
      id: 'next', lens: 'next', target: '[data-act="export"]',
      title: '做完，再回去改',
      body: <><p>做好的曲子可以存成 WAV 給朋友聽。想改某一段的旋律或和聲，選那一段<b>「帶去 01／02」</b>，改好再帶回來。</p><p>作曲本來就是這樣來回：寫一點、聽整首、再回去修。</p></>,
    },
    {
      id: 'start', lens: 'start', target: '[data-act="wizard"]',
      title: '第一次拼？',
      body: <><p>按<b>「我的第一首作品」</b>，它會一步步問你：哪段最心動、想怎麼長大、在哪裡結束。</p><p>這個導覽隨時可以從上方的指南針按鈕再打開。</p></>,
    },
  ];
}
