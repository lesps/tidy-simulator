export class Room {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly kinds: readonly string[],
    readonly levelCount = 12,
    /** Stars needed in this room to open the next one. */
    readonly starsToPass = 24,
  ) {}

  get maxStars(): number {
    return this.levelCount * 3;
  }
}
