import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Something others have to know, kept as a hash
 * @class
 */
export class Secret {
  /**
   * Hash of it
   */
  private readonly hash: Buffer

  /**
   * @param text what others have to know
   */
  public constructor(text: string) {
    this.hash = Secret.digest(text)
  }

  /**
   * Whether someone knows it
   * @param guess what they said
   */
  public matches(guess: string): boolean {
    return timingSafeEqual(Secret.digest(guess), this.hash)
  }

  /**
   * Hashes a text
   * @param text the text
   */
  private static digest(text: string): Buffer {
    return createHash('sha256').update(text).digest()
  }
}
