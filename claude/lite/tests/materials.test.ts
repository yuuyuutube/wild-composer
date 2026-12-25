/**
 * Are these really nine materials, or nine names? Everything is read from the finished notes under the listening room's
 * fixed conditions; patches, levels and velocities never count as a difference.
 */
import { describe, expect, it } from 'vitest';
import { LIB, SCENES } from '../src/music/lib';
import { basic, ending, firstSeven, wholeSong, type Choice } from '../src/music/render';
import { isKick, pattern, playDrums } from '../src/music/play';
import { BAR, BEAT } from '../src/music/theory';
import { STEPS, type CompDef, type H, type Mat, type SceneId, type Step } from '../src/music/types';
import { cardsOf, LAB_SEED, soundOf, STRAIGHT_COMP, wholeOf } from '../src/lab/fixed';
import { gapOf } from '../src/lab/compare';
import { exchangeOf } from '../src/lab/files';
import * as M from '../src/lab/measure';
import { parseWild } from '@core/storage/wmf';
import { parseWrf } from '@core/storage/wrf';
import { readBackup } from '@song/model/io';

/** Ids are permanent: old pieces point at them. Adding is fine, removing or renaming is not. */
const IDS: Record<SceneId, Record<Step, string>> = {
  bistro: {
    comp: 'two walk bossa shuffle ballad clave four descend modal samba bolero organ even chacha',
    rhythm: 'ride brush two shuffle hat rim4 sparse tom snap bossa clave wood bolero straightbrush samba conga triangle quiet',
    melody: 'ask late long fall riff leap trip chrom space three rise breath', second: 'higher late mirror split fall broad gaps tail run',
    form: 'aaba bassfirst duet quietmid theme0 solo stairs lateB stop', ending: 'land tag bass solo fade echo hold pause climb',
  },
  fest: {
    comp: 'ring palm riff arp off heavy piano gallop boogie ballad sludge dusk', rhythm: 'eight four half double sixteen toms push crash stomp',
    melody: 'hook climb long pickup synco octave pump gap run fall triple crowd', second: 'rise long pedal split call tight mirror broad run',
    form: 'build hookfirst drop drumintro twice breakdown riffbreak longbuild duel', ending: 'stop bang land solo fade pause coda again echo',
  },
  isekai: {
    comp: 'royal minor stairs march turn village float city rise box snow camp', rhythm: 'four drive march half taiko sixteen break folk chip',
    melody: 'theme arch dotted early echo wide steps half sing horn talk wait', second: 'higher call rise late broad tight fall gaps tail',
    form: 'classic chorus fallback parade story swap three breath pulse', ending: 'again climb stop hold echo coda fade land solo',
  },
};
const PRE: Record<SceneId, string> = { bistro: 'bs', fest: 'fs', isekai: 'is' };
const MARK: Record<Step, string> = { comp: 'c', rhythm: 'r', melody: 'm', second: 's', form: 'f', ending: 'e' };
const mats = (scene: SceneId, step: Step) => LIB[scene][step] as Mat[];
const choice = (scene: SceneId, x: Partial<Record<Step, number>> = {}, comp?: CompDef): Choice => {
  const L = LIB[scene], c = comp ?? L.comp[x.comp ?? 0], rs = L.rhythm.filter((r) => r.feel === c.feel);
  return { scene, shift: 0, seed: LAB_SEED, comp: c, rhythm: rs[(x.rhythm ?? 0) % rs.length], melody: L.melody[x.melody ?? 0], second: L.second[x.second ?? 0], form: L.form[x.form ?? 0], ending: L.ending[x.ending ?? 0] };
};
const pairs = <T,>(xs: T[]) => xs.flatMap((a, i) => xs.slice(i + 1).map((b) => [a, b] as const));
/** Every pair that is closer than allowed, said by id. */
const tooClose = (ids: string[], gap: (a: string, b: string) => { ok: boolean; say: string }) => pairs(ids).flatMap(([a, b]) => { const g = gap(a, b); return g.ok ? [] : [`${a} ~ ${b} ${g.say}`]; });

describe('數量與識別', () => {
  for (const scene of SCENES) for (const step of STEPS) it(`${scene} ${step}：至少九種，名稱與說明都不重複`, () => {
    const L = mats(scene, step);
    expect(L.length).toBeGreaterThanOrEqual(9);
    if (scene === 'bistro' && step === 'rhythm') for (const f of ['swing', 'straight'] as const) expect(cardsOf(scene, step, f).length).toBeGreaterThanOrEqual(9);
    expect(new Set(L.map((m) => m.name)).size).toBe(L.length);
    expect(new Set(L.map((m) => m.desc)).size).toBe(L.length);
    for (const m of L) { expect(m.desc.length, m.id).toBeGreaterThan(5); expect(m.why.length, m.id).toBeGreaterThan(5); }
  });
  it('ID 全庫唯一、格式一致，而且既有 ID 都還在', () => {
    const all = SCENES.flatMap((s) => STEPS.flatMap((k) => mats(s, k).map((m) => m.id)));
    expect(new Set(all).size).toBe(all.length);
    for (const s of SCENES) for (const k of STEPS) {
      for (const m of mats(s, k)) expect(m.id).toMatch(new RegExp(`^${PRE[s]}-${MARK[k]}-[a-z][a-zA-Z0-9]*$`));
      for (const id of IDS[s][k].split(' ')) expect(all).toContain(`${PRE[s]}-${MARK[k]}-${id}`);
    }
  });
});

describe('差異來自音樂內容', () => {
  for (const scene of SCENES) {
    const ids = (step: Step) => mats(scene, step).map((m) => m.id);

    for (const step of STEPS) it(`${scene} ${step}：沒有兩張卡彈出相同的音`, () => {
      const seen = new Map<string, string>(), same: string[] = [];
      for (const id of ids(step)) { const k = JSON.stringify(soundOf(scene, step, id).music.map(M.events)); if (seen.has(k)) same.push(`${seen.get(k)} = ${id}`); seen.set(k, id); }
      expect(same).toEqual([]);
    });
    const RULE: Record<Step, string> = { comp: '起音位置或和弦進行明顯不同', rhythm: '不只是換一種鼓的聲音', melody: '節奏或輪廓明顯不同', second: '節奏或輪廓明顯不同', form: '七段的安排至少三段不同', ending: '最後四小節的事件不同' };
    for (const step of STEPS) it(`${scene} ${step}：${RULE[step]}`, () => {
      const sets = step === 'rhythm' ? (['swing', 'straight'] as const).map((f) => cardsOf(scene, step, f).map((m) => m.id)) : [ids(step)];
      expect(sets.flatMap((set) => tooClose(set, (a, b) => gapOf(scene, step, a, b)))).toEqual([]);
    });
    it(`${scene} second：配任何主旋律都和原句不同`, () => {
      const same: string[] = [];
      for (const m of LIB[scene].melody) for (const s of LIB[scene].second) {
        const c = { ...choice(scene), melody: m, second: s }, a = M.notesOf(basic(c, 'B', 'A'), 'melody'), b = M.notesOf(basic(c, 'B', 'B'), 'melody');
        if (M.far(a.map((n) => `${n.t}:${n.p}`), b.map((n) => `${n.t}:${n.p}`)) < 0.5) same.push(`${m.id} + ${s.id}`);
      }
      expect(same).toEqual([]);
    });
  }
});

describe('直拍與搖擺', () => {
  const near = (t: number, x: number) => Math.abs((((t % BEAT) + BEAT) % BEAT) - x) <= 6;
  /** Triplet melodies sit on thirds of a beat in either feel, on purpose. */
  const trip = (c: Choice) => c.melody!.idea.includes(':t');
  const scan = (c: Choice, s: ReturnType<typeof wholeSong>[number], where: string): string[] => {
    const out = new Set<string>(), say = (t: number, who: string, tune: boolean) => {
      if (c.comp.feel === 'swing' && near(t, 480)) out.add(`${where} ${who}：搖擺裡出現平均八分`);
      if (c.comp.feel === 'straight' && (near(t, 640) || near(t, 320)) && !(tune && trip(c))) out.add(`${where} ${who}：直拍裡出現長短拍`);
    };
    for (const p of s.parts) for (const n of p.notes) say(n.t, p.lane, p.lane === 'lead' || p.lane === 'second');
    for (const h of s.drums) say(h.t, h.s, false);
    return [...out];
  };
  for (const scene of SCENES) {
    it(`${scene}：每個伴奏配每個合用節奏，七段都用同一種拍子`, () => {
      const bad = new Set<string>();
      for (const [k, comp] of LIB[scene].comp.entries()) LIB[scene].rhythm.filter((r) => r.feel === comp.feel).forEach((rhythm, i) => {
        const c = { ...choice(scene, { melody: (i + k) % LIB[scene].melody.length, second: (i * 2) % 9, form: (i * 4) % 9 }, comp), rhythm };
        firstSeven(c).forEach((s, n) => scan(c, s, `${comp.id} ${rhythm.id} ${c.form!.id} 第 ${n + 1} 段`).forEach((x) => bad.add(x)));
      });
      expect([...bad]).toEqual([]);
    });
    it.each(LIB[scene].ending.map((e) => e.id))('%s：結尾用同一種拍子', (id) => {
      const bad = new Set<string>();
      for (const comp of LIB[scene].comp) { const c = { ...choice(scene, {}, comp), ending: LIB[scene].ending.find((e) => e.id === id)! }; scan(c, ending(c, c.ending), comp.id).forEach((x) => bad.add(x)); }
      expect([...bad]).toEqual([]);
    });
  }
  it('搖擺素材真的有長短拍', () => {
    for (const r of cardsOf('bistro', 'rhythm', 'swing')) { const hs = soundOf('bistro', 'rhythm', r.id).music[0]; expect([...hs.drums.map((h) => h.t), ...hs.parts.flatMap((p) => p.notes.map((n) => n.t))].some((t) => near(t, 640)), r.id).toBe(true); }
    for (const c of LIB.bistro.comp.filter((x) => x.feel === 'swing')) expect(basic(choice('bistro', {}, c), 'A', 'A').parts.flatMap((p) => p.notes).some((n) => near(n.t, 640)), c.id).toBe(true);
  });
  it('直拍節奏在試聽室裡配直拍伴奏', () => {
    expect(LIB.bistro.comp.find((c) => c.id === STRAIGHT_COMP)!.feel).toBe('straight');
    for (const r of cardsOf('bistro', 'rhythm', 'straight')) for (const s of soundOf('bistro', 'rhythm', r.id).music) for (const n of [...s.drums, ...s.parts.flatMap((p) => p.notes)]) expect(near(n.t, 640), `${r.id} ${n.t}`).toBe(false);
  });
});

describe('兩小節花樣的相位', () => {
  it('鼓：三十二小節裡，單數小節都是第一小節的型，雙數小節都是第二小節的型', () => {
    const bad = new Set<string>();
    for (const scene of SCENES) for (const r of LIB[scene].rhythm) {
      const comp = LIB[scene].comp.find((c) => c.feel === r.feel)!, one = (use: 'full' | 'light' | 'top' | 'kick') => playDrums(r, use, 2);
      LIB[scene].form.forEach((form, i) => {
        const c: Choice = { ...choice(scene, { ending: i }, comp), rhythm: r, form };
        wholeSong(c).forEach((s, k) => {
          const use = k < 7 ? form.secs[k].drums : null; if (use === '-') return;
          const until = k < 7 ? 4 * BAR - (form.secs[k].fill ?? 0) * BEAT : 0;
          // sections: exactly the pattern, by absolute bar; the ending: nothing that the pattern would not play in that bar
          if (use) for (let b = 0; b < 4; b++) {
            const from = b * BAR, own = (b % 2) * BAR, say = (hs: H[], off: number) => hs.filter((h) => h.s !== 'crash' && h.t >= off && h.t < off + BAR && h.t - off + from < until).map((h) => `${h.s}@${h.t - off}`).sort().join();
            if (say(one(use), own) !== say(s.drums, from)) bad.add(`${r.id} ${form.id} 第 ${k + 1} 段第 ${b + 1} 小節`);
          }
        });
      });
    }
    expect([...bad]).toEqual([]);
  });
  it('結尾開頭兩小節的鼓也接著同一個相位', () => {
    const bad = new Set<string>();
    for (const scene of SCENES) for (const r of LIB[scene].rhythm.filter((x) => x.bars === 2)) for (const e of LIB[scene].ending) {
      const c: Choice = { ...choice(scene, {}, LIB[scene].comp.find((x) => x.feel === r.feel)!), rhythm: r, ending: e }, may = new Set([...playDrums(r, 'full'), ...playDrums(r, 'light')].map((h) => `${h.s}${h.t}`));
      const own = new Set(ending({ ...c, rhythm: { ...r, steps: {} } }, e).drums.map((h) => `${h.s}${h.t}`));
      for (const h of ending(c, e).drums) if (h.t < 2 * BAR && !may.has(`${h.s}${h.t}`) && !own.has(`${h.s}${h.t}`)) bad.add(`${r.id} ${e.id} ${h.s}@${h.t}`);
    }
    expect([...bad]).toEqual([]);
  });
  it('伴奏與低音的花樣是一、二或四小節，四小節段落裡不會錯開', () => {
    for (const scene of SCENES) for (const c of LIB[scene].comp) for (const t of [...c.layers, c.bass].flatMap((l) => [l.play, l.soft ?? '1:1:R'])) {
      if (t === '-') continue;
      const n = t.split('|').length; expect([1, 2, 4], c.id).toContain(n);
      const ev = pattern(t); for (let b = n; b < 4; b++) expect(ev.filter((e) => Math.floor(e.b / 4) === b).map((e) => e.b - b * 4), c.id).toEqual(ev.filter((e) => Math.floor(e.b / 4) === b % n).map((e) => e.b - (b % n) * 4));
    }
    for (const scene of SCENES) for (const r of LIB[scene].rhythm) for (const s of Object.values(r.steps)) expect(s!.replace(/[ |]/g, '').length, r.id).toBe(16 * r.bars);
  });
  it('試聽剪接的片段從單數小節或保持原相位的位置接起', () => {
    // second = bar 4 then bars 1–4; endings = bars 3–4 then 1–4; arrangements = bars 1–2 of four sections
    for (const scene of SCENES) {
      expect(soundOf(scene, 'second', LIB[scene].second[0].id).music.map(M.barsIn)).toEqual([1, 4]);
      expect(soundOf(scene, 'ending', LIB[scene].ending[0].id).music.map(M.barsIn)).toEqual([2, 4]);
      for (const f of LIB[scene].form) for (const s of soundOf(scene, 'form', f.id).music) expect(M.barsIn(s)).toBe(2);
    }
  });
});

describe('整首', () => {
  for (const scene of SCENES) {
    it(`${scene}：九種結尾都讓前七段一個位元組都不變`, () => {
      for (const form of LIB[scene].form) {
        const songs = LIB[scene].ending.map((e) => wholeSong({ ...choice(scene), form, ending: e }));
        const seven = songs.map((s) => JSON.stringify(s.slice(0, 7)));
        expect(new Set(seven).size, form.id).toBe(1);
        expect(seven[0]).toBe(JSON.stringify(firstSeven({ ...choice(scene), form })));
        expect(new Set(songs.map((s) => JSON.stringify(M.events(s[7])))).size, form.id).toBe(songs.length);
      }
    });
    it.each(LIB[scene].form.map((f) => f.id))('%s：不是同一段重複八次，有減有滿，主題會回來', (id) => {
      const form = LIB[scene].form.find((f) => f.id === id)!, s = wholeSong({ ...choice(scene), form }), kinds = new Set(s.map((x) => M.events(x).join())), size = s.slice(0, 7).map(M.amount);
      expect(s).toHaveLength(8);
      for (const x of s) expect(M.barsIn(x)).toBe(4);
      expect(kinds.size, '不同段落數').toBeGreaterThanOrEqual(6);
      for (let i = 1; i < 8; i++) expect(M.events(s[i]).join() === M.events(s[i - 1]).join(), `第 ${i}、${i + 1} 段相同`).toBe(false);
      expect(Math.max(...size) / Math.max(1, Math.min(...size)), '最滿與最疏的比').toBeGreaterThan(1.5);
      const theme = form.secs.map((d, i) => (d.on === 'A' && ['A', 'A2'].includes(d.lead) ? i : -1)).filter((i) => i >= 0);
      expect(theme.length, '主題出現次數').toBeGreaterThanOrEqual(2);
      expect(form.secs.some((d) => ['B', 'B2'].includes(d.lead)), '有第二段旋律').toBe(true);
      expect(new Set(form.secs.map((d) => `${d.chords}${d.bass}${d.drums}`)).size, '編制種類').toBeGreaterThanOrEqual(3);
    });
    it(`${scene}：同樣的選擇每次得到同樣的音，音都落在段落裡`, () => {
      for (let i = 0; i < Math.max(LIB[scene].comp.length, LIB[scene].melody.length); i++) {
        const c = choice(scene, { comp: i % LIB[scene].comp.length, rhythm: i, melody: (i + 3) % LIB[scene].melody.length, second: (i * 2) % 9, form: (i * 4) % 9, ending: (i * 5) % 9 }), s = wholeSong(c);
        expect(JSON.stringify(s)).toBe(JSON.stringify(wholeSong(structuredClone(c))));
        for (const x of s) { for (const p of x.parts) for (const n of p.notes) { expect(n.t, `${p.lane}`).toBeGreaterThanOrEqual(0); expect(n.d).toBeGreaterThan(0); expect(n.t + n.d).toBeLessThanOrEqual(4 * BAR + 1); } for (const h of x.drums) expect(h.t).toBeLessThan(4 * BAR); }
      }
    });
    it(`${scene}：試聽室的聲音可以重複得到，整首是三十二小節`, () => {
      for (const step of STEPS) { const id = mats(scene, step)[0].id; expect(soundOf(scene, step, id)).toEqual(soundOf(scene, step, id)); }
      for (const f of LIB[scene].form) expect(wholeOf(scene, 'form', f.id).music.reduce((m, s) => m + M.barsIn(s), 0)).toBe(32);
    });
  }
  it('大鼓在每一種節奏裡都有出聲（低音要有東西可以咬住）', () => {
    for (const scene of SCENES) for (const r of LIB[scene].rhythm) expect(playDrums(r, 'full').some((h) => isKick(h.s)), r.id).toBe(true);
  });
});

describe('試聽室的交換檔', () => {
  for (const scene of SCENES) for (const step of STEPS) it(`${scene} ${step}：每張都通過接收格式的檢查，音符數與試聽相同`, () => {
    for (const { id } of mats(scene, step)) {
      const f = exchangeOf(scene, step, id), heard = soundOf(scene, step, id).music;
      if (step === 'rhythm') { const r = parseWrf(f.text); expect(r.ok, id).toBe(true); if (r.ok) { expect(r.doc.hits.length).toBe(heard[0].drums.length); expect(r.doc.lengthTicks).toBe(4 * BAR); } continue; }
      if (step === 'form' || step === 'ending') {
        const r = readBackup(f.text), want = wholeOf(scene, step, id).music; expect(r.errors, id).toEqual([]);
        expect(r.song!.sections).toHaveLength(8); expect(r.song!.sections.reduce((m, s) => m + s.lengthTicks, 0)).toBe(32 * BAR);
        expect(want.some((s) => s.drums.length > 0)).toBe(true); expect(r.song!.lanes.some((l) => l.role === 'drums')).toBe(true); continue;
      }
      const r = parseWild(f.text); expect(r.errors, id).toEqual([]);
      const want = step === 'comp' ? heard.flatMap((s) => s.parts.flatMap((p) => p.notes)).length : heard.at(-1)!.parts.filter((p) => p.lane === 'lead').flatMap((p) => p.notes).length;
      expect(r.project!.notes.length, id).toBe(want); expect(r.project!.lengthTicks).toBe((step === 'comp' ? 8 : 4) * BAR);
    }
  });
});
