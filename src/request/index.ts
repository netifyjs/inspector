import type { ConnectionColumn, InspectorRequest } from '../report/index.ts'

/**
 * Reads what a page asks for
 * @class
 */
export class RequestReader {
  /**
   * Most characters in a search
   */
  private static readonly longest: number = 200

  /**
   * What connections can be sorted by
   */
  private static readonly columns: ReadonlySet<unknown> =
    new Set<ConnectionColumn>([
      'name',
      'server',
      'world',
      'rtt',
      'waiting',
      'received',
      'sent',
      'traffic',
    ])

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * A request from its text, or null
   * @param text what the page sent
   */
  public static read(text: string): InspectorRequest | null {
    let value: unknown
    try {
      value = JSON.parse(text)
    } catch {
      return null
    }

    return RequestReader.fits(value) ? value : null
  }

  /**
   * Whether it's a request
   * @param value what the page sent
   */
  private static fits(value: unknown): value is InspectorRequest {
    if (typeof value !== 'object' || value === null) return false
    if (!('world' in value && 'connection' in value)) return false
    if (!('entity' in value && 'packet' in value)) return false
    if (!('process' in value && 'token' in value)) return false
    if (!('search' in value && 'column' in value)) return false

    const { process, world, connection, token, entity, packet } = value
    const { search, column } = value
    return (
      (process === null || typeof process === 'number') &&
      (token === null || typeof token === 'string') &&
      (world === null || typeof world === 'string') &&
      (packet === null || typeof packet === 'string') &&
      (connection === null || typeof connection === 'number') &&
      (entity === null || typeof entity === 'number') &&
      typeof search === 'string' &&
      search.length <= RequestReader.longest &&
      RequestReader.columns.has(column)
    )
  }
}
