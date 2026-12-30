import type { Session } from '@netifyjs/protocol'

import type { Lens } from '../base/index.ts'

/**
 * Lends out one probe for each target and picked player
 * @class
 */
export class LensPool<T extends object, L extends Lens<T>> {
  /**
   * Makes a new one
   */
  private readonly build: (target: T, session: Session | null) => L

  /**
   * Those in use
   */
  private readonly lenses: Set<L>

  /**
   * @param build makes a new one
   */
  public constructor(build: (target: T, session: Session | null) => L) {
    this.build = build
    this.lenses = new Set<L>()
  }

  /**
   * Lends one out
   * @param target what to look at
   * @param session player to narrow it down to, or null
   */
  public take(target: T, session: Session | null): L {
    const lens = this.find(target, session) ?? this.build(target, session)
    this.lenses.add(lens)
    lens.readers += 1
    return lens
  }

  /**
   * Takes one back
   * @param lens the one
   */
  public give(lens: L): void {
    lens.readers -= 1
    if (lens.readers > 0) return

    lens.end()
    this.lenses.delete(lens)
  }

  /**
   * Swaps one for another player
   * @param lens the one to swap
   * @param session the player, or null
   */
  public swap(lens: L, session: Session | null): L {
    if (lens.session === session) return lens

    const { target } = lens
    if (lens.readers === 1 && this.find(target, session) === null) {
      lens.pick(session)
      return lens
    }

    const next = this.take(target, session)
    this.give(lens)
    return next
  }

  /**
   * One that's in use already, or null
   * @param target what it looks at
   * @param session player it's narrowed down to, or null
   */
  private find(target: T, session: Session | null): L | null {
    for (const lens of this.lenses) {
      if (lens.target === target && lens.session === session) return lens
    }

    return null
  }
}
