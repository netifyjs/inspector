import { once } from 'node:events'
import type { Socket } from 'node:net'
import { hostname } from 'node:os'
import { type Server, type TLSSocket, createServer } from 'node:tls'

import { AgentLine } from '../agent/line/index.ts'
import type { Hub } from '../hub/index.ts'
import type { AgentMessage, HubMessage } from '../message/index.ts'
import { MessageReader } from '../reader/index.ts'
import type { InspectedProcess, ProcessRequest } from '../report/index.ts'
import { CrashNotes } from '../diary/crash/index.ts'
import { Seal } from '../seal/index.ts'
import { LineWire } from '../wire/index.ts'

/**
 * Lets the processes in
 * @class
 */
export class AgentDoor {
  /**
   * Processes at once
   */
  private static readonly crowd: number = 2048

  /**
   * Milliseconds a process has to say who it is
   */
  private static readonly patience: number = 5000

  /**
   * Brings pages and processes together
   */
  private readonly hub: Hub

  /**
   * Listens for them
   */
  private readonly server: Server

  /**
   * Last words of processes on this machine
   */
  private readonly notes: CrashNotes

  /**
   * Processes that joined, by number
   */
  private readonly guests: Map<number, InspectedProcess>

  /**
   * Open connections
   */
  private readonly sockets: Set<Socket>

  /**
   * Warnings given so far
   */
  private readonly warnings: Set<string>

  /**
   * @param hub brings pages and processes together
   * @param secret what processes have to know
   */
  private constructor(hub: Hub, secret: string) {
    this.hub = hub
    this.sockets = new Set<Socket>()
    this.notes = new CrashNotes(secret)
    this.guests = new Map<number, InspectedProcess>()
    this.warnings = new Set<string>()
    this.server = createServer(
      new Seal(secret).listener((): void => {
        this.warn('A process with another version of the inspector was refused')
      }),
    )

    this.server.maxConnections = AgentDoor.crowd
    this.server.on('drop', (): void => {
      this.warn('Inspector has no room for another process')
    })

    this.server.on('secureConnection', (socket: Socket): void => {
      this.greet(socket)
    })

    this.server.on('tlsClientError', (_error: Error, socket: TLSSocket) => {
      socket.destroy()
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
    door.server.on('error', (error: Error): void => {
      door.warn(`Inspector could not let a process in, ${error.message}`)
    })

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
    this.notes.clear()
  }

  /**
   * Waits for a process to say who it is
   * @param socket its connection
   */
  private greet(socket: Socket): void {
    let id: number | null = null
    const deadline = setTimeout((): void => {
      socket.destroy()
    }, AgentDoor.patience).unref()

    socket.on('close', (): void => {
      clearTimeout(deadline)
      if (id !== null) this.leave(id)
    })

    const wire = new LineWire<AgentMessage, HubMessage>(
      socket,
      (value: unknown): AgentMessage | null => MessageReader.agent(value),
      (message: AgentMessage): void => {
        if (id !== null) {
          this.hear(id, message)
          return
        }

        clearTimeout(deadline)
        id = this.admit(message, wire)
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
    const id = this.hub.join(message.process, {
      ask: (visit: number, request: ProcessRequest): void => {
        wire.send({ type: 'ask', visit, request })
      },
      leave: (visit: number): void => {
        wire.send({ type: 'leave', visit })
      },
      record: (visit: number, seconds: number): void => {
        wire.send({ type: 'record', visit, seconds })
      },
    })

    this.guests.set(id, message.process)
    return id
  }

  /**
   * Passes on what a process says
   * @param id its number
   * @param message what it said
   */
  private hear(id: number, message: AgentMessage): void {
    if (message.type === 'report') {
      this.hub.deliver(id, message.visits, message.report)
    } else if (message.type === 'process') {
      this.guests.set(id, message.process)
      this.hub.update(id, message.process)
    } else if (message.type === 'news') this.hub.tell(id, message.news)
    else if (message.type === 'profile') {
      this.hub.recorded(id, message.visit, message.profile)
    } else if (message.type === 'words') {
      const { pid, thread, news } = message
      const host = this.guests.get(id)?.host
      if (host !== undefined) this.hub.recall(host, pid, thread, news)
    }
  }

  /**
   * Says goodbye to a process, last words first
   * @param id number of the process
   */
  private leave(id: number): void {
    const guest = this.guests.get(id)
    this.guests.delete(id)
    if (guest?.host === hostname()) {
      const words = this.notes.take(guest.pid, guest.thread ?? 0)
      const message = MessageReader.agent({ type: 'words', ...words })
      if (message?.type === 'words') this.hub.tell(id, message.news)
    }

    this.hub.part(id)
  }

  /**
   * Warns about something the first time it happens
   * @param text what happened
   */
  private warn(text: string): void {
    if (this.warnings.has(text)) return

    this.warnings.add(text)
    process.emitWarning(text)
  }
}
