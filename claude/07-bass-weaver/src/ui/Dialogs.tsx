/** Where the music comes from, which voice is which, saved works, and what can be taken away. */
import { useState } from 'preact/hooks';
import { Dialog } from '@core/ui/controls';
import { grooveById } from '@core/domain/grooves';
import { SONGS } from '@kit/songs';
import { Act, Chips, OutDialog, SourceDialog, WorksDialog, type OutItem } from '@kit/ui/parts';
import { BASSISTS } from '../model/players';
import { bring, desk, goOn, NAMES, openOwn, settle, startSong, takeFile, takeMidi, takeOwn, takePlayer, takeRhythm, takeSound, takeWav, takeWork } from '../app/io';
import { fromSong, store } from '../app/store';
import { drumRoom, grooveName, newWork, planOf, projectOf } from '../app/work';
import { useStore } from './bits';

/** Grooves to start from when there is no song yet: ten that move differently. */
export const ROOMS = ['l1-city-lights', 'funk', 'l1-pocket-soul', 'l1-two-feel', 'l1-bossa-night', 'l1-warehouse', 'lazy', 'l1-garage-eights', 'l1-earth-drum', 'velvet'].filter((id) => grooveById(id)).map((id) => ({ id, name: grooveName(id) }));
let trial = '';
function Source() {
  const s = store, [hear, set] = useState<string | null>(null), close = () => { stop(); s.show(null); }, stop = () => { if (trial) s.band.stop(); trial = ''; set(null); };
  const listen = (id: string) => { if (hear === id) { stop(); return; } const w = fromSong(id), g = w.ground, p = planOf(g, g.bass?.notes ?? w.line, g.bass?.inst ?? w.inst, g.bass?.gain ?? w.gain, { who: 'mine', scene: 'full', mute: [], solo: [], levels: { drums: 1, harmony: 1, melody: 1, bass: 1 } }); trial = id; set(id); s.band.stop(); void s.band.play(() => p, 0, [0, g.len]); };
  return <SourceDialog open={s.dlg === 'source'} title="替哪一首歌織低音" self="07" songs={SONGS.map((x) => ({ id: x.id, title: x.title, about: `${x.style}，${x.bpm} BPM。${x.about}` }))} hearing={hear} onHear={listen} onSong={(id) => { stop(); startSong(id); }} onWork={(w) => { stop(); bring(w.project, { from: w.tool, key: w.key }); }} onFile={(f) => { stop(); void takeFile(f); }} onClose={close}>
    <div class="bw-line"><b>只有鼓</b><Chips row label="從一段鼓開始" value={null as string | null} options={ROOMS} onChange={(id) => { stop(); s.dlg = null; s.open(newWork(drumRoom(id)), { said: '只有鼓。先從一句低音來，和弦之後再長' }); }} /></div>
  </SourceDialog>;
}
/** Which voice sings, which one is the bass. Everything not chosen is accompaniment and stays exactly as it is. */
function Voices() {
  const a = desk.arrived, [, again] = useState(0); if (!a) return null; const has = a.project.tracks.filter((t) => a.project.notes.some((n) => n.trackId === t.id)), v = a.voices;
  const role = (id: string) => (v.melody === id ? 'melody' : v.bass === id ? 'bass' : v.backing.includes(id) ? 'backing' : 'off'), set = (id: string, r: string) => { const w = { melody: v.melody === id ? null : v.melody, bass: v.bass === id ? null : v.bass, backing: v.backing.filter((x) => x !== id) }; if (r === 'melody') { if (w.melody) w.backing.push(w.melody); w.melody = id; } else if (r === 'bass') { if (w.bass) w.backing.push(w.bass); w.bass = id; } else if (r === 'backing') w.backing.push(id); a.voices = { ...w, backing: has.map((t) => t.id).filter((x) => w.backing.includes(x)) }; again((n) => n + 1); };
  return <Dialog open={store.dlg === 'voices'} title="哪個聲部是旋律，哪個是低音" wide onClose={() => { desk.arrived = null; store.show(null); }} actions={<><Act onClick={() => { desk.arrived = null; store.show(null); }}>算了</Act><Act ink id="seat" onClick={() => settle(a)}>放上織布台</Act></>}>
    <ul class="k-list bw-voices">{has.map((t) => <li key={t.id}><b>{t.name}</b><span>{a.project.notes.filter((n) => n.trackId === t.id).length} 個音</span><Chips label={`${t.name}是什麼`} value={role(t.id)} options={[{ id: 'melody', name: '旋律' }, { id: 'backing', name: '伴奏' }, { id: 'bass', name: '低音' }, { id: 'off', name: '不用' }]} onChange={(r) => set(t.id, r)} /></li>)}</ul>
    <p>{v.bass ? '原本的低音會留著，隨時可以切回來比較。' : '沒有低音也沒關係，會先放一條最基本的。'}</p>
  </Dialog>;
}
function Out() {
  const s = store, w = s.w, p = w.player ? [...BASSISTS, ...w.guests].find((x) => x.id === w.player) : null, open = s.dlg === 'out', lost = open ? projectOf(w).lost : [], empty = w.line.length ? undefined : '還沒有低音';
  const files: OutItem[] = [
    { id: 'wav', icon: 'wave', name: '整首 WAV', what: '所有聲部，可以直接聽', run: () => takeWav('all') }, { id: 'wav-bass', icon: 'wave', name: '只有低音 WAV', what: '放進別的軟體疊上去', run: () => takeWav('bass'), disabled: empty }, { id: 'wav-rest', icon: 'wave', name: '沒有低音 WAV', what: '伴奏帶，自己彈低音', run: () => takeWav('rest'), disabled: w.ground.melody || w.ground.backing.length || w.ground.drums.length ? undefined : '這首只有低音' },
    { id: 'midi', icon: 'piano', name: 'MIDI', what: '給編曲軟體，低音自己一軌', run: takeMidi }, { id: 'wild', icon: 'save', name: '作品檔', what: '.wild.json，01 到 05 都能打開', run: takeWork }, { id: 'own', icon: 'folder', name: '完整專案', what: '家族樹、鎖住的段落都在，明天再繼續', run: takeOwn },
    { id: 'wrf', icon: 'stamp', name: '低音的節奏', what: '.wild-rhythm.json，給節奏印章', run: takeRhythm, disabled: empty }, { id: 'sound', icon: 'volume', name: '這個聲音', what: `${w.inst.name}，給聲音雕塑`, run: takeSound }, ...(p ? [{ id: 'player', icon: 'partner', name: '這位樂手', what: `${p.name}，給旋律對話`, run: () => takePlayer(p, p.name) }] : [])];
  const tool = (to: Parameters<typeof goOn>[0], icon: string, name: string, what: string): OutItem => ({ id: `to-${to}`, icon, name, what, run: () => goOn(to), disabled: empty });
  const back = w.back?.tool === '04' ? [tool('04', 'layers', '放回 04 那首歌', `回到「${w.back.title ?? '那首歌'}」`)] : [];
  return <OutDialog open={open} onClose={() => s.show(null)} files={files} lost={lost} tools={[...back, tool('01', 'pencil', NAMES['01'], '在低音上畫旋律'), tool('02', 'chords', NAMES['02'], '替這條低音換和弦'), tool('03', 'stamp', NAMES['03'], '用低音的節奏蓋章'), ...(back.length ? [] : [tool('04', 'layers', NAMES['04'], '放進一整首歌')]), tool('05', 'vine', NAMES['05'], '讓低音長成旋律'), tool('06', 'wave', NAMES['06'], '改這個低音的聲音'), tool('08', 'partner', NAMES['08'], '請低音手跟人對話')]} />;
}
export function Dialogs() {
  const s = useStore();
  return <><Source /><Voices /><Out /><WorksDialog open={s.dlg === 'works'} now={s.w.id} list={() => s.works.flush().then(() => s.works.list())} onOpen={(k) => void openOwn(k)} onRemove={async (r) => { await s.works.flush(); await s.works.remove(r.key); if (r.key === s.w.id) { startSong(SONGS[0].id); s.show('works'); } }} onNew={() => s.show('source')} onClose={() => s.show(null)} /></>;
}
