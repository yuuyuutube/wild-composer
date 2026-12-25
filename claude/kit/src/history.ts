/** Undo / redo over immutable values. Dragging: hold() once, then set() many times = one step. */
export class History<T> {
  private back: Array<{ v: T; label: string }> = []; private fwd: Array<{ v: T; label: string }> = []; private held: { v: T; label: string } | null = null;
  constructor(public now: T, private max = 120) {}
  hold(label: string) { this.held ??= { v: this.now, label }; }
  /** Ends a drag. */
  drop() { const h = this.held; this.held = null; if (h && h.v !== this.now) { this.back.push(h); this.fwd = []; if (this.back.length > this.max) this.back.shift(); } }
  set(v: T, label: string) { if (v === this.now) return; if (!this.held) { this.back.push({ v: this.now, label }); if (this.back.length > this.max) this.back.shift(); this.fwd = []; } this.now = v; }
  undo(): string | null { this.drop(); const x = this.back.pop(); if (!x) return null; this.fwd.push({ v: this.now, label: x.label }); this.now = x.v; return x.label; }
  redo(): string | null { const x = this.fwd.pop(); if (!x) return null; this.back.push({ v: this.now, label: x.label }); this.now = x.v; return x.label; }
  get canUndo() { return this.back.length > 0 || (!!this.held && this.held.v !== this.now); } get canRedo() { return this.fwd.length > 0; }
  reset(v: T) { this.now = v; this.back = []; this.fwd = []; this.held = null; }
}
