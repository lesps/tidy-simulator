/// <reference lib="webworker" />
// Builds a big stop off the page's thread, so the screen keeps moving while it's made.
import { buildBigStop, type BigStopAsk } from './BigStop';

self.onmessage = (e: MessageEvent<BigStopAsk>) => {
  const { seed, profile, art, shape } = e.data;
  try {
    self.postMessage({ stop: buildBigStop(seed, profile, (k) => art[k] ?? {}, shape) });
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
