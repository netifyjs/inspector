/**
 * A world and the process it's in
 */
export type Place = {
  /**
   * Number of the process
   */
  readonly process: number

  /**
   * Name of the world
   */
  readonly world: string
}

/**
 * A world with a name nothing else goes by
 */
export type NamedPlace = Place & {
  /**
   * The name
   */
  readonly label: string
}
