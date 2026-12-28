import { JAR } from '../data/tree';

/** What a run pays in keepsakes, part by part. */
export interface Pay {
  /** One for each part of a Kitchen finished, whether or not the run was. */
  parts: number;
  /** The workload of each Kitchen finished. */
  workload: number;
  /** From the Cookie jar, for coins left at the end. */
  jar: number;
  total: number;
}

export function payFor(r: { parts: number; kitchens: number; workload: number; coins: number; jar: number }): Pay {
  const workload = r.kitchens * Math.max(0, r.workload);
  const jar = r.jar > 0 ? Math.min(JAR.most, Math.floor(r.coins / r.jar)) : 0;
  return { parts: r.parts, workload, jar, total: r.parts + workload + jar };
}
