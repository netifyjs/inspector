/**
 * Joins lists of the latest things into one long one
 * @class
 */
export class Tape {
  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * How many of the latest things weren't there last time
   * @param before what there was, newest first
   * @param after what there is, newest first
   * @param isSame whether two of them are the same one
   */
  public static fresh<T>(
    before: readonly T[],
    after: readonly T[],
    isSame: (left: T, right: T) => boolean,
  ): number {
    for (let count = 0; count < after.length; count++) {
      const overlap = after.slice(count)
      const isKnown = overlap.every((one: T, index: number): boolean => {
        const other = before[index]
        return other === undefined
          ? index >= before.length && before.length > 0
          : isSame(one, other)
      })

      if (isKnown) return count
    }

    return after.length
  }
}
