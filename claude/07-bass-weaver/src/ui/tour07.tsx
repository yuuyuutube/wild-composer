/** Eight questions about the bass, answered with one song and several basses under it. */
import type { TourStep } from '@core/ui/tour';
import { fromMethod, grounds } from '../app/makers';
import { store } from '../app/store';
import { whole, type Idea } from '../app/work';

const quiet = () => { store.hear = { ...store.hear, who: 'mine' }; store.refresh(); };
const studio = () => { store.close(false); store.sel = []; if (store.settings.mode !== 'studio') store.mode('studio'); else store.emit(); };
/** Only a preview: it is laid over the loom and gone with the next step. */
const show = (make: () => Idea | undefined) => () => { studio(); const x = make(); if (!x) return; store.batch = { key: 'tour', items: [x], range: whole(store.w.ground), how: '導覽' }; store.listen(x.id); };
const base = (i: number) => show(() => grounds(store.w, whole(store.w.ground), 1, 'bass-traveler')[i]);
export const steps: TourStep[] = [
  { id: 'why', lens: 'make', target: '.bw-who', prepare: studio, title: '先把低音拿掉', body: '歌沒有壞，可是站不住了。低音常常不是你注意到的那個聲音，少了它卻馬上知道。', tryIt: { label: '拿掉聽聽', run: () => store.who('none') }, live: true },
  { id: 'does', lens: 'make', target: '#another', prepare: () => { studio(); quiet(); }, title: '同一首歌，底下換一條線', body: '旋律、和弦、鼓都沒有動。只換低音，歌可以變得更沉、想走路，或想跳舞。', tryIt: { label: '換成走路的', run: base(4) } },
  { id: 'root', lens: 'core', target: '.bw-cloth', prepare: studio, title: '根音是家，不是規定', body: '每個和弦都有一個根音，低音站在上面最穩。站在別的音上，同一個和弦聽起來就會轉個方向。', tryIt: { label: '換一個底', run: show(() => fromMethod(store.w, whole(store.w.ground), 1, 'inversion')[0]) } },
  { id: 'drums', lens: 'core', target: '#tab-drums', prepare: () => { studio(); store.tab('drums'); }, title: '低音和大鼓是同一雙腳', body: '一起踩會很有力，錯開會一直往前推。織布台上綁著細線的地方，就是它們碰面的時候。' },
  { id: 'tune', lens: 'core', target: '#tab-ways', prepare: () => { studio(); store.tab('ways'); }, title: '低音也可以唱歌', body: '它能往旋律的反方向走，也能等旋律換氣時插一句。這時它就是第二條旋律。', tryIt: { label: '聽它唱', run: show(() => fromMethod(store.w, whole(store.w.ground), 1, 'song')[0]) } },
  { id: 'grow', lens: 'grow', target: '.k-modes', prepare: studio, title: '練的是往下聽', body: '實驗室把一首歌疊上好幾條低音，同一個地方來回切。聽得出差別，就會開始知道自己要哪一種。' },
  { id: 'next', lens: 'next', target: '#out', prepare: studio, title: '帶回你自己的歌', body: '每個工具做的作品都能放上來，加了低音再帶回去。其他聲部一個音都不會變。' },
  { id: 'start', lens: 'start', target: '#play', prepare: () => { studio(); quiet(); store.stop(); }, title: '按下去，先聽', body: '覺得少了什麼，就換一種低音。沒有用到的都不算數。', live: true },
];
