import type { Project } from './types';

/**
 * Snapshot history. Projects are immutable, so each entry is just a reference;
 * undo/redo never recompiles or re-samples anything.
 */
export class History {
  private past: Array<{ p: Project; label: string }> = [];
  private future: Array<{ p: Project; label: string }> = [];
  constructor(private limit = 200) {}

  push(prev: Project, label: string): void {
    this.past.push({ p: prev, label });
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current: Project): Project | null {
    const e = this.past.pop();
    if (!e) return null;
    this.future.push({ p: current, label: e.label });
    return e.p;
  }

  redo(current: Project): Project | null {
    const e = this.future.pop();
    if (!e) return null;
    this.past.push({ p: current, label: e.label });
    return e.p;
  }

  clear(): void { this.past = []; this.future = []; }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
  get undoLabel(): string | undefined { return this.past[this.past.length - 1]?.label; }
  get redoLabel(): string | undefined { return this.future[this.future.length - 1]?.label; }
}
