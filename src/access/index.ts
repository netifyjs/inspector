import { randomBytes } from 'node:crypto'

import { Secret } from '../secret/index.ts'

/**
 * Decides who may open the page
 * @class
 */
export class InspectorAccess {
  /**
   * Shortest token that's allowed
   */
  private static readonly shortest: number = 16

  /**
   * Names this machine has for itself
   */
  private static readonly local: ReadonlySet<string> = new Set<string>([
    'localhost',
    '127.0.0.1',
    '[::1]',
    '::1',
  ])

  /**
   * The token, or null
   */
  private readonly secret: Secret | null

  /**
   * What the cookie says instead of the token
   */
  private readonly pass: string

  /**
   * @param token what visitors have to know, or null
   */
  private constructor(token: string | null) {
    this.secret = token === null ? null : new Secret(token)
    this.pass = randomBytes(32).toString('hex')
  }

  /**
   * Rules for a page
   * @param hostname interface it's on
   * @param token what visitors have to know, or null
   */
  public static of(hostname: string, token: string | null): InspectorAccess {
    const reason = InspectorAccess.refusal(hostname, token)
    if (reason !== null) throw new Error(reason)

    return new InspectorAccess(token)
  }

  /**
   * Whether a request may see anything
   * @param request the request
   * @param url where it's going
   */
  public allows(request: Request, url: URL): boolean {
    if (this.secret === null) return InspectorAccess.local.has(url.hostname)

    const cookies = request.headers.get('cookie') ?? ''
    const name = `${InspectorAccess.cookie(url)}=`
    return cookies
      .split(';')
      .map((cookie: string): string => cookie.trim())
      .some(
        (cookie: string): boolean =>
          cookie.startsWith(name) &&
          new Secret(this.pass).matches(cookie.slice(name.length)),
      )
  }

  /**
   * Whether a request comes from the page itself
   * @param request the request
   * @param url where it's going
   */
  public owns(request: Request, url: URL): boolean {
    const origin = request.headers.get('origin')
    return (
      origin !== null &&
      URL.canParse(origin) &&
      new URL(origin).host === url.host
    )
  }

  /**
   * Trades a token in the address for a cookie, or null
   * @param url where the request is going
   */
  public admit(url: URL): Response | null {
    const token = url.searchParams.get('token')
    if (token === null || this.secret === null) return null
    if (!this.secret.matches(token)) return null

    return new Response(null, {
      status: 303,
      headers: {
        location: '/',
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'set-cookie': `${InspectorAccess.cookie(url)}=${this.pass}; Path=/; HttpOnly; SameSite=Strict`,
      },
    })
  }

  /**
   * Cookie for a port
   * @param url where the page is
   */
  private static cookie(url: URL): string {
    return `inspector-${url.port}`
  }

  /**
   * What's wrong with the settings, or null
   * @param hostname interface it's on
   * @param token what visitors have to know, or null
   */
  private static refusal(
    hostname: string,
    token: string | null,
  ): string | null {
    if (token !== null) {
      return token.length < InspectorAccess.shortest
        ? 'Token is too short'
        : null
    }

    return InspectorAccess.local.has(hostname)
      ? null
      : 'Other machines need a token'
  }
}
