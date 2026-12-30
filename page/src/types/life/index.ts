import type { InspectedSample } from '../../../../src/report/index.ts'

/**
 * Life of a process as the page knows it
 */
export type Life = {
  /**
   * What it's called
   */
  readonly name: string

  /**
   * When it stopped, or null
   */
  readonly stopped: number | null

  /**
   * Its samples, oldest first
   */
  readonly samples: readonly InspectedSample[]
}

/**
 * Every process together over a stretch of time
 */
export type Stretch = {
  /**
   * When it starts
   */
  readonly at: number

  /**
   * Processor use of the busiest process, or null if nothing ran
   */
  readonly load: number | null

  /**
   * Longest wait of an event loop
   */
  readonly delay: number | null

  /**
   * Memory of all processes
   */
  readonly memory: number | null

  /**
   * Open connections
   */
  readonly connections: number | null

  /**
   * Connections that ended
   */
  readonly closed: number

  /**
   * Errors and warnings
   */
  readonly errors: number
}
