/**
 * Writes bytes out for people
 * @class
 */
export class Excerpt {
  /**
   * Characters that don't show up as text
   */
  private static readonly control: RegExp = /[^\P{Cc}\t\r\n]/u

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Bytes as text, or null if they aren't any
   * @param bytes the bytes, which may stop halfway through a character
   */
  public static text(bytes: Uint8Array): string | null {
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes, {
        stream: true,
      })
    } catch {
      return null
    }

    return Excerpt.control.test(text) ? null : text
  }

  /**
   * Bytes in hexadecimal
   * @param bytes the bytes
   */
  public static hex(bytes: Uint8Array): string {
    return Array.from(bytes, (byte: number): string =>
      byte.toString(16).padStart(2, '0'),
    ).join(' ')
  }
}
