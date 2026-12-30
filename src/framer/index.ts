/**
 * Cuts bytes from a socket into lines
 * @class
 */
export class LineFramer {
  /**
   * Byte at the end of a line
   */
  private static readonly end: number = 10

  /**
   * Bytes a line may have
   */
  private readonly most: number

  /**
   * Start of a line that isn't finished
   */
  private store: Buffer

  /**
   * Bytes of it in use
   */
  private length: number

  /**
   * @param most bytes a line may have
   */
  public constructor(most: number) {
    this.most = most
    this.store = Buffer.alloc(0)
    this.length = 0
  }

  /**
   * Finished lines, or null after one that's too long
   * @param bytes what came in
   */
  public push(bytes: Buffer): readonly string[] | null {
    const lines: string[] = []
    let from = 0
    let to = bytes.indexOf(LineFramer.end)
    while (to !== -1) {
      if (!this.keep(bytes.subarray(from, to))) return null

      lines.push(this.store.toString('utf8', 0, this.length))
      this.length = 0
      from = to + 1
      to = bytes.indexOf(LineFramer.end, from)
    }

    return this.keep(bytes.subarray(from)) ? lines : null
  }

  /**
   * Adds to the unfinished line, false if it gets too long
   * @param bytes more of it
   */
  private keep(bytes: Buffer): boolean {
    const length = this.length + bytes.length
    if (length > this.most) return false

    if (length > this.store.length) {
      const store = Buffer.alloc(Math.max(length, this.store.length * 2))
      this.store.copy(store, 0, 0, this.length)
      this.store = store
    }

    bytes.copy(this.store, this.length)
    this.length = length
    return true
  }
}
