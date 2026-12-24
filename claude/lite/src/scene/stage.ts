/** What the drawing code may know. Everything that moves to the music comes from here; scenes never read audio. */
import type { SceneId } from '../music/types';

/** cat = chords, bear = bass, tanuki = drums, heron = first melody, frog = second melody */
export type Actor = 'cat' | 'bear' | 'tanuki' | 'heron' | 'frog';
export const ACTORS: Actor[] = ['cat', 'bear', 'tanuki', 'heron', 'frog'];
export interface Pulse {
  /** 1 at the moment a note starts, falling to 0 in about a beat. */
  hit: number;
  /** 1 while a note is being held, eased. */
  hold: number;
  /** 0 = lowest note this player uses, 1 = highest; eased between notes. */
  pitch: number;
  /** Notes so far; its parity alternates hands / sticks / feet. */
  count: number;
}
export interface Stage {
  /** Seconds, always advancing (slow drift when nothing plays). Never use Date or Math.random in drawing code. */
  time: number;
  /** Beats since the start of the music, or null when nothing plays. */
  beat: number | null;
  /** 0 off stage → 1 in place. Entrances are drawn from it: prepare → move → settle. */
  on: Record<Actor, number>;
  pulse: Record<Actor, Pulse>;
  drums: { kick: number; snare: number; hat: number };
  /** 0 → 1 through the whole piece: light, sky and crowd change with it. 0.35 while choosing cards. */
  progress: number;
  /** 0 → 1 during the ending: lamps down, bow, last light. */
  bow: number;
  /** Listeners / fireflies / lit windows: 0 → 1, grows as steps are completed. */
  crowd: number;
  /** Reduced motion: no drift, no sway, no camera; hits show as small colour or line changes only. */
  still: boolean;
}
/** Pixels at the top and bottom hidden under the interface. Keep every important thing between them. */
export interface Frame { w: number; h: number; top: number; bottom: number }
export type DrawScene = (g: CanvasRenderingContext2D, f: Frame, s: Stage) => void;
export interface PlayerPose { x: number; /** ground line under the feet or seat */ y: number; /** full height in px */ size: number; flip?: boolean }
export type DrawPlayer = (g: CanvasRenderingContext2D, who: Actor, scene: SceneId, at: PlayerPose, s: Stage) => void;
export const restStage = (o: Partial<Stage> = {}): Stage => {
  const p = (): Pulse => ({ hit: 0, hold: 0, pitch: 0.5, count: 0 });
  return { time: 0, beat: null, on: { cat: 1, bear: 1, tanuki: 1, heron: 1, frog: 1 }, pulse: { cat: p(), bear: p(), tanuki: p(), heron: p(), frog: p() }, drums: { kick: 0, snare: 0, hat: 0 }, progress: 0.35, bow: 0, crowd: 0.6, still: false, ...o };
};
