import { Insets, Point } from '../render/Layout';

/** One full-screen state of the app. The App forwards input and frames to the current one. */
export interface Screen {
  update(now: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  pointerDown(p: Point): void;
  pointerMove(p: Point): void;
  pointerUp(p: Point): void;
  /** Lets go of every finger and gesture (the app was hidden, or a touch was lost). */
  resetGestures?(): void;
  /** Saves anything not yet saved; called when the app is hidden or closed. */
  persist?(): void;
  /** Called instead of an entrance when the screen opens over the last one: be whole from the first frame. */
  arrive?(): void;
  /** Something is open on it, or under a finger, that a reload would close. */
  readonly busy?: boolean;
  /**
   * A play screen uses the whole FRAME_H frame and draws its room out past it to the screen's edges
   * (`bleed`, set by the App); any other screen is laid out at 640 in the frame's middle.
   */
  readonly tall?: boolean;
  bleed?: Insets;
  /** What the phone paints behind its status bar while this screen shows, when not the page's colour. */
  readonly barColor?: string;
}
