# 給 ANOTHER CHILDHOOD 的接法

劇情版只需要 `src/model/session.ts` 的 `Session`，沒有畫面、沒有聲音、沒有瀏覽器相依。這裡只提供音樂能力；角色關係、劇情與地圖由劇情版自己決定。

可以直接執行的例子：`node ../kit/scripts/node.mjs scripts/story-demo.ts`。

## 一場戲的最小流程

```ts
import { Session } from '…/08-melodic-dialogue/src/model/session';
import { readProfile } from '…/kit/src/profile';

const friend = readProfile({ format: 'wild-player', version: '0.1.0', id: 'classmate', name: '同班同學', /* 音域、密度、節奏… */ });
const s = Session.create({ ground, id: 'scene-12', players: [friend.profile], clock: storyClock,
  voices: [{ id: 'you', role: 'melody', player: null }, { id: 'friend', role: 'answer', player: 'classmate' }] });

s.say(playerNotes, { name: '屋頂上的四個音' });          // 你彈的，記成「你提出的」
const r = s.ask({ who: 'friend', n: 3 });                // 角色依自己的個性回答
if (r.ok) s.accept(r.takes[0].id);                       // 或把候選交給玩家選
const file = s.save();                                   // 存進遊戲存檔
```

`ground` 是歌曲背景：速度、長度、調性、和弦、鼓。型別見 `kit/src/types.ts` 的 `Ground`，也可以從 WMF 作品讀進來（`kit/src/ground.ts`）。

## 需求對照

| 劇情需要 | 呼叫 | 保證 |
|---|---|---|
| 角色有自己的樂手個性 | `create({ players })`、`addPlayer(profile)` | 沒見過的欄位會保留；讀不懂時回報錯誤，不會換成別人 |
| 知道現在的音樂 | `analyse()`、`space()`、`project` | 句子、動機、留白都指回真正的音符編號 |
| 引用玩家以前的創作 | `recall({ kind: 'yours' })`，再 `quote(memoryId, how)` | 每次引用的 `take.from.memory` 都是來源；沒有記憶就回 `note`，不會編造 |
| 給玩家幾個選擇 | `ask({ n })`、`order('three')` | 候選放在 `project.offers`，採用前音樂不變 |
| 玩家對角色說話 | `order(orderId)` | `proof` 有前後數值，可以拿來寫角色的反應 |
| 回應玩家的選擇 | `accept`、`reject` | 寫入記憶，同一位角色之後會多用或少用那種回答 |
| 角色不想說話 | `ask` 可能回 `silent: true` 的候選 | 是有理由的回答，不是失敗 |
| 保存某個版本 | `saveRound('文化祭要演的版本')`、`restoreRound(id)` | 還原後每個音相同；還沒保存的內容會先自動留一份 |
| 有人離開、換一首歌 | `removeVoice(id)`、`setGround(ground)` | 離開的人彈過的留在記憶；換背景前的版本連背景一起存成排練 |
| 帶到下一場戲 | `save()`、`Session.open(text)` | 損壞的部分會修復，並列在 `fixed` |

## 角色想起你以前的旋律

記憶跟著一個 `Session` 走。要跨場景引用，把舊場景的旋律放進新場景，用 `say` 寫進一個沒有人用的範圍，或保留同一份存檔繼續用。

```ts
const past = s.recall({ kind: 'yours', like: motifNotes }).items[0];
const memory = s.quote(past.id, 'vary', { who: 'friend', range });
```

`how` 有七種：`same` 原樣、`vary` 變奏、`extend` 接長、`register` 換音域、`rhythm` 換節奏、`mirror` 倒影、`grow` 發展成新段落。和弦不同時，音可能換高度，理由會寫移了幾階。

`recall` 可以依種類、誰彈的、哪個聲部、時間範圍、像哪段旋律來找。

## 樂團

```ts
s.ask({ who: 'keys', seat: 'keys', player: 'guardian' });
s.ask({ who: 'low', seat: 'bass', player: 'classmate' });   // 低音由 07 的樂手引擎演奏
s.ask({ who: 'friend', seat: 'drums' });                    // 結果在 take.hits
```

輪流獨奏用 `planTurns('twotwo', ['you', 'friend'])` → `tryTurns` 看結果 → `useTurns` 套用。

## 樂手個性怎麼影響音樂

Profile 的數值直接驅動選擇，沒有依名字寫死的行為。

| 欄位 | 影響 |
|---|---|
| `reply.likes`、`relation` | 喜歡哪些回答與關係 |
| `silence` | 多常選擇不說話 |
| `density`、`range`、`home` | 一小節說幾個音、在哪裡說 |
| `rhythm` | 習慣的節奏、反拍、拖或趕 |
| `reply.wait`、`reply.overlap` | 等多久才開口、會不會插話 |
| `art`、`dyn` | 斷奏、連奏、重音、大小聲 |
| `motif`、`line` | 多常借用對方的動機、走級進還是跳進 |

`blend(a, b, x)` 可以得到兩位之間的樂手，適合表現角色長大。

## 可重現

- 同一個專案狀態問同一件事，永遠得到同一組結果。想要另一組就帶 `seed`，或用 `order('three')`。
- 時間由 `clock` 提供，只用來寫紀錄，不影響音樂。
- 專案是純 JSON，格式名稱 `claude-melodic-dialogue`，版本 `1.0.0`。1.x 都能開，2.x 會拒絕並說明。

## 要注意

- `ask` 不是即時的伴奏引擎。它看整段已經存在的音符，不處理演奏當下的輸入延遲。
- 節省空間請在換場景時清掉 `offers`，或只保留需要的 `rounds`。
- 角色台詞請不要直接顯示 `why`，那是說明用的句子。可以用 `from`、`proof` 的資料寫角色自己的說法。
- 沒有測過在 Pico 或 iPad 上的執行速度。
