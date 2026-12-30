/**
 * Things by number that it doesn't keep alive
 * @class
 */
export class LooseSet<T extends object> {
  /**
   * The things by number
   */
  private readonly references: Map<number, WeakRef<T>>

  /**
   * Number for the next one
   */
  private next: number

  /**
   * Starts with nothing
   */
  public constructor() {
    this.references = new Map<number, WeakRef<T>>()
    this.next = 1
  }

  /**
   * How many there are
   */
  public get size(): number {
    return this.references.size
  }

  /**
   * Those that are still around, with their numbers
   */
  public get entries(): readonly (readonly [number: number, thing: T])[] {
    const entries: [number, T][] = []
    for (const [number, reference] of this.references) {
      const thing = reference.deref()
      if (thing !== undefined) entries.push([number, thing])
    }

    return entries
  }

  /**
   * Adds one
   * @param thing the thing
   */
  public add(thing: T): void {
    this.references.set(this.next++, new WeakRef<T>(thing))
  }

  /**
   * Drops what went away or doesn't pass a check
   * @param check what it has to pass
   */
  public sweep(check: (thing: T) => boolean = (): boolean => true): void {
    for (const [number, reference] of this.references) {
      const thing = reference.deref()
      if (thing === undefined || !check(thing)) this.references.delete(number)
    }
  }
}
