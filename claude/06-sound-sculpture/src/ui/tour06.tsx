/** The walk around: what a sound is for, not what each button does. */
import type { TourStep } from '@core/ui/tour';
import type { Instrument } from '@kit/instrument';
import { store } from '../app/store';
import { soundById } from '../library';

export const relaySet = (): Instrument[] => ['snd-felt-piano', 'snd-glass-breath', 'snd-machine-heart', 'snd-solo-string'].map((id) => soundById(id)!);
const studio = () => { store.endRelay(); if (store.settings.mode !== 'studio') store.setting({ mode: 'studio' }); };
export const steps: TourStep[] = [
  { id: 'make', lens: 'make', target: '#wheel', prepare: studio, live: true, title: '音符完全沒有改變，為什麼像不同的音樂世界？', body: '先聽。同一句旋律，四個聲音輪流說一次。旋律決定說什麼，聲音決定是誰在說。', tryIt: { label: '聽四個人說', run: () => store.relay(relaySet()) } },
  { id: 'when', lens: 'core', target: '.shelf, .sheet-tabs', prepare: studio, title: '寫好了，卻覺得少了什麼', body: '音都對，和弦也對，但還不像你。這種時候常常不是少一個音，是還沒有遇到對的聲音。' },
  { id: 'life', lens: 'core', target: '#wheel', prepare: studio, live: true, title: '聲音有一生', body: '器皿從底到口，就是一個音從開始到消失。拉胖、拉長、收口，都是真的在改它。開頭一瞬間和最後的尾巴，常常比中間更像它自己。' },
  { id: 'grow', lens: 'grow', target: '.tools, .sheet-tabs', prepare: studio, title: '練的是說得出哪裡不一樣', body: '先憑手感捏，再看看動了什麼。久了你會聽出：這是起音太硬，那是高的泛音太多。耳朵會記得，不用背。' },
  { id: 'place', lens: 'grow', target: '.ears', prepare: studio, title: '最漂亮的，不一定最適合', body: '單獨聽很迷人的聲音，放進歌裡可能太滿。同一個聲音換個位置，又是另一個人。' },
  { id: 'next', lens: 'next', target: '#out', prepare: studio, title: '做好的聲音是你的', body: '帶回旋律塗鴉和音樂拼貼，它會照樣唱你原本的音。帶去低音編織和旋律對話，它會變成一起演奏的人。' },
  { id: 'start', lens: 'start', target: '.k-modes', prepare: studio, title: '從哪裡開始都可以', body: '想有人陪就按「帶我做」。想亂玩就去「實驗室」。或者現在就拉一下眼前這件器皿。' },
];
