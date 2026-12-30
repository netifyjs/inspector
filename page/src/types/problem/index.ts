import type { PlacedConnection } from '../connection/index.ts'
import type { PageName } from '../page/index.ts'
import type { Place } from '../place/index.ts'

/**
 * Something worth looking at
 */
export type Problem = {
  /**
   * Tells problems apart
   */
  readonly key: string

  /**
   * What's going on
   */
  readonly title: string

  /**
   * What it means, or what to try
   */
  readonly detail: string

  /**
   * Page that shows it
   */
  readonly page: PageName

  /**
   * Packet class to open, or null
   */
  readonly packet: string | null

  /**
   * World to show, or null
   */
  readonly place: Place | null

  /**
   * Connection to pick, or null
   */
  readonly connection: PlacedConnection | null
}

/**
 * A problem that stopped
 */
export type PassedProblem = {
  /**
   * What it was
   */
  readonly problem: Problem

  /**
   * When it was last seen
   */
  readonly at: number
}
