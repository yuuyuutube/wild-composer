// Original festival-rock vocabulary. Teaching references and rationale: evaluation/library/ROCK-RESEARCH.md.
const BAR=3840;
const harmonies=[
 ['開場亮燈','E A B A','明亮的吉他，穩穩打開舞台。','I–IV–V–IV in E; open major rock'],
 ['逆風前進','Em C G D','帶一點陰影，也有向前的力量。','i–VI–III–VII in E minor; alternative rock'],
 ['草地上的風','D C G D','放鬆、開闊，像走進午後舞台。','I–bVII–IV–I in D; Mixolydian rock'],
 ['野生電流','A D F G','熟悉的亮色，突然多一點野性。','I–IV–bVI–bVII in A; parallel-minor mixture'],
 ['一起唱吧','C G Am F','容易記住，也想跟著大聲唱。','I–V–vi–IV in C; melodic pop rock'],
 ['夜色加深','Em D C B','一步步往下，最後拉緊再出發。','i–bVII–bVI–V in E minor; dominant turnaround'],
 ['日落主舞台','D G A D','明亮展開，最後踏回原地。','I–IV–V–I in D; tonic return'],
 ['公路與音箱','A G D A','粗獷一點，讓吉他帶路。','I–bVII–IV–I in A; modal rock'],
 ['最後一道光','Am F Dm E','有點深沉，仍然想抬起頭。','i–VI–iv–V in A minor; minor-key rock']
];
// [name, kick beats, snare beats, hat subdivision, feel, backing pulse, description]
const grooves=[
 ['跟著點頭','0 2','1 3',.5,'straight','eighth','穩定的反拍，整團一起站穩。'],
 ['往前衝','0 .5 2 2.5 3.5','1 3',.5,'drive','eighth','低鼓多推一下，腳步向前。'],
 ['大步慢搖','0 1.5 3.25','2',.5,'half','half','拍子一樣快，搖動卻更寬。'],
 ['逆風切口','0 .75 1.5 2.75','1 3',.5,'sync','sync','吉他與低鼓一起咬住切分。'],
 ['全場跳起','0 1 2 3','1 3',.5,'floor','eighth','每一拍都踩穩，適合一起跳。'],
 ['雙倍熱度','0 1 2 3','.5 1.5 2.5 3.5',.5,'double','eighth','小鼓加快回應，舞台突然熱起來。'],
 ['貼地脈衝','0 1.75 2 2.75','1 3',.25,'sixteenth','eighth','細碎的高帽，底下仍然很穩。'],
 ['停一下再衝','0 .75 2.5','1 3',1,'stops','stops','短短留白，下一擊更有力。'],
 ['準備起飛','0 .5 2 2.5 4 5.5 6','1 3 5 7',.5,'fill','drive','兩小節收一個過門，再落回重拍。']
];
const melodies=[
 ['三個音的招呼',[0,0,2,1],[0,.5,2,3],'少少幾個音，反覆就有記憶。','repeated-note hook'],
 ['全場一起唱',[0,1,2,2,1],[0,1,1.5,2.5,3],'逐步抬頭，留一個可以唱長的音。','stepwise anthem'],
 ['低處的小火花',[0,0,1,0,2,1],[0,.5,.75,1.5,2.5,3.5],'重複的短句，最後換一個角度。','pedal-like riff contour'],
 ['跨過人群',[0,2,1,3,2],[0,.75,1.5,2.5,3.5],'跳一下，再一步步回來。','leap and recovery'],
 ['晚半拍進場',[0,1,0,2,1],[.5,1.5,2,2.75,3.5],'晚一點開口，讓鼓先說話。','offbeat entrance'],
 ['一路往上',[0,1,2,3,2,1],[0,.5,1,2,2.75,3.5],'前面蓄力，後面慢慢落下。','ascending arc'],
 ['喊一句就好',[2,2,1,0],[0,.75,2,3],'把重點放在幾個清楚的落點。','rhythmic chant'],
 ['呼吸之間',[0,2,1],[0,1.5,3],'長音與停頓，留給樂團呼吸。','space and sustain'],
 ['最後再回頭',[3,2,1,0,1,0],[0,.5,1.25,2,2.75,3.5],'順著落下，熟悉的一句又回來。','descending return']
];
const developments=[
 ['讓觀眾接唱','rock-answer','前半句留著，後半句換個回答。'],
 ['再喊一次','rock-restate','保留原句，最後兩拍再強調一下。'],
 ['抬頭到副歌','rock-lift','節奏相同，旋律換到更亮的位置。'],
 ['退後半步','rock-space','留下關鍵幾個音，讓吉他先說。'],
 ['把話說快','rock-tight','短句加緊，但留出呼吸的空隙。'],
 ['倒著走回來','rock-retrograde','將原句的前後順序翻轉。'],
 ['換個高低','rock-invert','上行變下行，仍然記得原句。'],
 ['跨過下一排','rock-sequence','同一個小動機，一段一段往上。'],
 ['只留那個記號','rock-fragment','挑前半句，變成反覆的招牌。']
];
// Eight four-bar sections; M/G/B/D gains are explicit musical orchestration, not UI labels.
const arrangements=[
 ['主舞台慢慢亮',[2,0,0,1,2,1,0,0],[.5,.72,.87,.98,.48,.86,1,.78],'build','從吉他開場，走到全團一起唱。'],
 ['車庫直接開門',[0,0,1,0,1,2,0,0],[.82,.9,1,.86,1,.56,1,.8],'garage','短短開場，很快就進入主題。'],
 ['一層一層升起',[2,0,2,1,0,1,1,0],[.42,.62,.7,.82,.88,.94,1,.8],'lift','鼓與旋律逐漸加入，推向最後。'],
 ['輕聲到大合唱',[2,0,1,0,2,1,0,1],[.42,.88,.57,.98,.4,.92,1,.76],'contrast','安靜與熱烈輪流出現。'],
 ['兩邊輪流喊',[0,1,0,1,2,1,0,0],[.7,.83,.8,.94,.48,.88,1,.74],'relay','主題與回答來回，像台上台下對唱。'],
 ['中場蹲低再跳',[0,0,1,2,2,1,0,0],[.7,.85,.98,.44,.5,.8,1,.8],'breakdown','中間只留骨架，再讓全團回來。'],
 ['副歌先見面',[1,0,1,0,2,0,1,1],[.86,.72,.96,.82,.45,.83,1,.78],'chorus','先聽最亮的一段，再走進故事。'],
 ['讓吉他說一段',[0,0,1,1,2,2,1,0],[.62,.8,.94,1,.6,.74,1,.8],'bridge','中間交給吉他，最後旋律再登場。'],
 ['再來一首',[2,0,1,2,0,1,1,0],[.5,.76,.92,.5,.82,.96,1,.82],'encore','收起來一次，再完整回到舞台。']
];
const endings=[
 ['最後一個重拍','land','全團落在同一個和弦。'],
 ['走遠的音箱','fade','保留節奏，慢慢退到遠處。'],
 ['一擊停住','stop','最後一起擊下，再乾淨停住。'],
 ['三次安可','echo','讓主旋律留下三次漸輕的回聲。'],
 ['和弦繼續響','hold','吉他與低音一起拉住最後一拍。'],
 ['剩下那一句','solo','樂團先退場，只留下主旋律。'],
 ['記得開場嗎','reprise','把一開始的記號帶回結尾。'],
 ['留白再擊下','breath','空出一小節，再一起落定。'],
 ['再說一句晚安','tag','最後多接一小句，回到落點。']
];
const parse=(s,voiceId)=>s.split(' ').map(Number).map((b,i)=>({offsetTick:Math.round(b*960),voiceId,velocity:voiceId==='kick'?(i%2?.72:.84):.86}));
export const rockCatalog={
 harmonies:harmonies.map(([name,plan,hint,technique],i)=>({id:`lite-rock-h${i+1}`,name,plan,hint,technique,rock:true})),
 grooves:grooves.map(([name,k,s,grid,feel,pulse,hint],i)=>{
  const beats=feel==='fill'?8:4,hits=[...parse(k,'kick'),...parse(s,'snare')];
  for(let b=0;b<beats;b+=grid)hits.push({offsetTick:Math.round(b*960),voiceId:i===4?'ride':'closed-hat',velocity:b%1===0?.43:b%.5===0?.32:.23});
  if(i===3)hits.push({offsetTick:2640,voiceId:'snare',velocity:.22});
  if(i===1||i===7)hits.push({offsetTick:3360,voiceId:'open-hat',velocity:.36});
  if(i===8){for(const [b,voice,v]of [[6.5,'high-tom',.48],[7.25,'high-tom',.5],[7.5,'low-tom',.62],[7.75,'low-tom',.7]])hits.push({offsetTick:b*960,voiceId:voice,velocity:v});}
  return {id:`lite-rock-g${i+1}`,name,hint,rock:true,meter:[4,4],lengthTicks:beats*960,swingFeel:false,bassFeel:'rock',feel,pulse,hits:hits.sort((a,b)=>a.offsetTick-b.offsetTick)};
 }),
 melodies:melodies.map(([name,pitches,times,hint,technique],i)=>({id:`lite-rock-m${i+1}`,name,pitches,times:times.map(t=>Math.round(t*960)),lengthTicks:BAR,role:'主角',hint,technique,rock:true})),
 developments:developments.map(([name,operation,hint],i)=>({id:`lite-rock-d${i+1}`,name,operation,hint,rock:true})),
 arrangements:arrangements.map(([name,order,gains,orchestration,hint],i)=>({id:`lite-rock-a${i+1}`,name,order,gains,orchestration,hint,rock:true})),
 endings:endings.map(([name,operation,hint],i)=>({id:`lite-rock-e${i+1}`,name,operation,hint,rock:true}))
};
