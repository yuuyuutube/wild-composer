/** What 06–08 share behind the screen: one place to subscribe, short messages, remembered settings, the band, and saving. */
import { useEffect, useState } from 'preact/hooks';
import type { Project } from '@core/domain/types';
import { Shelf } from '../idb';
import { Band } from '../play';

export interface Toast { id: number; text: string; kind: 'info' | 'warn' | 'error'; act?: { label: string; run: () => void } }
export interface CommonSettings { volume: number; muted: boolean; last?: string }
export class Base<S extends CommonSettings = CommonSettings> {
  readonly band = new Band();
  settings: S; toast: Toast | null = null; saved: 'saved' | 'saving' | 'error' | 'none' = 'none';
  private subs = new Set<() => void>(); private queued = false; private tt: ReturnType<typeof setTimeout> | undefined;
  constructor(private skey: string, def: S) {
    let s = def; try { s = { ...def, ...(JSON.parse(localStorage.getItem(skey) ?? '{}') as Partial<S>) }; } catch { /* first visit or private mode */ } this.settings = s;
    this.band.setLevel(s.volume, s.muted); this.band.on(() => this.emit());
  }
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  /** Many changes in one go draw once. */
  emit() { if (this.queued) return; this.queued = true; queueMicrotask(() => { this.queued = false; this.subs.forEach((f) => f()); }); }
  set(x: Partial<this>) { Object.assign(this, x); this.emit(); }
  setting(x: Partial<S>) { this.settings = { ...this.settings, ...x }; try { localStorage.setItem(this.skey, JSON.stringify(this.settings)); } catch { /* convenience only */ } if (x.volume !== undefined || x.muted !== undefined) this.band.setLevel(this.settings.volume, this.settings.muted); this.emit(); }
  say(text: string, kind: Toast['kind'] = 'info', act?: Toast['act']) { clearTimeout(this.tt); this.toast = { id: (this.toast?.id ?? 0) + 1, text, kind, ...(act ? { act } : {}) }; this.tt = setTimeout(() => { this.toast = null; this.emit(); }, act ? 7000 : kind === 'info' ? 3200 : 6000); this.emit(); }
  hush() { clearTimeout(this.tt); this.toast = null; this.emit(); }
}
/** Re-draws the component whenever the store speaks. */
export function useBase<T extends { subscribe(f: () => void): () => void }>(s: T): T { const [, n] = useState(0); useEffect(() => s.subscribe(() => n((x) => x + 1)), [s]); return s; }

/** Saved works of one tool: the full project in `own`, and an ordinary WMF next to it in `projects` for the other tools to read. */
export interface Row { key: string; title: string; updatedAt: number }
export class Works<P extends { id: string; title: string; updatedAt: number }> {
  readonly shelf: Shelf; private timer: ReturnType<typeof setTimeout> | undefined; private next: (() => Promise<void>) | null = null;
  /** Changes not on disk yet. A page that is closing may not get to finish an ordinary save, so they are also put aside in one synchronous step and picked up by the next `load`. */
  private pending: (() => { p: P; wmf: Project | null }) | null = null; private readonly aside: string;
  constructor(db: string, extra: string[] = [], version = 1) { this.shelf = new Shelf(db, version, ['projects', 'own', ...extra]); this.aside = `${db}:aside`; if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (this.pending) try { localStorage.setItem(this.aside, JSON.stringify({ ...this.pending(), at: Date.now() })); } catch { /* no room: the ordinary save is still on its way */ } }); }
  private forget() { try { localStorage.removeItem(this.aside); } catch { /* nothing was kept */ } }
  async save(p: P, wmf: Project | null) { await this.shelf.put('own', { key: p.id, title: p.title, updatedAt: p.updatedAt, own: p }); if (wmf) await this.shelf.put('projects', { key: p.id, title: p.title, updatedAt: p.updatedAt, project: wmf }); }
  /** Saves a moment after the last change. `state` is told how it went. */
  later(make: () => { p: P; wmf: Project | null }, state: (s: 'saved' | 'saving' | 'error', e?: Error) => void, ms = 500) { clearTimeout(this.timer); state('saving'); this.pending = make; this.next = async () => { this.next = null; try { const x = make(); await this.save(x.p, x.wmf); if (this.pending === make) { this.pending = null; this.forget(); } state('saved'); } catch (e) { state('error', e as Error); } }; this.timer = setTimeout(() => void this.next?.(), ms); }
  async flush() { clearTimeout(this.timer); await this.next?.(); }
  async list(): Promise<Row[]> { return (await this.shelf.all<Row>('own')).map((r) => ({ key: r.key, title: r.title, updatedAt: r.updatedAt })).sort((a, b) => b.updatedAt - a.updatedAt); }
  async load(key: string): Promise<P | null> {
    const own = (await this.shelf.get<{ own: P }>('own', key))?.own ?? null, x = this.kept(); if (x?.p?.id !== key) return own;
    // `at` is when the page closed: after an undo the work itself carries an older date than the saved one
    if (own && own.updatedAt > x.at) { this.forget(); return own; }
    try { await this.save(x.p, x.wmf); this.forget(); } catch { /* it stays aside for next time */ } return x.p;
  }
  private kept(): { p: P; wmf: Project | null; at: number } | null { try { return JSON.parse(localStorage.getItem(this.aside) ?? 'null') as { p: P; wmf: Project | null; at: number } | null; } catch { return null; } }
  async remove(key: string) { await this.shelf.del('own', key); await this.shelf.del('projects', key); }
}
