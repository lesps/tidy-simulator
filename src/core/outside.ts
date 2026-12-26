/**
 * What the game takes from the world outside it: chance for a new run's seed, and the real clock for how
 * fast a finger flicks. The tests put fixed ones in their place (`test/setup.ts`), so they always play
 * the same rooms at the same speed, and a pass on a pull request holds on main.
 */
export const outside = {
  seed: (): string => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
  /** Seconds. */
  clock: (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000,
};
