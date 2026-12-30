import { randomBytes } from 'node:crypto'

import { TokenKeys } from '../keys/index.ts'
import { PageReply } from '../reply/index.ts'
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
   * The token and the key in the printed address, or null
   */
  private readonly secrets: readonly Secret[] | null

  /**
   * What the cookie says instead of the token
   */
  private readonly pass: string

  /**
   * What the cookie has to say
   */
  private readonly stamp: Secret

  /**
   * @param token what visitors have to know, or null
   */
  private constructor(token: string | null) {
    this.secrets =
      token === null
        ? null
        : [new Secret(token), new Secret(TokenKeys.page(token))]

    this.pass = randomBytes(32).toString('hex')
    this.stamp = new Secret(this.pass)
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
    if (this.secrets === null) return InspectorAccess.local.has(url.hostname)

    const cookies = request.headers.get('cookie') ?? ''
    const name = `${InspectorAccess.cookie(url)}=`
    return cookies
      .split(';')
      .map((cookie: string): string => cookie.trim())
      .some(
        (cookie: string): boolean =>
          cookie.startsWith(name) &&
          this.stamp.matches(cookie.slice(name.length)),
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
   * @param request the request
   * @param url where it's going
   */
  public admit(request: Request, url: URL): Response | null {
    const token = url.searchParams.get('token')
    if (token === null || this.secrets === null) return null
    if (!this.secrets.some((one: Secret): boolean => one.matches(token))) {
      return null
    }

    const cookie = `${InspectorAccess.cookie(url)}=${this.pass}; Path=/; HttpOnly; SameSite=Strict`
    return PageReply.admission(
      InspectorAccess.isEncrypted(request, url) ? `${cookie}; Secure` : cookie,
    )
  }

  /**
   * Whether the browser came over HTTPS
   * @param request the request
   * @param url where it's going
   */
  private static isEncrypted(request: Request, url: URL): boolean {
    return (
      url.protocol === 'https:' ||
      request.headers.get('x-forwarded-proto') === 'https'
    )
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
