# 07 低音引擎

`src/model/`。純函式，輸入不會被改，不用亂數或時鐘決定音樂：同樣的輸入和種子，得到同樣的音。合成聲音不在這裡，這裡只有音符。

## 共同約定

- 時間是 tick：一拍 960，一小節 3840，4/4。`Note.t`／`d` 是真正發聲的時間（搖擺已經算進去）。
- `Ask = { ground, line, range, gravity, magnet, seed }`。`line` 是現在的整條低音，`range` 是要動的範圍。
- `Take.notes` 永遠是**整條低音**：範圍外的音、`lock` 的音原封不動，一起放在裡面。採用就是 `line = take.notes`；只採一部分用 `adopt`。例外只有兩個：`paths` 的 `notes` 只有路線本身（用 `layPath` 放進去），`topline` 是旋律草稿，不含低音。
- `Take.why` 是一句對這些音成立的話。`Take.sound` 只是建議的音色 id，不會自己套用。
- 候選可能少於三個：太像的會先拿掉，不湊數。回傳空陣列＝這個問題在這裡沒有意義（例如沒有旋律卻要「跟著主旋律」）。
- 和聲未知（`chordsFrom: 'none'`）時，整段當成調的主和弦。
- 換 `seed` 才會換一批候選；引擎不會自己記住上一次。

## 介面（已定，之後只加可選參數）

| 檔案 | 匯出 |
|---|---|
| `cell.ts` | `fitCell(cell, ground, {range, near?, register?, after?}): Note[]`；`placeCell(ask, cell, opts?): Note[]`（放進現有低音，尊重鎖定） |
| `methods.ts` | `METHODS: MethodDef[]`（15）；`byMethod(ask, id): Take[]` |
| `gravity.ts` | `GRAVITIES: GravityDef[]`（8）；`applyGravity(ask, base): Note[]`；`gravityOf(line, ground, range?): Gravity` |
| `magnet.ts` | `magnetize(note, {ground, line, magnet}): {note, moved, why[]}`，傳陣列就回陣列；`pullLine(ask): Note[]`；`FREEDOMS`（溫室／野生／無重力） |
| `lock.ts` | `LOCKS`（7，含分段換）；`lockTo(ask, mode \| 'hybrid', 'pitch' \| 'none'): Take[]`；`rhythmOnly(ask)`；`pitchOnly(ask)`；`togetherness(line, drums): Pocket` |
| `walk.ts` | `PATHS`（8）；`paths(pathAsk): (Take & {path})[]`；`layPath(ask, take): Note[]`；`pathToNext(ask, t): PathAsk \| null`；`walking(ask): Take[]` |
| `players.ts` | `BASSISTS: Profile[]`（11）；`bassistById(id)`；`perform(profile, ask, {n?}): Take[]` |
| `melody.ts` | `WAYS`（6，`needs` = 需要旋律）；`counterBass(ask, way): Take[]`；`relation(line, melody)`：同向／反向／斜向／平行／在旋律休息時起音的比例 |
| `dice.ts` | `DICE`（12，`from` = 會改現有的音）；`roll(ask, id): Take[]` |
| `breed.ts` | `BREED_LOCKS`、`CROSSES`；`mutate(ask, locks, seed): Take[]`；`cross(a, b, how, ground, {range?, line?, seed?}): {ok:true, take, notes[]} \| {ok:false, why}`；`branch`、`family`、`ancestors`、`differs` |
| `hero.ts` | `riffs(ask): Take[]`；`harmonize(line, key, {len?, feel?}): {id, name, why, chords}[]`；`topline(line, ground, {range?, seed?, register?}): Take[]` |
| `read.ts` | `ROLES`；`readLine(line, ground): Reading[]`；`inversions(line, ground): Turned[]`；`foundations(ask, playerId?): Take[]`（7） |
| `project.ts` | `newProject(ground, {id, at, title?, inst?})`、`emptyGround`、`askOf(project, range?, seed?)`、`adopt(line, take, ground, part?)`、`remember(project, entry)`、`quote(project, range)`、`write(project)`、`readBass(input): {ok, project, warnings} \| {ok:false, error}`、`readPlayer` |
| `core.ts` | 共用零件：`LEVEL`、`MAGNET`、`LOWEST` 28、`HIGHEST` 67、`apart`、`distinct` |

## 引擎怎麼想

1. **先聽**：`harms` 把和弦合併成一塊一塊，每塊有根音、指定低音、和弦音、當下的音階。`beats`／`pulse`／`sway` 讀出大鼓、小鼓、是否用十六分、鼓平均拖多少。
2. **再決定什麼時候彈**：每種方法、合作方式、人格都先產生起音（`Slot`）。
3. **最後整句一起選音**：`tune` 把整段當成一條線，算最便宜的走法。重拍要和弦音、和弦外的音要有去處、大跳之後要折回、句尾要帶到下一個和弦。`Taste` 是 0 到 1 的傾向，不是規則開關。
4. **放回去**：`commit` 保證不重疊、不出範圍、鎖定的音不動；去處被改掉的外音會回到和弦。

轉位和弦的第一個音用指定低音；八分音符以內、跨過和弦線的音算下一個和弦（提早推進）。

## 候選的名稱

`perform` 的第一個候選永遠是「平常的樣子」。其他名稱是量過才給的：再安靜一點 ≤ 收一點 ≤ 平常 ≤ 放開一點 ≤ 再滿一點，音數和發聲總長都不反向，至少一項真的比較少。悶音不算。盡量差到聽得出來（每兩小節差一個音，或發聲差一成）；做不到才接受小差別，連小差別都沒有就不給這個名稱，改給「換個說法」（只表示不同，不保證多或少）。

很少說話的人（`density` 上限低於 1.6、`silence` 高於 0.9）不填小節，而是挑時機：平常每兩小節一次、從小節第一拍落下；收一點每四小節一次；放開一點每小節一次。

不會交出空白。範圍裡真的沒有位置（被鎖定的音佔住，或太短）時，只回一個不變的候選，`why` 會說明。

## 給 08 與 ANOTHER CHILDHOOD

人格只有數字（`wild-player` 0.1.0），沒有為任何人寫的程式。改數字、改名字、從檔案讀進來都走同一個 `perform`。

```ts
import { bassistById, perform } from '@bass/model/players';
import { LEVEL, MAGNET } from '@bass/model/core';

// 08：輪到貝斯，在第 5–6 小節回一句，其他地方不動
const ask = { ground, line: bassLane.notes, range: { a: 4 * 3840, b: 6 * 3840 }, gravity: LEVEL, magnet: MAGNET, seed: turn };
const [usual, calmer, fuller] = perform(bassistById('bass-storyteller')!, ask);
bassLane = { ...bassLane, notes: usual.notes };
```

- 要讓貝斯聽見別人：把對方這一輪的音放進 `ground.melody.notes` 再呼叫。會等的人（`reply.overlap` 低）會讓開，會搶的人會在空隙回話。
- 要接著自己的上一句：把上一句留在 `line`、範圍放在它後面，新的音會從它的音高接下去。
- 沒有鼓、沒有和弦、沒有旋律都可以呼叫。

```ts
// ANOTHER CHILDHOOD：角色 = 一份 Profile。劇情只改數字，不改引擎
const nervous = { ...friend, density: [friend.density[0] + 1, friend.density[1] + 2], rhythm: { ...friend.rhythm, lean: -12 } };
const take = perform(nervous, askOf(project, range, scene), { n: 1 })[0];
project = remember({ ...project, line: take.notes }, { at, what: 'took', name: take.name, by: friend.id, range });
const motif = quote(project, range);          // 之後的場景引用這一句（從 0 開始的音）
```

`remember` 只記這份專案裡選了什麼、放掉什麼，不評分，也不推測使用者。角色關係與劇情不在這裡。

## 印出來讀過的例子

格式：`拍:音名(對和弦的度數)長度`，`x` 是悶音。

**沒寄出的那張**（70，`Abmaj9 | Bb/Ab | Gm7 Cm9 | Fm9 Bb13`）

```
浪漫主義者
 1 [Abmaj9]   1:A♭2(1)1.5  2.5:G2(7)2.5
 2 [Bb/Ab]    1:A♭2(♭7)1.5  2.5:F2(5)2.5
 3 [Gm7 Cm9]  1:G2(1)2  3:C3(1)1  4:B♭2(♭7)1
 4 [Fm9 Bb13] 1:A♭2(♭3)1.5  2.5:B♭2(1)1.5  4:E♭2(4)0.5  4.5:F2(5)0.5
```
A♭ G｜A♭ F｜G：低音自己是一條往下的線，第二小節尊重指定的 A♭。第三小節跳四度上 C，馬上往回走。第四小節從三音進，到 B♭ 之後先沉下去再往上帶。

```
樓梯上的建築師
 1 [Abmaj9]   1:A♭2(1)1.9  3:G2(7)1.9
 2 [Bb/Ab]    1:A♭2(♭7)0.9  2:G2(6)0.9  3:F2(5)1.9
 3 [Gm7 Cm9]  1:G2(1)0.9  2:A♭2(♭2)0.9  3:G2(5)1.9
 4 [Fm9 Bb13] 1:A♭2(♭3)1.9  3:B♭2(1)0.9  4:A2(7)0.5  4.5:A♭2(♭7)0.5
```
幾乎全是級進。Cm9 用五音 G 當底，Fm9 用三音 A♭，所以會聽到轉位：這是這個人格要的，`inversions` 會把它說出來。

```
極簡主義者
 1 [Abmaj9] 1:A♭1(1)4 ｜ 2 （空） ｜ 3 [Gm7 Cm9] 1:G1(1)2 ｜ 4 （空）
```

**巷口轉兩次彎**（138，搖擺，`Cm9 | F13 | Bbmaj9 | G7b9`）

```
散步的旅人
 1 [Cm9]    1:C2(1)  2:D2(2)  3:E♭2(♭3)  4:G2(5)
 2 [F13]    1:F2(1)  2:D2(6)  3:C2(5)    4:B1(♭5)
 3 [Bbmaj9] 1:B♭1(1) 2:E♭2(4) 3:F2(5)    4:F♯2(♭6)
 4 [G7b9]   1:G2(1)  2:E♭2(♭6) 3:D2(5)   4:B1(3)   → C
```
每個第一拍是根音，每個第四拍離下一個根音一步或半音：G→F、B→B♭、F♯→G、B→C。

**同一首歌、同一段的其他人**：機械師是根音八分音符；舞池的靈魂在根音和高八度之間跳；樹蔭下的人第一拍不彈，從第二拍半才進來。十一個人兩兩比較，在 16 首歌上差異都大於 0.2（`apart`，0 相同、1 完全不同）。

**雜交**（說書人的節奏 × 冒險家的起伏，第一小節）
```
A        1:D2 1.5:E2 2.5:F2 3:A2 4.5:A♭2
B        1:D2 1.5:D3 2.5:A2 3:D2
A×B      1:D2 1.5:D3 2.5:A2 3:A2 4.5:F2
```
起音是 A 的；先跳高、再落下來是 B 的。

讀的過程中改掉的事：行走線最後一拍走進不是下一個根音的地方、機械師原本會挑五度當底、說書人的外音沒有去處、切分時新和弦第一個音不是和弦音、和弦在小節中間換的時候經過音踩在換和弦的位置、`harmonize` 把調外的低音硬配成別的和弦、調上的短旋律在重拍踩到和弦的升四度（現在往上靠到五度）、推進時的靠近音瞄準了沒有人彈的位置。

## 自動檢查守住的線

`tests/engine-sweep.test.ts` 用 17 段音樂（四首測試曲、一段和聲未知、12 首共用歌）跑過所有會產生音的功能：不重疊、長度大於零、在音域內、id 不重複；和弦的第一個音是和弦音的比例、外音有沒有去處、超過十度的跳躍；鎖定與範圍外逐位元相同；同樣輸入同樣結果；輸入全部凍結。

刻意放寬的：持續低音、固定音型、`free`、`strange`、張力開到最高。它們本來就會跟和弦摩擦。

## 限制

- 主觀聽感沒有驗證（NOT TESTED）。上面全部是讀音符和量數字。
- 只有 4/4、固定速度。
- 素材庫音型換和弦時還有約 2.4% 會跳超過八度（12 首共用歌 × 111 個音型，11829 次換和弦裡 288 次，含狂野類和刻意的高低對比）。
- 和聲是猜的（`chordsFrom: 'guess'`）時，引擎照單全收，不會自己懷疑。
- `gravityOf` 是描述，不是 `applyGravity` 的反函數：讀到 0.7 再套 0.7 不會得到同一條線。
- `harmonize` 只看低音和調，不看已經存在的旋律。
- 演奏手法（勾弦、滑音、悶音）只有記號，聲音怎麼做在 `kit/play.ts`。
