/** The walk around: what this place is for, not what each button does. */
import type { TourStep } from '@core/ui/tour';
import { store } from '../app/store';
import { SEEDS } from '../music/seeds';

const home = () => { store.giveBack(); if (store.g.mode !== 'garden') store.commit({ ...store.g, mode: 'garden' }, { history: false }); store.set({ home: true }); };
const garden = () => { store.endTry(); store.borrow(); if (store.g.order.length) { if (store.g.mode !== 'garden') store.commit({ ...store.g, mode: 'garden' }, { history: false }); store.set({ home: false }); } };
export const steps: TourStep[] = [
  { id: 'make', lens: 'make', target: '#seed-vine-laundry', prepare: home, title: '不用等靈感，先挑一顆種子', body: '每一盆都是一句真的旋律。挑一顆想再聽一次的，種下去，它就是你的起點。', tryIt: { label: '聽一顆', run: () => store.trySeed(SEEDS[0]) } },
  { id: 'core', lens: 'core', target: '.vg-shootrow, .vg-empty', prepare: garden, title: '聽出「我要這個」', body: '同一句旋律會長出六個不同的樣子。你不用想出下一個音，只要分辨哪一株更像你想說的。沒有種下的，都不算數。' },
  { id: 'hand', lens: 'core', target: '.vg-stage', prepare: garden, title: '然後親手改它', body: '每片葉子都是一個音，可以拉高、拉長、拿掉。喜歡的音可以綁住，之後怎麼變它都在。' },
  { id: 'grow', lens: 'grow', target: '.vg-modes', title: '把耳朵從熟悉的歌裡帶出來', body: '遊樂場有五個小遊戲：只剩三個音、後半段被藏起來、一次只能改一個音。限制越清楚，越容易做出沒想過的選擇。' },
  { id: 'family', lens: 'grow', target: () => (innerWidth > 1080 ? '.vg-side' : '.dock-chip[data-tour=family]'), prepare: garden, title: '繞遠路也沒關係', body: '每一次改變都留著，也記得是從誰長出來的。隨時可以回到三代以前，換一條路走。' },
  { id: 'next', lens: 'next', target: '#out', title: '長好了，就帶去別的地方', body: '可以回 01 繼續畫、去 02 換和聲、去 03 配節奏、去 04 拼成一首歌，也能存成聲音檔。' },
  { id: 'start', lens: 'start', target: '[data-tour=doors]', prepare: home, title: '今天是哪一種心情？', body: '挑最像現在的一個，會一步一步帶你走，隨時可以離開。' },
];
