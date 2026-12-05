export const sources = [
  {id:'ableton-major', title:'Ableton · Major triads', url:'https://learningmusic.ableton.com/chords/major-triads.html', note:'C–E–G、根音／三音／五音的組成。'},
  {id:'ableton-minor', title:'Ableton · Minor triads', url:'https://learningmusic.ableton.com/chords/minor-triads', note:'C–E♭–G 與大三和弦的比較。'},
  {id:'steps', title:'University of Puget Sound · Half Steps and Whole Steps', url:'https://musictheory.pugetsound.edu/mt21c/HalfStepsAndWholeSteps.html', note:'半音、全音與琴鍵上相鄰白鍵的例外。'},
  {id:'triads', title:'University of Puget Sound · Triads', url:'https://musictheory.pugetsound.edu/mt21c/Triads.html', note:'三和弦與大、小、減、增四種結構。'},
  {id:'intervals', title:'University of Puget Sound · Introduction to Intervals', url:'https://musictheory.pugetsound.edu/mt21c/IntervalsIntroduction.html', note:'音程的度數與性質。'},
  {id:'inversions', title:'Ableton · Inversions', url:'https://learningmusic.ableton.com/advanced-topics/inversions.html', note:'根音與最低音的區別，作為本課延伸。'},
];
export const chapters = [
  {id:'00', title:'聲音的基礎', subtitle:'音高、音色與音樂語言', units:['聲音與振動','音名、八度與半音','音階與調性中心']},
  {id:'01', title:'和聲的世界', subtitle:'和弦、色彩與流動', units:['只改一個音，色彩就變了','三和弦的其他可能','七度、九度與延伸色彩','轉位、排列與聲部進行','調性、級數與和聲功能','常見進行與配方','借用、替代與重新配和聲']},
  {id:'02', title:'時間的藝術', subtitle:'節拍、重音與 Groove', units:['拍與節奏','重音、切分與留白','Swing、Shuffle 與微時序','鼓組與低音的對話','不同文化的律動','從節奏開始作曲']},
  {id:'03', title:'旋律的語言', subtitle:'動機、樂句與歌唱性', units:['輪廓、音域與呼吸','和弦音與非和弦音','重複、對比與 Hook','動機與問答樂句','多種作曲起點']},
  {id:'04', title:'旋律如何生長', subtitle:'讓少量素材發展成音樂', units:['重複、移調與模進','倒影、逆行與時值變化','片段化、裝飾與呼應','四個音到十六小節','音樂記憶與原創']},
  {id:'05', title:'一首歌的建築學', subtitle:'段落、編曲與收尾', units:['音符到完整作品','曲式與敘事','聲部分工與能量','轉場、過門與結尾','Academy Song 完整案例']},
  {id:'06', title:'作曲家的工作室', subtitle:'連結真實創作文化', units:['靈感與素材保存','研究、修改與共同創作','作曲、編曲、製作的分工','有來源的音樂家案例']},
];
export const lesson = {
  id:'harmony-01', title:'只改一個音，色彩就變了', chapter:'和聲的世界', duration:'約 15–20 分鐘',
  slides:[
    {id:'listen',nav:'先聽見差異',phase:'先聽',title:'只改一個音，\n色彩就變了。',lead:'兩段聲音的音色、長度與演奏力度都相同。\n先不用想名字，聽聽哪裡不一樣。',kind:'listen',takeaway:'你已經聽過無數和弦。現在，試著把注意力放到它們的內部。',body:'先比較聲音 A 與聲音 B。相同的三個位置裡，只有中間的聲音下降了一小步。這一課從這個差異開始。',refs:[],deep:[]},
    {id:'layers',nav:'從單音到和聲',phase:'觀察',title:'一個聲音，是一個點。\n幾個聲音，開始有了關係。',lead:'相同的 C、E、G，分開出現與一起出現，會帶來不同的聆聽重心。',kind:'layers',body:'音高 Pitch 是聲音的高低。音符 Note 則把音高、開始時間與持續長度等資訊，整理成可演奏的事件。單音是一個音；旋律 Melody 是在時間中組織的音樂線條；和聲 Harmony 關心同時或前後出現的聲音如何形成關係。',takeaway:'這裡的三個音一起響，形成 C 大三和弦；依序彈出同樣的和弦音，則是分解和弦。',refs:['ableton-major'],deep:[{level:'B',title:'和弦與和聲，有什麼不同？',text:'和弦 Chord 是可辨認的一組音高組合；和聲比單一和弦更廣，也包含和弦之間的連結。在音樂中，即使伴奏分開彈，耳朵仍可能把相近時間裡的音連成一個和聲。這裡的短示範只用來比較同時與依序的聲音組織，還不是一首完整旋律。'}]},
    {id:'distance',nav:'音與音的距離',phase:'理解',title:'先認識最小的一步：\n半音。',lead:'在這架十二平均律琴鍵上，往旁邊移到最近的一個鍵，就是一個半音；黑鍵與白鍵都算。',kind:'distance',body:'音程 Interval 描述兩個音高之間的距離。C 到 E♭ 是 3 個半音，叫小三度 Minor third；C 到 E 是 4 個半音，叫大三度 Major third。E♭ 讀作「降 E」，比 E 低半音。',takeaway:'「三度」是數 C、D、E 三個音名字母的位置；「大／小」才告訴你這個三度有多寬。',refs:['steps','intervals'],deep:[{level:'B',title:'音名、唱名與八度：需要時再讀',text:'C、D、E、F、G、A、B 是音名。Do、Re、Mi 等是唱名；固定 Do 與首調 Do 的用法不同，本課用音名避免混淆。C4 與 C5 都叫 C，但 C5 高一個八度。十二平均律把一個八度分成 12 個等比例的半音；兩個半音是一個全音。相鄰白鍵 E–F、B–C 也只有半音，所以不能只數白鍵。'}, {level:'C',title:'為什麼半音不是固定幾 Hz？',text:'十二平均律以頻率比等分八度：往上 n 個半音，頻率乘以 2^(n/12)，往上一個八度則乘以 2。音高與振動頻率密切相關，但半音衡量的是相對關係，不是固定的 Hz 差值。這是本教材合成器的調音方式；其他音樂傳統也有不同的調律。'}]},
    {id:'structure',nav:'三和弦的結構',phase:'理解',title:'和弦裡的聲音，\n各自有一個位置。',lead:'從 C 開始，加入 E，再加入 G。這個由三度疊起來的組合，叫做三和弦 Triad。',kind:'structure',body:'根音 Root 是建構和弦與命名的基準。從 C 算，E 是三音 Third，G 是五音 Fifth。這裡的 C–E–G 組成 C 大三和弦 C major triad，和弦符號通常簡寫成 C。',takeaway:'三和弦指三種和弦組成音；實際編曲時可以重複某個音、換音域，也可以分開彈。',refs:['ableton-major','triads','inversions'],deep:[{level:'B',title:'根音不一定是最低的音',text:'本課用根音在最低處的排列，讓關係容易觀察。把 C–E–G 排成 E–G–C，最低的音變成 E，根音仍是 C；這稱為轉位 Inversion。根音是和弦的結構基準，低音 Bass 是實際最低的聲音，兩者不必相同。後續課程再比較轉位與排列。'}]},
    {id:'change',nav:'親手改變一個音',phase:'實驗',title:'讓 E 下降半音。\n其他的聲音都留下。',lead:'C 與 G 不動，只在 E、E♭ 之間切換。每一次改動，都聽一次整個和弦。',kind:'change',body:'C–E–G：根音到三音是大三度，根音到五音是完全五度，構成大三和弦。C–E♭–G：三音下降半音，構成小三和弦 Minor triad，符號寫作 Cm。',takeaway:'不是換了一個標籤，而是同時發聲的音高關係真的改變了。',refs:['ableton-major','ableton-minor'],deep:[{level:'B',title:'用兩段距離，重新看同一個和弦',text:'從低到高，C–E–G 是「4 個半音＋3 個半音」；C–E♭–G 是「3＋4」。兩者從根音到五音都相距 7 個半音，但內部分配不同。這些數字描述結構，不是需要背下來才能創作的公式。'}, {level:'C',title:'為什麼只改一音，整體感覺也變了？',text:'三音一動，它與根音、五音的關係都跟著變化。實際聽感也受到音域、音色、音量，以及前後音樂脈絡影響；耳朵聽見的是整個組合。本課固定這些演奏條件來比較，不能把差異全都歸因於「某個音本身具有某種情緒」。'}]},
    {id:'context',nav:'把和弦放進音樂',phase:'應用',title:'同一句旋律，\n換一個和聲背景。',lead:'這段原創短句只使用 C 與 G。旋律的音高、節奏和音色不變，下面的三音換成 E 或 E♭。',kind:'context',body:'你可以把大三和弦聽成開闊，也可能聽成平靜；小三和弦可能比較內斂，也可能帶來力量。這些是值得記錄的個人觀察，不是固定的情緒對照表。',takeaway:'和聲能改變一句旋律所處的情境。作曲時，可以先保留旋律，局部比較和弦的不同版本。',refs:['ableton-major','ableton-minor'],deep:[{level:'C',title:'控制變因，才知道自己改了什麼',text:'兩個有伴奏的版本使用完全相同的旋律事件、72 BPM、音域、音色與力度，只有伴奏的 E 改成 E♭。切到「只有旋律」會移除伴奏，因此整體響度也會不同；這個版本用來辨認主旋律，不用來判斷大小和弦的差異。把和弦改成小和弦，也不代表整首作品已經轉成小調。'}]},
    {id:'create',nav:'留下你的和聲種子',phase:'創作',title:'把這個小小的差異，\n放進你的第一個決定。',lead:'這是 Academy Song 的四小節和聲種子。先聽原版，再選擇第一小節要用 C，還是 Cm。',kind:'create',body:'後三小節 Am、F、G 先保持不動。你現在只需知道：它們是接下來三組和弦，不需要先學會整套級數分析。把第一小節換成 Cm，聽它接到 Am 時帶來什麼感覺。',takeaway:'試著用自己的話記下原因，例如「想讓開頭保留一點陰影」。這個理由比答對和弦名稱更接近創作。',refs:[],deep:[{level:'B',title:'連回 WILD COMPOSER 的創作方法',text:'CHORD PALETTE 的「交換一個聲音」把和弦實際的音高替換；和聲色票也以音程資料描述聲音。這堂課讓你聽懂那些變化的一小部分。改變和弦性質，是重新思考和聲的起點；它還不等於掌握所有重新配和聲 Reharmonization 的方法。'}, {level:'C',title:'這個種子會如何繼續生長？',text:'這裡只有四小節的和聲，沒有完整歌曲、鼓組或正式主題。後續可保留它，依序加入律動、旋律、變奏、段落與結尾；目前下載保留具體音符與版本，不靠隨機數重建。後續課程仍待確認後製作。'}]},
    {id:'reflect',nav:'聽聽，再驗證',phase:'回想',title:'先在心裡聽見，\n再用耳朵驗證。',lead:'播放 C 大三和弦後，想像把中間的 E 移到 E♭。你預期什麼改變？沒有分數，也不用急著回答。',kind:'reflect',body:'如果差異不明顯，可以回到單獨的 C–E 與 C–E♭，再放回完整的三和弦。聽辨是一種注意力練習，不是證明你有沒有音樂感。',takeaway:'當你能保留兩個音，只改動一個音並說出差異，你就已經開始有意識地使用和聲。',refs:['ableton-major','ableton-minor'],deep:[]},
    {id:'closing',nav:'帶走這堂課',phase:'整理',title:'從「感覺不同」，\n走向「知道自己改了什麼」。',lead:'你不需要一次記住所有術語。帶走一個能反覆運用的方法：固定其他條件，只改一個音，聽整體如何回應。',kind:'closing',body:'今天認識了音高、半音、音程、根音、三音、五音，以及 C 與 Cm。下一堂預計探索減三和弦、增三和弦、Sus 與 Power chord，繼續擴充可用的和聲語彙。',takeaway:'第一堂課到這裡。後續課程尚未製作，等你確認方向後再繼續。',refs:['ableton-major','ableton-minor','triads','steps'],deep:[]},
  ]
};
export const glossary = [
  ['音高','Pitch','聲音的高低；本課用音名標示。',1],['音符','Note','具體記錄音高、起點與長度等資訊的音樂事件。',1],['旋律','Melody','在時間中組織成有關係的音樂線條。',1],['和聲','Harmony','聲音的垂直關係，以及和弦之間的連結。',1],['半音','Semitone / Half step','十二平均律中，一個八度的十二等分之一。',2],['全音','Whole tone / Whole step','兩個半音的距離。',2],['音程','Interval','兩個音高的距離；以度數與性質描述。',2],['八度','Octave','同名音相隔的音程；在此調律中頻率比是 2:1。',2],['三和弦','Triad','可用三度疊置的根音、三音、五音構成的和弦。',3],['根音','Root','建構與命名和弦的基準音，不必是最低音。',3],['三音','Third','和弦組成音中，與根音形成三度關係的音。',3],['五音','Fifth','和弦組成音中，與根音形成五度關係的音。',3],['大三和弦','Major triad','根音、大三度、完全五度；C–E–G。',4],['小三和弦','Minor triad','根音、小三度、完全五度；C–E♭–G。',4],['轉位','Inversion','和弦以根音以外的和弦音作為最低音。',3],
];
export const experiments = [
  {slide:0,title:'一個音的 A/B 比較',text:'保持音色與演奏相同，先聽見差異。'},
  {slide:1,title:'單音、依序與同時',text:'比較同一組音的時間關係。'},
  {slide:2,title:'音程琴鍵',text:'親手數出 3 與 4 個半音的距離。'},
  {slide:3,title:'三和弦逐層聆聽',text:'從根音逐步疊出 C 大三和弦。'},
  {slide:4,title:'三音替換實驗',text:'在 E 與 E♭ 之間切換，即時試聽。'},
  {slide:5,title:'同一旋律，兩種和聲',text:'固定原創旋律，改變和聲背景。'},
  {slide:6,title:'Academy Song 和聲種子',text:'修改第一小節，保存筆記與音樂資料。'},
  {slide:7,title:'預想與驗證',text:'先預想，再比較音程與完整和弦。'},
];
