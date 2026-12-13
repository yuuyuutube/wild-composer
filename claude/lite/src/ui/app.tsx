import { useEffect, useState } from 'preact/hooks';
import { randomSeed } from '@core/domain/rng';
import { player } from '../audio/player';
import { sceneDemo } from '../audio/previews';
import { GENRES, PUBLIC_ORDER } from '../music/genres';
import type { GenreId } from '../music/types';
import { loadWork, saveWork } from '../store/db';
import { createWork, quickWork, type Work } from '../store/work';
import { Dialogs, SceneCanvas } from './parts';
import { commit, current, go, route, say, usePlayer } from './state';
import { DonePage, WizardPage } from './wizard';
import { LabPage, WorksPage } from './library';

export function App() {
  const r = route.use();
  useEffect(() => { player.stop(); window.scrollTo(0, 0); }, [r.path.join('/')]);
  const [p0, p1, p2, p3] = r.path;
  let page;
  if (!p0) page = <Home />;
  else if (p0 === 'new') page = <Scenes mode="wizard" />;
  else if (p0 === 'quick') page = <Scenes mode="quick" />;
  else if (p0 === 'works') page = <WorksPage />;
  else if (p0 === 'lab') page = <LabPage />;
  else if (p0 === 'w' && p1) page = <WorkLoader id={p1} view={p2 === 'done' ? 'done' : 'step'} step={p2 === 'step' ? Number(p3) : undefined} />;
  else page = <NotFound />;
  return (
    <>
      <header class="top">
        <a class="brand" href="#/" aria-label="回到首頁"><span class="wc">WILD COMPOSER </span><b>CLAUDE LITE</b></a>
        <nav class="topnav" aria-label="主要">
          <a href="#/works" aria-current={p0 === 'works' ? 'page' : undefined}>我的作品</a>
          <a href="#/lab" aria-current={p0 === 'lab' ? 'page' : undefined}>實驗室</a>
        </nav>
      </header>
      <main id="main">{page}</main>
      <Dialogs />
    </>
  );
}

/** What you hear in each scene (short; the sounds are synthesized, and named so). */
const SCENE_LINE: Record<GenreId, string> = {
  jazz: '輕爵士。搖擺的節奏，合成電鋼琴和鐵琴。',
  fest: '搖滾與流行搖滾。鼓打得紮實，合成吉他刷和弦。',
  isekai: '明亮的動畫風器樂。鋼琴分解和弦、鈴聲和弦樂。',
  citypop: '城市流行。',
};

function NotFound() {
  return <section class="page narrow"><h1>找不到這一頁</h1><p><a class="btn primary" href="#/">回到首頁</a></p></section>;
}

function Home() {
  return (
    <div class="home">
      <SceneCanvas scene="home" class="hero" label="海浪、太陽與乘著浪的圓形、方形、三角形" />
      <section class="page narrow home-text">
        <h1>一步一步，完成一首音樂。</h1>
        <p class="lead">不需要作曲經驗。試聽並選擇伴奏、節奏與旋律，完成自己的作品。</p>
        <div class="row">
          <a class="btn primary big" href="#/new" data-testid="start">開始創作</a>
          <a class="btn big" href="#/quick" data-testid="quick">隨機產生一首</a>
        </div>
        <p class="note">作品只存在這個瀏覽器。換裝置或清除瀏覽資料前，請先在「我的作品」下載完整備份。</p>
      </section>
    </div>
  );
}

/** 選擇音樂場景 (public order 餐酒館 → 音樂祭 → 異世界; ids are separate from this order). */
function Scenes(props: { mode: 'wizard' | 'quick' }) {
  const ps = usePlayer();
  const [busy, setBusy] = useState(false);
  const [demos] = useState(() => Object.fromEntries(PUBLIC_ORDER.map((g) => [g, quickWork(g, 20260101)])) as Record<GenreId, Work>);
  const start = async (gid: GenreId) => {
    if (busy) return;
    setBusy(true);
    player.stop();
    const w = props.mode === 'quick' ? quickWork(gid, randomSeed()) : createWork(gid, randomSeed());
    try { await saveWork(w); } catch { say('這個瀏覽器無法儲存作品，請下載備份保存。'); }
    commit(w, false);
    go(props.mode === 'quick' ? `#/w/${w.id}/done` : `#/w/${w.id}/step/1`);
  };
  return (
    <section class="page">
      <h1>選擇音樂場景</h1>
      {props.mode === 'quick' && <p class="lead">選一個場景，馬上產生一首完整的作品。之後還可以修改。</p>}
      <div class="scenes">
        {PUBLIC_ORDER.map((gid) => {
          const g = GENRES[gid];
          const owner = `scene:${gid}`;
          const playing = ps.owner === owner && ps.state !== 'idle';
          return (
            <article class={`scene-card ${playing ? 'playing' : ''}`} key={gid} data-testid={`scene-${gid}`}>
              <SceneCanvas scene={gid} owner={owner} tempo={demos[gid].picks.rhythm!.tempo} label={`${g.scene}的插畫`} />
              <div class="scene-body">
                <h2>{g.scene}</h2>
                <p class="muted small">{SCENE_LINE[gid]}</p>
                <div class="row">
                  <button class="btn" aria-pressed={playing} onClick={() => (playing ? player.stop() : player.play(sceneDemo(demos[gid])))}>
                    {playing ? (ps.state === 'loading' ? '準備中…' : '停止播放') : '試聽'}
                  </button>
                  <button class="btn primary" disabled={busy} onClick={() => start(gid)} data-testid={`go-${gid}`}>{props.mode === 'quick' ? '隨機產生一首' : '開始創作'}</button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function WorkLoader(props: { id: string; view: 'done' | 'step'; step?: number }) {
  const w = current.use();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (w?.id === props.id) return;
    let alive = true;
    loadWork(props.id).then((x) => { if (!alive) return; if (x) commit(x, false); else setMissing(true); }, () => alive && setMissing(true));
    return () => { alive = false; };
  }, [props.id]);
  if (missing) return <section class="page narrow"><h1>找不到這首作品</h1><p>它可能在別的瀏覽器裡，或已經刪除。</p><p><a class="btn primary" href="#/works">我的作品</a></p></section>;
  if (!w || w.id !== props.id) return <section class="page narrow"><p class="muted">讀取中…</p></section>;
  if (props.view === 'done') return <DonePage work={w} />;
  return <WizardPage work={w} step={Math.max(1, Math.min(6, props.step ?? 1))} />;
}
