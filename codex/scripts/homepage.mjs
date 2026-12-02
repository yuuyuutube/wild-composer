// Group product entrances while retaining links belonging to other implementations.
export function groupHomepage(home){
 const main=home.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);if(!main)throw Error('首頁缺少 main，未覆寫原首頁');
 const other=new Map();for(const match of main[1].matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>[\s\S]*?<\/a>/gi)){if(!/^\.?\/?codex(?:\/|$)/.test(match[1]))other.set(match[1],match[0]);}
 const one=[],two=[],three=[],four=[];for(const [href,anchor]of other)(/04|collage/i.test(href)?four:/03|rhythm/i.test(href)?three:/02|chord/i.test(href)?two:one).push(anchor);
 const card=(href,title)=>`<a href="${href}"><strong>${title}</strong><span>Codex 版</span></a>`;
 const section=(id,title,cards)=>`<section aria-labelledby="${id}" style="margin-top:24px"><h2 id="${id}" style="font-size:19px;margin:0 0 14px">${title}</h2><div class="grid">${cards.join('')}</div></section>`;
 const body='<h1>WILD COMPOSER</h1>'+section('project-01','01 · MELODY PAINT 旋律畫布',[card('./codex/','自由創作'),card('./codex/#guide','Wizard 引導創作'),card('./codex/#quick','快速骰子'),card('./codex/#curator','私人音樂策展'),...one])+section('project-02','02 · CHORD PALETTE 和聲調色盤',[card('./codex/02-chord-palette/','自由創作'),card('./codex/02-chord-palette/#guide','Wizard 引導創作'),card('./codex/02-chord-palette/#quick','快速骰子'),...two])+section('project-03','03 · RHYTHM STAMP 節奏印章工作室',[card('./codex/03-rhythm-stamp/#guide','Wizard 我的第一段律動'),card('./codex/03-rhythm-stamp/#studio','4×4 演奏工作室'),card('./codex/03-rhythm-stamp/#lab','律動實驗桌'),...three])+section('project-04','04 · MUSIC COLLAGE LITE 音樂拼貼工作室',[card('./codex/04-music-collage/#guide','Wizard 我的第一首作品'),card('./codex/04-music-collage/#studio','自由拼貼工作室'),card('./codex/04-music-collage/#lab','編曲實驗桌'),...four]);
 return home.replace(main[0],main[0].slice(0,main[0].indexOf('>')+1)+body+'</main>');
}
