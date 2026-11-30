# 02 CHORD PALETTE · listening files (Claude track)

Generated 2026-11-30T16:03:11.800Z in Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Claude/6.28899.6 Chrome/156.0.8078.100 Safari/537.36. WAV PCM 16-bit, 44.1 kHz, stereo. No metronome in any file; drums only where the name says so.
Everything is rendered offline through the same scheduling code as live playback. **Nobody has listened to these yet** — the numbers below are measurements, not a judgement of how they sound.

| file | what | tempo / ticks | voices (rich?) | peak dBFS | RMS dB |
|---|---|---|---|---|---|
| 00-reference-original.wav | starter kit fixtures/melody-reference.wild.json, unchanged | 96 / 7680 | Lead: Reference Soft (portable)<br>Reply: Reference Bell (portable) | -13.49 | -27.01 |
| 01-reference-clear.wav<br>01-reference-clear.wild.json<br>01-reference-clear-harmony.wild.json | 清澈<br>add9、sus2、空五度、三和弦：少張力、空間大，最後落在明亮的三和弦上。 | 96 / 7680 | Lead: Reference Soft (portable)<br>Reply: Reference Bell (portable)<br>和聲: 氈毯琴<br>低音: 圓木低音 | -9.41 | -24.38 |
| 02-reference-tender.wav<br>02-reference-tender.wild.json<br>02-reference-tender-harmony.wild.json | 溫柔曖昧<br>maj7、m7、m9、maj9：每個顏色都帶一點延伸音，柔軟但不完全說清楚。 | 96 / 7680 | Lead: Reference Soft (portable)<br>Reply: Reference Bell (portable)<br>和聲: 氈毯琴<br>低音: 圓木低音 | -9.41 | -24.57 |
| 03-reference-unresolved.wav<br>03-reference-unresolved.wild.json<br>03-reference-unresolved-harmony.wild.json | 懸而未決<br>#11、半減七、明暗同在的藍窗，最後停在 7sus4：刻意不回家。不是一般的四三和弦循環。 | 96 / 7680 | Lead: Reference Soft (portable)<br>Reply: Reference Bell (portable)<br>和聲: 氈毯琴<br>低音: 圓木低音 | -9.65 | -24.57 |
| 04-voicing-close.wav | baseline: close spread, bass on the root | 84 / 7680 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -6.42 | -22.38 |
| 05-voicing-open.wav | only the spread changed (drop-2 open): same pitch classes, same bass | 84 / 7680 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -5.62 | -22.33 |
| 06-voicing-bass.wav | close as 04; only the bass changed (third in the bass) | 84 / 7680 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -7.81 | -22.38 |
| 07-performance-held.wav | 平塗: chords held for the whole bar | 88 / 15360 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -6.41 | -21.34 |
| 08-performance-flow.wav | 雨落: low → high arpeggio, same pitches | 88 / 15360 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -9.05 | -21.03 |
| 09-performance-groove.wav | 搖擺: bass on 1 and 3, chord answers on 2 and 4 (no drums) | 88 / 15360 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -8.5 | -21.7 |
| 09-performance-groove-with-drums.wav | same as 09 plus the Velvet Groove (for fun; not part of the controlled comparison)<br>（含鼓點：精靈選的律動） | 88 / 15360 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -4.35 | -20.63 |
| 10-free-pitch.wav<br>10-free-pitch.wild.json<br>10-free-pitch-harmony.wild.json | fixtures/free-pitch.wild.json + zero-gravity suggestion per bar (fractional roots kept) | 96 / 7680 | Lead: Reference Soft (portable)<br>Reply: Reference Bell (portable)<br>和聲: 氈毯琴<br>低音: 圓木低音 | -9.64 | -24.22 |
| 10-free-pitch-roundtrip.wild.json | the unmodified fixture after import → export (semantic equal: true) | | | | |
| originals/original-1-sparse.wav<br>originals/original-1-sparse.wild.json | 手寫原創旋律（D Dorian 色票）；色票：透明 → 呼吸 → 遠山 → 呼吸 → 薄冰，全部用「留白」演奏、展開排列、絲絨音色。休止是真正的空白（沒有 notes）。 | 72 / 15360 | 主旋律: 琥珀琴<br>和聲: 絲絨<br>低音: 圓木低音 | -4.95 | -19.78 |
| originals/original-2-extended.wav<br>originals/original-2-extended.wild.json | 手寫原創旋律（野生模式）；每小節按「找搭配」，依序採用第 2、1、3、1 個候選；第 3 小節再和「藍窗」混色（加入 B 的一個聲音），紙燈籠音色。 | 76 / 15360 | 主旋律: 琥珀琴<br>和聲: 紙燈籠<br>低音: 圓木低音 | -2.35 | -17.96 |
| wizard/wizard-a.wav<br>wizard/wizard-a.wild.json | guided flow (src/wizard/flow.ts), one card per step<br>身體感：Velvet Groove → 聲音：felt → 第 1 格：舊照片 → 第 2 格：雨滴 → 第 3 格：未寄出的信 → 調一格：散開一點 → 演奏：平塗 → 結尾：回家<br>（含鼓點：精靈選的律動） | 86 / 15360 | 主旋律: 琥珀琴<br>和聲: 氈毯琴<br>低音: 圓木低音 | -2.94 | -20.39 |
| wizard/wizard-b.wav<br>wizard/wizard-b.wild.json | guided flow (src/wizard/flow.ts), one card per step<br>身體感：Floating → 聲音：velvet → 第 1 格：晨光 → 第 2 格：未說完 → 第 3 格：未說完 → 調一格：厚一點 → 演奏：雨落 → 結尾：懸著<br>（含鼓點：精靈選的律動） | 72 / 15360 | 主旋律: 琥珀琴<br>和聲: 絲絨<br>低音: 圓木低音 | -2.63 | -19.03 |
| wizard/wizard-c.wav<br>wizard/wizard-c.wild.json | guided flow (src/wizard/flow.ts), one card per step<br>身體感：不要鼓，慢一點 → 聲音：amber → 第 1 格：雨滴 → 第 2 格：暗門 → 第 3 格：未寄出的信 → 調一格：換一個底色 → 演奏：搖擺 → 結尾：安靜 | 72 / 15360 | 主旋律: 琥珀琴<br>和聲: 琥珀琴<br>低音: 圓木低音 | -9.26 | -22.2 |
| wizard/wizard-reference-melody.wav<br>wizard/wizard-reference-melody.wild.json | guided flow (src/wizard/flow.ts), one card per step<br>身體感：Lazy Afternoon → 聲音：felt → 第 1 格：開窗 → 調一格：換一個底色 → 演奏：雨落 → 結尾：回家<br>（含鼓點：精靈選的律動） | 78 / 7680 | Lead: Reference Soft (portable)<br>Reply: Reference Bell (portable)<br>和聲: 氈毯琴<br>低音: 圓木低音 | -3.02 | -20.44 |

## Chords

- **01-reference-clear.wav**: 開窗 (bass 36; upper 52 55 60 62) → 水面 (bass 43; upper 55 57 62) → 透明 (bass 45; upper 57 64) → 晨光 (bass 41; upper 57 60 65)
- **02-reference-tender.wav**: 舊照片 (bass 36; upper 52 55 59 60) → 未寄出的信 (bass 38; upper 53 57 60 62) → 琥珀 (bass 45; upper 52 55 57 60 71) → 漂浮 (bass 41; upper 52 57 60 65 67)
- **03-reference-unresolved.wav**: 月光邊緣 (bass 36; upper 52 55 59 60 66) → 暗門 (bass 38; upper 53 56 60 62) → 藍窗 (bass 40; upper 52 56 62 67) → 未說完 (bass 38; upper 57 60 62 67)
- **04-voicing-close.wav**: 未寄出的信 (bass 38; upper 57 60 62 65) → 舊照片 (bass 41; upper 57 60 64 65)
- **05-voicing-open.wav**: 未寄出的信 (bass 38; upper 53 60 62 69) → 舊照片 (bass 41; upper 53 60 64 69)
- **06-voicing-bass.wav**: 未寄出的信 (bass 41; upper 57 60 62 65) → 舊照片 (bass 45; upper 57 60 64 65)
- **07-performance-held.wav**: 午後 (bass 48; upper 55 57 60 64 74) → 未寄出的信 (bass 45; upper 55 57 60 64) → 未說完 (bass 43; upper 55 60 62 65) → 舊照片 (bass 41; upper 57 60 64 65)
- **08-performance-flow.wav**: 午後 (bass 48; upper 55 57 60 64 74) → 未寄出的信 (bass 45; upper 55 57 60 64) → 未說完 (bass 43; upper 55 60 62 65) → 舊照片 (bass 41; upper 57 60 64 65)
- **09-performance-groove.wav**: 午後 (bass 48; upper 55 57 60 64 74) → 未寄出的信 (bass 45; upper 55 57 60 64) → 未說完 (bass 43; upper 55 60 62 65) → 舊照片 (bass 41; upper 57 60 64 65)
- **10-free-pitch.wav**: 漂浮 (bass 36.88; upper 52.88 55.88 59.88 60.88 62.88) → 薄冰 (bass 44; upper 56 61 63)
- **originals/original-1-sparse.wav**: 透明 (bass 38; upper 57 62) → 呼吸 (bass —; upper rest) → 遠山 (bass 38; upper 50 57 64 71) → 呼吸 (bass —; upper rest) → 薄冰 (bass 38; upper 50 57 67)
- **originals/original-2-extended.wav**: 琥珀 (bass 45; upper 52 55 57 60 71) → 霧玻璃 (bass 35; upper 50 54 57 59 64) → 裂縫 (bass 36; upper 54 57 60 63 67) → 霧玻璃 (bass 45; upper 52 55 57 60 62)
- **wizard/wizard-a.wav**: 舊照片 (bass 48; upper 55 60 64 71) → 雨滴 (bass 40; upper 59 64 67) → 未寄出的信 (bass 45; upper 60 64 67 69) → 晨光 (bass 48; upper 60 64 67)
- **wizard/wizard-b.wav**: 晨光 (bass 48; upper 55 60 64 67) → 未說完 (bass 40; upper 59 62 64 69) → 未說完 (bass 45; upper 62 64 67 69) → 玻璃碎片 (bass 43; upper 62 67 68)
- **wizard/wizard-c.wav**: 雨滴 (bass 39; upper 60 63 67) → 暗門 (bass 45; upper 60 63 67 69) → 未寄出的信 (bass 40; upper 59 62 64 67) → 呼吸 (bass —; upper rest)
- **wizard/wizard-reference-melody.wav**: 開窗 (bass 40; upper 52 55 60 62) → 春風 (bass 36; upper 52 55 57 60)

Pitches are MIDI numbers (60 = middle C); decimals are between-semitone pitches kept as they are.
