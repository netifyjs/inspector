import type { Session } from '@netifyjs/protocol'

/**
 * A probe that every page with the same picked player reads
 * @class
 */
export abstract class Lens<T extends object> {
  /**
   * What it looks at
   */
  public readonly target: T

  /**
   * Pages that read it
   */
  public readers: number

  /**
   * Player it's narrowed down to, or null
   */
  protected picked: Session | null

  /**
   * @param target what it looks at
   * @param session player to narrow it down to, or null
   */
  protected constructor(target: T, session: Session | null) {
    this.target = target
    this.readers = 0
    this.picked = session
  }

  /**
   * Player it's narrowed down to, or null
   */
  public get session(): Session | null {
    return this.picked
  }

  /**
   * Narrows it down to another player
   * @param session the player, or null
   */
  public pick(session: Session | null): void {
    this.picked = session
  }

  /**
   * Takes the probe out
   */
  public abstract end(): void
}
