/**
 * Answers the browser with the headers every answer needs
 * @class
 */
export class PageReply {
  /**
   * What the page may load
   */
  private static readonly policy: string =
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

  /**
   * Headers on every answer
   */
  private static readonly headers: Readonly<Record<string, string>> = {
    'content-security-policy': PageReply.policy,
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
  }

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * A file of the page
   * @param content what's in it
   * @param type its media type
   */
  public static file(content: Uint8Array<ArrayBuffer>, type: string): Response {
    return PageReply.of(content, 200, { 'content-type': type })
  }

  /**
   * Sends the browser to the page with a cookie
   * @param cookie the cookie
   */
  public static admission(cookie: string): Response {
    return PageReply.of(null, 303, { location: '/', 'set-cookie': cookie })
  }

  /**
   * Turns a stranger away
   */
  public static refusal(): Response {
    return PageReply.of('Not allowed', 403)
  }

  /**
   * There's no such file
   */
  public static missing(): Response {
    return PageReply.of('Not found', 404)
  }

  /**
   * Asks for a read
   */
  public static readOnly(): Response {
    return PageReply.of('Method is not allowed', 405, { allow: 'GET, HEAD' })
  }

  /**
   * Asks for a WebSocket
   */
  public static upgrade(): Response {
    return PageReply.of('Upgrade needed', 426)
  }

  /**
   * There's no room for another page
   */
  public static full(): Response {
    return PageReply.of('Too many pages are open', 503)
  }

  /**
   * Puts an answer together
   * @param body what it says, or null
   * @param status its status
   * @param headers headers of its own
   */
  private static of(
    body: Uint8Array<ArrayBuffer> | string | null,
    status: number,
    headers: Readonly<Record<string, string>> = {},
  ): Response {
    return new Response(body, {
      status,
      headers: { ...PageReply.headers, ...headers },
    })
  }
}
