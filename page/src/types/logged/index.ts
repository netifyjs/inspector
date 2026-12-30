import type { Dated, InspectedLine } from '../../../../src/report/index.ts'

/**
 * Lines that say the same
 */
export type LoggedGroup = {
  /**
   * What they say without their numbers
   */
  readonly key: string

  /**
   * The newest one
   */
  readonly last: Dated<InspectedLine>

  /**
   * When the oldest was written
   */
  readonly since: number

  /**
   * How many there are
   */
  readonly count: number
}
