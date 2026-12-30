import { hkdfSync } from 'node:crypto'

/**
 * Makes separate keys from one token
 * @class
 */
export class TokenKeys {
  /**
   * Bytes in a key
   */
  private static readonly size: number = 32

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Opens the page
   * @param token the token
   */
  public static page(token: string): string {
    return TokenKeys.derive(token, 'page')
  }

  /**
   * Lets processes in
   * @param token the token
   */
  public static agents(token: string): string {
    return TokenKeys.derive(token, 'agents')
  }

  /**
   * Makes a key
   * @param token the token
   * @param use what it's for
   */
  private static derive(token: string, use: string): string {
    const label = `netify inspector ${use}`
    const key = hkdfSync('sha256', token, '', label, TokenKeys.size)
    return Buffer.from(key).toString('hex')
  }
}
