import type { InspectedConnection } from '../../../../src/report/index.ts'

/**
 * A connection and the process it's in
 */
export type PlacedConnection = InspectedConnection & {
  /**
   * Number of the process
   */
  readonly process: number

  /**
   * What the process is called
   */
  readonly processName: string
}
