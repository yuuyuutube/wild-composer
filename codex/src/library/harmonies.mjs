const colors=['#c59b78','#8fa79b','#a1a8c0','#b39fb5','#bcb285','#83a6ad'];
const ws=[
 ['裸露的六度',[0,4,9],'光與空氣','少掉五度，留出柔軟的空隙'],['小小六九',[0,3,9,14],'溫柔與記憶','低處偏暗，上方留一束光'],['遠岸的三音',[0,7,16],'光與空氣','開放五度上方的明亮三度'],['沒有地板的窗',[4,7,11,14],'夢境與曖昧','低音另立，上方懸浮'],
 ['雨後的簾',[0,3,7,14],'溫柔與記憶','小三和弦與遠處的九度'],['微光停在九樓',[0,4,11,14],'夢境與曖昧','不以密集厚度填滿顏色'],['四度的樓梯',[0,5,10,15],'張力與異色','對稱間距讓方向保持開放'],['黃昏的二度',[0,2,9,16],'夢境與曖昧','鄰近落點與高處的回聲'],
 ['半掩的藍門',[0,3,6,10,14],'張力與異色','減五度與開放上方'],['玻璃的陰面',[0,4,8,11,14],'張力與異色','增五度與柔和外緣'],['日光的背面',[0,4,7,10,13],'張力與異色','低處安定，上方帶半音摩擦'],['遠方的十一樓',[0,3,10,14,17],'溫柔與記憶','稀疏低處與較厚高處'],
 ['沒有三度的信',[0,7,10,14,17],'安定與留白','不急著說明暗的掛留'],['兩層紙',[0,7,14,21],'夢境與曖昧','四個等距堆疊的開放音'],['石牆上兩點綠',[0,5,9],'安定與留白','三個音也能容納不同溫度'],['未乾的墨',[0,3,7,11],'張力與異色','小調內側與大七度的距離'],
 ['轉身的光線',[0,4,6,11],'夢境與曖昧','明亮與三全音並存'],['細碎的星圖',[0,2,5,9],'光與空氣','兩組相鄰聲音錯開'],['深藍的布',[0,3,8,14],'溫柔與記憶','小三度與遠處的六度色彩'],['門縫的微光',[0,1,5,10],'張力與異色','不藏起近距離摩擦'],
 ['只留三與七',[4,11],'安定與留白','兩個重要聲音與獨立低音'],['垂直的月亮',[0,7,19,23],'夢境與曖昧','跨過八度留下高處的七度'],['晚風六線',[0,4,9,14,19],'光與空氣','六度與九度向上舒展'],['懸在雨中央',[0,5,10,14,19],'夢境與曖昧','掛留與上方的開放空間']
];
export const newSwatches=ws.map(([name,intervals,group,hint],i)=>({id:'l01-swatch-'+String(i+1).padStart(2,'0'),version:1,batch:i<12?1:2,name,intervals,group,color:colors[i%6],hint,description:hint,anchor:48,style:['光與空氣','安定與留白'].includes(group)?'透明和聲':group==='張力與異色'?'色彩和聲':'延伸和聲',use:'和聲',family:group,moods:group==='張力與異色'?['張力']:['有層次'],tempoRange:[50,140],range:[36,84],origin:'original authored voicing vocabulary',variantOf:null,license:'CC0-1.0'}));
// Every row has its own harmonic narrative and rhythm, not a transposition of another row.
export const progressionRows=[
 ['先別急著回家','Pop','C','Cadd9:1.5 Am7:.5 Dm7 Gsus4','開場、留白',true,'l01-empty-center'],
 ['屋簷下的轉身','J-Pop','C','Fmaj7 G:.5 E7:.5 Am7 Dm7:.5 G7:.5 Cadd9:2','發展、回歸',false,'l01-low-high'],
 ['沿海的第八盞燈','City Pop','C','Cmaj9 Am7 Dm9 G13 Em7 A7 Dm7 Gsus4','旅程、城市',true,'l01-anticipation'],
 ['日光過境','Neo Soul','C','Cmaj9:1.5 Abmaj7:.5 Dm9 G13','異色、柔軟',true,'l01-late-comp'],
 ['旋轉的樓梯','Jazz','C','Em7:.5 A7:.5 Dm9 G13 Cmaj9','轉彎、收束',false,'l01-triplet-glass'],
 ['庭院兩步','Bossa Nova','C','Cmaj7:.5 A7:.5 Dm9:.5 G13:.5','輕盈、循環',true,'l01-clave-window'],
 ['低處的鐘','Minimalism','C','C/G:2 Dm/G:1 Gsus4:1','留白、懸念',true,'l01-three-cell'],
 ['一盞燈等另一盞','Ambient','C','Cmaj9:3 Dm11:1 Fmaj7(#11):2 Cadd9:2','漂浮、結尾',false,'l01-empty-center'],
 ['沿河八扇窗','Classical-inspired','C','C C/E F Dm/F C/G G7 C/E C:1','低音、收束',false,'l01-soft-roll'],
 ['影子先離開','Art Pop','A minor','Am:.5 Fm6:.5 C/E:1 Bbmaj7:1 E7:1','反差、張力',true,'l01-uneven-steps'],
 ['寫給遠方的門','Cinematic','C','Cadd9:2 Em/B:1 Abmaj7:1 Fm6:1 Gsus4:1 G7:1 C:1','旅程、結尾',false,'l01-gather'],
 ['斜著落下的夜','Experimental','D anchor','Dquartal:1 Abmaj7:.5 Cquartal:.5 Em/D:2','異色、探索',true,'l01-uneven-steps'],
 ['把空白唱出來','Gospel','C','C/E F:.5 Fm:.5 C/G G7 C:1','回應、收束',false,'l01-long-short'],
 ['雨傘與回聲','R&B','A minor','Am9:1 D9:.5 Dm9:.5 G13 Cmaj9','曖昧、轉彎',true,'l01-late-comp'],
 ['霓虹的逗點','Funk','D Dorian','Dm9:.5 G13:.5 Dm7:1 Fmaj7:.5 Em7:.5 Dm9:1','律動、切口',true,'l01-sidewalk'],
 ['到下一頁再說','Game Music','C','C F/C Am7/C Gsus4/C','持續低音、未完',true,'l01-upper-sparks'],
 ['用兩小節道別','Pop','C','F:.5 G7:.5 C:1','結尾、短句',false,'l01-last-page'],
 ['最後一班月光','J-Pop','A minor','Dm7 G7 Cmaj7 Fmaj7 Bm7b5 E7 Am7:2','旅程、收束',false,'l01-low-high'],
 ['窗外的慢舞','Neo Soul','C','Cmaj9 Dm11 Em7 Ebmaj7 Dm9 G13 Cmaj9:2','柔軟、異色',false,'l01-slow-dialogue'],
 ['短巷裡的句點','Jazz','C','Dm9:.5 G13:.5 Cmaj7:.75 Cadd9:.25','回家、短句',false,'l01-soft-roll'],
 ['海風改變方向','Bossa Nova','A minor','Am6 D9 Am9 E7(b9) Dm9 G13 Cmaj7 E7','旅程、起伏',true,'l01-clave-window'],
 ['把牆移開','Rock','A minor','Am:1.5 C:.5 Dm G Am:1','力量、回歸',true,'l01-long-short'],
 ['小房間的大合唱','Gospel','C','C F/C C/E Dm7 C/G F/G G7 C','層次、結尾',false,'l01-gather'],
 ['在同一音上旅行','Minimalism','C','Cadd9/G:1 Fmaj7/G:2 Dm/G:1 C/G:2 Gsus4:2','持續低音、循環',true,'l01-three-cell'],
 ['微小的黃昏','Impressionism','C','Cmaj7(#11):2 Dm11:1 Abmaj7:1 Ebmaj7:2 Cadd9:2','色彩、空間',false,'l01-delayed-bloom'],
 ['玻璃上的兩層雨','Ambient','D Dorian','Dm11:2 Gsus4/D:2 Fmaj7/D:2 Em7/D:2','漂浮、留白',true,'l01-alternating-gates'],
 ['星圖偏了半格','Art Pop','C','Cmaj7:.5 Dbmaj7:.5 C/E:1 Fm6:1 Gsus4:1','陌生、回歸',true,'l01-pendulum'],
 ['不一樣的斜坡','Experimental','C anchor','Cquartal:.75 Ebsus4:1.25 Abmaj7:1 Dm7b5:1','不對稱、探索',true,'l01-uneven-steps'],
 ['雨夜的低音階梯','City Pop','C','Cmaj7 Cmaj7/B Am9 Am7/G Fmaj9 Fm6 C/E G7','低音、夜色',true,'l01-anticipation'],
 ['走過門再回頭','Folk','C','C G/B F/A C/G Dm/F C/E G7 C','低音、結尾',false,'l01-low-high'],
 ['只差一口氣','R&B','C','Cmaj9:1.5 Em7:.5 A7:1 Dm9:.5 G13:.5','曖昧、懸念',true,'l01-late-comp'],
 ['留給明天的光','Cinematic','C','Am7:1 Fmaj7:1 C/E:1 Dm7:1 Abmaj7:1 Gsus4:1 Cadd9:2','旅程、回家',false,'l01-last-page']
];
export const newWorlds=[
 ['porch','木廊的午後','l01-copper-string','l01-low-high',10,'close','thin',0,'民謠'],
 ['blue-room','藍色小房間','l01-wire-keys','l01-late-comp',18,'close','original',-1,'新靈魂'],
 ['coast','海風窗簾','l01-felt-keys','l01-clave-window',7,'open','thin',0,'波莎'],
 ['paper-film','紙上電影','l01-thread-bow','l01-gather',17,'open','original',0,'電影'],
 ['clockwork','錯開的齒輪','l01-seed-pluck','l01-three-cell',14,'close','thin',0,'極簡'],
 ['glass-garden','玻璃花園','l01-porcelain','l01-pendulum',19,'wide','thin',1,'印象色彩'],
 ['neon-room','霓虹走廊','l01-thin-neon','l01-anticipation',23,'open','original',0,'城市流行'],
 ['quiet-chapel','安靜的穹頂','l01-soft-reed','l01-slow-dialogue',-1,'open','original',0,'室內樂'],
 ['night-floor','深夜舞池','l01-round-lead','l01-sidewalk',13,'close','original',0,'電子'],
 ['distant-field','遠方草地','l01-air-column','l01-empty-center',-1,'open','thin',0,'環境'],
 ['copper-band','銅色街角','l01-paper-brass','l01-long-short',9,'close','thick',0,'放克'],
 ['unfinished-map','未完成地圖','l01-frozen-motes','l01-uneven-steps',24,'wide','thin',-1,'實驗']
].map(([id,name,patch,performance,groove,spread,density,middleShift,style],i)=>({id:'l01-world-'+id,name,patch,performance,groove,spread,density,middleShift,swing:0,version:1,batch:i<6?1:2,style,use:'編曲',family:style,moods:['另一種表情'],description:'重新安排演奏、聲部距離、音色與律動；原旋律保留。',variantOf:null,origin:'original arrangement recipe',license:'CC0-1.0'}));
export const newAlchemy=[
 ['留出中間','移開中間聲部，保留外緣。'],['托高內聲','只把一個內聲移高八度。'],['回落高音','把最高聲部帶回近處。'],['低音停留','和聲移動，低音先留在開頭。'],['低音階梯','低音沿各和聲內音選擇較近落點。'],['上方回聲','分散高處的聲音，低處不動。'],['慢慢集合','聲部逐一進入。'],['逐一告別','演奏逐漸收疏。'],['重拍留白','移開明顯重拍，讓切分回答。'],['一長一短','長句與短句交換位置。'],['開放邊界','保留低聲，移高外側上聲。'],['薄霧之後','先稀疏，再讓最後一格完整。']
].map(([name,description],i)=>({id:'l01-alchemy-'+(i+1),name,description,version:1,batch:i<6?1:2,style:'聲部與演奏',family:'煉金',use:'變奏',moods:['探索'],variantOf:null,origin:'explicit voice and event transformation',license:'CC0-1.0'}));
export function alchemyChange(r,tool,variant,firstBass,last,index){const k=newAlchemy.findIndex(t=>t.name===tool);if(k<0)return null;const pitches=[...r.pitches].sort((a,b)=>a-b),s={...r.settings};let out={};
 if(k===0)out.pitches=pitches.filter((_,i)=>i===0||i===pitches.length-1||i===variant%pitches.length);
 if(k===1&&pitches.length>2){pitches[1]+=12;out.pitches=pitches;}
 if(k===2&&pitches.length){const i=pitches.length-1;if(pitches[i]-pitches[0]>=12)pitches[i]-=12;else pitches[i]-=variant===2?12:0;out.pitches=pitches;}
 if(k===3)s.bassPitch=firstBass;
 if(k===4&&pitches.length)s.bassPitch=36+((pitches[(index+variant)%pitches.length]%12)+12)%12;
 if(k===5)s.performance='l01-upper-sparks';if(k===6)s.performance='l01-gather';if(k===7)s.performance='l01-dissolve';if(k===8)s.performance='l01-sidewalk';if(k===9)s.performance='l01-long-short';
 if(k===10){out.pitches=pitches.map((p,i)=>i&&i%2?p+12:p);s.spread='close';s.inversion=0;}
 if(k===11){s.density=r.id===last?'original':'thin';s.performance=r.id===last?'held':'l01-empty-center';}
 return {...out,settings:s,theory:out.pitches?null:r.theory,name:r.name+'・'+tool};}
