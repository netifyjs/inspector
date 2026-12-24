import type { Socket } from 'node:net'
import { createInterface } from 'node:readline'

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
   * The socket
   */
  private readonly socket: Socket

  /**
   * @param socket the socket
   * @param hear called with each message
   */
  public constructor(socket: Socket, hear: (message: In) => void) {
    this.socket = socket
    socket.setNoDelay(true)
    const fail = (): void => {
      socket.destroy()
    }

    const lines = createInterface({ input: socket, crlfDelay: Infinity })
    socket.on('error', fail)
    lines.on('error', fail)
    lines.on('line', (line: string): void => {
      if (!socket.destroyed) this.read(line, hear)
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
   * Reads a line and hangs up on nonsense
   * @param line the line
   * @param hear called with the message
   */
  private read(line: string, hear: (message: In) => void): void {
    let message: In
    try {
      message = JSON.parse(line) as In
    } catch {
      this.close()
      return
    }

    hear(message)
  }
}
