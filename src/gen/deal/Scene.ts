/**
 * A scene: something somebody was doing, told in four beats. Beat 0 is the calm version; each later beat
 * adds to it, so a messier version is the same moment further along, never a different one.
 * Only the dealer and the stager ever see a scene: once a room is staged there are only things.
 */
export type Thread = 'everyday' | 'breakfast' | 'groceries' | 'baking' | 'supper' | 'washing' | 'tea' | 'children' | 'party' | 'cat' | 'garden' | 'mail' | 'frozen';
export type Host = 'table' | 'worktop' | 'hob' | 'shelf' | 'lowshelf' | 'seat' | 'perch' | 'sill' | 'rack' | 'racktop' | 'freezer' | 'fridgetop' | 'floor';

export interface Part {
  kind: string;
  /** From the scene's middle: along the surface, and away from the viewer. */
  u: number;
  v: number;
  rot?: number;
  flip?: boolean;
  /** Its own name in the scene, for another part to sit in or on it. */
  as?: string;
  /** Sits in or on that part, this far up. */
  in?: string;
  up?: number;
  /** Packed in the scene's own bag, box or crate. */
  packed?: boolean;
  /** Fell off the front of what the scene is on: u along the edge, v how far out (always positive). */
  fell?: boolean;
  /** Takes a thing of this kind already lying close by, from an earlier scene, in place of a second one. */
  shares?: boolean;
  /** Any one of these instead, picked by the deal. */
  or?: string[];
}

export interface SceneSpec {
  id: string;
  thread: Thread | Thread[];
  on: Host[];
  /** When in its thread it happened, 0 to 1: later things lie on earlier ones. */
  when?: number;
  /** A bag, crate, box or basket it brings with it. */
  prop?: 'bag' | 'tote' | 'crate' | 'basket' | 'box';
  /** Floor scenes: the piece it happened next to. */
  by?: ('table' | 'counter' | 'chair' | 'rug' | 'dresser' | 'door' | 'cat' | 'rack' | 'fridge')[];
  beats: [Part[], Part[], Part[], Part[]];
}

export const BEATS = 4;

export class Scene {
  readonly id: string;
  readonly threads: Thread[];
  readonly when: number;
  constructor(readonly spec: SceneSpec) {
    this.id = spec.id;
    this.threads = Array.isArray(spec.thread) ? spec.thread : [spec.thread];
    this.when = spec.when ?? 0.5;
  }
  /** Everything there at a level of mess: that beat and every one before it. */
  at(level: number): (Part & { beat: number })[] {
    return this.spec.beats.slice(0, level + 1).flatMap((b, beat) => b.map((p) => ({ ...p, beat })));
  }
  fits(host: Host): boolean {
    return this.spec.on.includes(host);
  }
}

/** Short hand for writing scenes. */
export const p = (kind: string, u: number, v: number, o: Omit<Part, 'kind' | 'u' | 'v'> = {}): Part => ({ kind, u, v, ...o });
