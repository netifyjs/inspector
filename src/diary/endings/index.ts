import {
  type ClosedConnection,
  type ConnectionFault,
  type ConnectionSource,
  ListenerProbe,
} from '@netifyjs/netify'

import type { ConnectionBook } from '../../connections/book/index.ts'
import type { InspectedEnding } from '../../report/index.ts'
import { StackReader } from '../stack/index.ts'

/**
 * An error and when it was thrown
 */
type Trouble = {
  /**
   * When it was thrown
   */
  readonly at: number

  /**
   * What it says
   */
  readonly message: string
}

/**
 * How a connection started
 */
type Birth = {
  /**
   * When it opened
   */
  readonly at: number

  /**
   * Port of the other end, or 0
   */
  readonly port: number
}

/**
 * Finds out why connections end
 * @class
 */
export class EndingReader {
  /**
   * Milliseconds an error counts as the reason for
   */
  private static readonly recent: number = 250

  /**
   * WebSocket close code of a connection that dropped
   */
  private static readonly dropped: number = 1006

  /**
   * What each cause means on its own
   */
  private static readonly words: Readonly<
    Record<ClosedConnection['cause'], string>
  > = {
    peer: 'They left',
    reset: 'Connection was lost',
    server: 'Your code closed it',
    failure: 'Sending failed',
    timeout: 'Went quiet',
    resends: 'Stopped answering',
  }

  /**
   * Names the connections
   */
  private readonly book: ConnectionBook

  /**
   * How each one started
   */
  private readonly births: WeakMap<ConnectionSource, Birth>

  /**
   * Last error on each one
   */
  private readonly troubles: WeakMap<ConnectionSource, Trouble>

  /**
   * @param book names the connections
   */
  public constructor(book: ConnectionBook) {
    this.book = book
    this.births = new WeakMap<ConnectionSource, Birth>()
    this.troubles = new WeakMap<ConnectionSource, Trouble>()
  }

  /**
   * Notes that one opened
   * @param source the connection
   */
  public opened(source: ConnectionSource): void {
    const port = 'remotePort' in source ? source.remotePort : 0
    this.births.set(source, { at: performance.now(), port })
  }

  /**
   * Notes an error on one
   * @param fault the connection and its error
   */
  public failed({ source, error }: ConnectionFault): void {
    this.troubles.set(source, {
      at: performance.now(),
      message: error instanceof Error ? error.message : String(error),
    })
  }

  /**
   * Writes down how one ended, or null for one the server didn't take
   * @param closed the connection and who ended it
   */
  public read(closed: ClosedConnection): InspectedEnding | null {
    const { source, cause, code, trace } = closed
    const known = this.book.describe(source)
    if (known === null) return null

    const now = performance.now()
    const { at: born, port = 0 } = this.births.get(source) ?? {}
    const address = known.address.includes(`:${String(port)}`)
      ? known.address
      : ListenerProbe.join(known.address, port)

    const trouble = this.troubles.get(source)
    const isRecent =
      trouble !== undefined && now - trouble.at < EndingReader.recent

    const stack = StackReader.tidy(trace)
    return {
      ...known,
      address,
      name: known.name === known.address ? address : known.name,
      at: Date.now(),
      cause,
      code,
      reason: EndingReader.reason(closed, stack),
      error: isRecent ? trouble.message : null,
      place: StackReader.place(stack),
      stack: StackReader.shorten(stack),
      lasted: born === undefined ? null : Math.round(now - born),
    }
  }

  /**
   * Why one ended, in words
   * @param closed the connection and who ended it
   * @param stack stack of the code that did, or null
   */
  private static reason(
    { cause, code }: ClosedConnection,
    stack: string | null,
  ): string {
    if (cause === 'server' && StackReader.place(stack) === null) {
      return StackReader.reason(stack) ?? 'Netify closed it'
    }

    if (code === EndingReader.dropped) return EndingReader.words.reset

    const words = EndingReader.words[cause]
    return code === null || code === 1000 || code === 1005
      ? words
      : `${words} with code ${String(code)}`
  }
}
