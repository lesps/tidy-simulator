import { Point } from '../render/Layout';

/** One full-screen state of the app. The App forwards input and frames to the current one. */
export interface Screen {
  update(now: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
  pointerDown(p: Point): void;
  pointerMove(p: Point): void;
  pointerUp(p: Point): void;
}
