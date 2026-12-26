import * as fc from 'fast-check';
import { beforeEach } from 'vitest';
import { outside } from '../src/core/outside';

/** Every test plays the same rooms and cases on every machine. `ROOMS=2 npm test` plays another set, to look for rare ones. */
const set = process.env.ROOMS ?? '1';
let runs = 0;
beforeEach(() => {
  runs = 0;
});
outside.seed = () => `test-${set}-${runs++}`;
/** The finger's clock stands still: a drag is a drag, however slow the machine. */
outside.clock = () => 1;
/** The property tests draw the same cases too, others for another set or a deep run. */
fc.configureGlobal({ seed: Number(set) + (process.env.PROP_RUNS ? 1000 : 0) });
