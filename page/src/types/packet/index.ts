/**
 * Picks out a packet class going one way
 */
export type PacketKey = {
  /**
   * Name of the class
   */
  readonly name: string

  /**
   * Whether the server receives or sends it
   */
  readonly direction: 'in' | 'out'
}
