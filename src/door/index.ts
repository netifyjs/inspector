import { once } from 'node:events'
import type { Socket } from 'node:net'
import { type Server, createServer } from 'node:tls'

import { AgentLine } from '../agent/line/index.ts'
import type { Hub } from '../hub/index.ts'
import type { AgentMessage, HubMessage } from '../message/index.ts'
import type { ProcessRequest } from '../report/index.ts'
import { Seal } from '../seal/index.ts'
import { LineWire } from '../wire/index.ts'

/**
 * Lets the processes in
 * @class
 */
export class AgentDoor {
  /**
   * Brings pages and processes together
   */
  private readonly hub: Hub

  /**
   * Listens for them
   */
  private readonly server: Server

  /**
   * Open connections
   */
  private readonly sockets: Set<Socket>

  /**
   * @param hub brings pages and processes together
   * @param secret what processes have to know
   */
  private constructor(hub: Hub, secret: string) {
    this.hub = hub
    this.sockets = new Set<Socket>()
    this.server = createServer(new Seal(secret).listener)
    this.server.on('secureConnection', (socket: Socket): void => {
      this.greet(socket)
    })

    this.server.on('connection', (socket: Socket): void => {
      socket.unref()
      this.sockets.add(socket)
      socket.on('close', (): void => {
        this.sockets.delete(socket)
      })
    })
  }

  /**
   * Starts listening
   * @param hub brings pages and processes together
   * @param hostname interface to bind
   * @param port port to bind, or 0 for a free one
   * @param secret what processes have to know
   */
  public static async open(
    hub: Hub,
    hostname: string,
    port: number,
    secret: string,
  ): Promise<AgentDoor> {
    const door = new AgentDoor(hub, secret)
    door.server.listen(port, hostname)
    await once(door.server, 'listening')
    door.server.unref()
    return door
  }

  /**
   * Port it listens on
   */
  public get port(): number {
    const address = this.server.address()
    return typeof address === 'object' ? (address?.port ?? 0) : 0
  }

  /**
   * Hangs up on everyone
   */
  public close(): void {
    this.server.close()
    for (const socket of this.sockets) socket.destroy()
  }

  /**
   * Waits for a process to say who it is
   * @param socket its connection
   */
  private greet(socket: Socket): void {
    let id: number | null = null
    socket.on('close', (): void => {
      if (id !== null) this.hub.part(id)
    })

    const wire = new LineWire<AgentMessage, HubMessage>(
      socket,
      (message: AgentMessage): void => {
        if (id === null) id = this.admit(message, wire)
        else this.hear(id, message)
      },
    )
  }

  /**
   * Lets a process in and returns its number, or null
   * @param message what it said first
   * @param wire its connection
   */
  private admit(
    message: AgentMessage,
    wire: LineWire<AgentMessage, HubMessage>,
  ): number | null {
    if (message.type !== 'join' || message.version !== AgentLine.version) {
      wire.close()
      return null
    }

    wire.send({ type: 'welcome' })
    return this.hub.join(message.process, {
      ask: (visit: number, request: ProcessRequest): void => {
        wire.send({ type: 'ask', visit, request })
      },
      leave: (visit: number): void => {
        wire.send({ type: 'leave', visit })
      },
    })
  }

  /**
   * Passes on what a process says
   * @param id its number
   * @param message what it said
   */
  private hear(id: number, message: AgentMessage): void {
    if (message.type === 'report') {
      this.hub.deliver(id, message.visit, message.report)
    } else this.hub.update(id, message.process)
  }
}
