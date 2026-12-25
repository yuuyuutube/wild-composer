/** Starts from four notes: hear them alone, then one more voice at a time. Everything happens in a room beside the work. */
import type { TourStep } from '@core/ui/tour';
import { History } from '@kit/history';
import { store } from '../app/store';
import { fourWork } from '../app/work';

/** The same four notes with more people around them; the music goes on while they come in. */
export const four = (n: number) => { if (store.settings.mode !== 'talk') store.mode('talk'); if (store.sand?.key !== 'four') store.beside('four', fourWork(n)); else { store.sand.h = new History(fourWork(n)); store.refresh(); store.emit(); } };
const home = () => { store.stop(); store.beside('', null); store.tab('reply'); }, hear = (n: number) => () => { four(n); if (!store.playing) void store.play(0); };
export const leaveTour = () => { if (store.sand?.key === 'four') { store.stop(); store.beside('', null); } };
export const steps: TourStep[] = [
  { id: 'one', lens: 'make', target: '#room', prepare: () => four(0), title: '四個音，說完就停', body: '帶著大家往前走的那條線，叫主旋律。它停下來的地方，正好可以讓別人說話。', tryIt: { label: '聽它說', run: hear(0) } },
  { id: 'two', lens: 'make', target: '#room', prepare: () => four(1), title: '有人接話了', body: '一首歌可以同時有好幾條旋律，因為有人在聽。聽見你停在哪裡，才知道什麼時候開口。', tryIt: { label: '聽他們說', run: hear(1) } },
  { id: 'side', lens: 'core', target: '#room', prepare: () => four(2), title: '有人只是陪著', body: '這條慢慢往下走的長音是副旋律。單獨聽也是一條線，但它不搶你的話。', tryIt: { label: '聽他們陪', run: hear(2) } },
  { id: 'rest', lens: 'core', target: '#room', prepare: () => four(3), title: '人變多了，話沒有變多', body: '低音換了位置，你的四個音就換了意思。學你、和你相反、先不出聲，都是在一起做音樂。', tryIt: { label: '再請一位進來', run: hear(4) } },
  { id: 'grow', lens: 'grow', target: '.k-modes', prepare: home, title: '和別人一起做，就像這樣', body: '排練的時候大家先舉手，由你決定聽誰、留下什麼。練的是聽出誰該說話，誰該等一下。' },
  { id: 'next', lens: 'next', target: '#out', prepare: home, title: '帶回你自己的歌', body: '其他工具做的旋律、和弦、低音都能進這個房間。多出來的聲部可以帶回去，原本的音一個都不會變。' },
  { id: 'start', lens: 'start', target: '#ask', prepare: home, title: '已經有人舉手了', body: '按下去，聽他們怎麼回答這一句。不喜歡就請他們再說一次。', live: true },
];
