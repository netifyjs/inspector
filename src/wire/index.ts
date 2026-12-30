import type { Socket } from 'node:net'

import { LineFramer } from '../framer/index.ts'

/**
 * Sends and reads messages over a socket, one JSON value a line
 * @class
 */
export class LineWire<In, Out> {
  /**
   * Bytes a slow reader may have waiting
   */
  private static readonly backlog: number = 4 * 1024 * 1024

  /**
   * Bytes a message may have
   */
  private static readonly largest: number = 16 * 1024 * 1024

  /**
   * The socket
   */
  private readonly socket: Socket

  /**
   * Cuts what comes in into lines
   */
  private readonly framer: LineFramer

  /**
   * Checks a message, or null for nonsense
   */
  private readonly check: (value: unknown) => In | null

  /**
   * Called with each message
   */
  private readonly hear: (message: In) => void

  /**
   * @param socket the socket
   * @param check checks a message, or null for nonsense
   * @param hear called with each message
   */
  public constructor(
    socket: Socket,
    check: (value: unknown) => In | null,
    hear: (message: In) => void,
  ) {
    this.socket = socket
    this.framer = new LineFramer(LineWire.largest)
    this.check = check
    this.hear = hear

    socket.setNoDelay(true)
    socket.on('error', (): void => {
      socket.destroy()
    })

    socket.on('data', (bytes: Buffer): void => {
      this.take(bytes)
    })
  }

  /**
   * Whether the reader is too far behind for more
   */
  public get isBacked(): boolean {
    return this.socket.writableLength > LineWire.backlog
  }

  /**
   * Sends a message
   * @param message the message
   */
  public send(message: Out): void {
    if (this.socket.writable) this.socket.write(`${JSON.stringify(message)}\n`)
  }

  /**
   * Hangs up
   */
  public close(): void {
    this.socket.destroy()
  }

  /**
   * Reads every message that's complete
   * @param bytes what came in
   */
  private take(bytes: Buffer): void {
    const lines = this.framer.push(bytes)
    if (lines === null) {
      this.close()
      return
    }

    for (const line of lines) {
      if (this.socket.destroyed) return

      this.read(line)
    }
  }

  /**
   * Reads a message and hangs up on nonsense
   * @param line the message
   */
  private read(line: string): void {
    const message = this.check(LineWire.parse(line))
    if (message === null) {
      this.close()
      return
    }

    try {
      this.hear(message)
    } catch (error) {
      process.emitWarning(error instanceof Error ? error : String(error))
      this.close()
    }
  }

  /**
   * A value from its text, or null
   * @param text the text
   */
  private static parse(text: string): unknown {
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  }
}
