/**
 * Something that happened to a process or player
 */
export type Happening = {
  /**
   * Tells them apart
   */
  readonly key: string

  /**
   * When, in ms since 1970
   */
  readonly at: number

  /**
   * Who it happened to
   */
  readonly who: string

  /**
   * What happened
   */
  readonly what: string
}
