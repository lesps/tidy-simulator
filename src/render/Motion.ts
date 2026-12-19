/**
 * Respects the system's "reduce motion" setting and gives a light buzz where phones allow it
 * (Android; Safari on iPhone has no vibration for web apps). Every effect stays short so the
 * game never waits on an animation.
 */
export const Motion = {
  get reduced(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  /** A tiny vibration, only when sound is on, so muting the game quiets it all. */
  buzz(ms: number, enabled: boolean): void {
    if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(ms);
    } catch {
      /* some browsers refuse without a recent tap */
    }
  },
};

/** Ease out with a little overshoot, for things that pop into place. */
export const easeBack = (t: number): number => {
  const c = 1.7;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};
