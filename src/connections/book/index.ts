import type {
  Channel,
  ConnectionProbe,
  DatagramChannel,
  ListenerProbe,
  ProbedBytes,
  ProbedThread,
  ReliablePeer,
  ServerChannel,
} from '@netifyjs/netify'

import type { PlayerNamer, Session } from '@netifyjs/protocol'

import type {
  ConnectionColumn,
  InspectedBytes,
  InspectedConnection,
  InspectedConnections,
  InspectedFocus,
  InspectedThread,
  InspectedTraffic,
  SlowConnection,
} from '../../report/index.ts'
import type { InspectorTargets } from '../../targets/index.ts'
import { Excerpt } from '../excerpt/index.ts'
import { ConnectionOrder } from '../order/index.ts'

/**
 * Something that listens
 */
export type Listener = ServerChannel | DatagramChannel

/**
 * An open connection and what's behind it
 */
export type BookEntry = {
  /**
   * The connection up close
   */
  readonly probe: ConnectionProbe<Channel> | ConnectionProbe<ReliablePeer>

  /**
   * How it's doing
   */
  readonly row: InspectedConnection

  /**
   * Its session, or null without a protocol
   */
  readonly session: Session | null
}

/**
 * Every connection in the process
 * @class
 */
export class ConnectionBook {
  /**
   * Rows a page gets at most
   */
  private static readonly most: number = 100

  /**
   * Struggling connections a page gets at most
   */
  private static readonly few: number = 20

  /**
   * Bytes waiting that are too many
   */
  private static readonly backlog: number = 64 * 1024

  /**
   * UDP messages waiting that are too many
   */
  private static readonly queue: number = 64

  /**
   * Round trip in ms that people notice
   */
  private static readonly far: number = 200

  /**
   * Everything there is to look at
   */
  private readonly targets: InspectorTargets

  /**
   * Names a session, or null
   */
  private readonly namer: PlayerNamer | null

  /**
   * Listeners up close
   */
  private readonly listeners: Map<
    Listener,
    ListenerProbe<Channel> | ListenerProbe<ReliablePeer>
  >

  /**
   * How many pages read the bytes of a connection
   */
  private readonly readers: Map<number, number>

  /**
   * Open connections by number
   */
  private entries: Map<number, BookEntry>

  /**
   * Threads that hold them
   */
  private holders: readonly InspectedThread[]

  /**
   * Numbers of the connections by session
   */
  private numbers: Map<Session, number>

  /**
   * Moment of the last look
   */
  private since: number

  /**
   * @param targets everything there is to look at
   * @param namer names a session, or null
   */
  public constructor(targets: InspectorTargets, namer: PlayerNamer | null) {
    this.targets = targets
    this.namer = namer
    this.listeners = new Map<
      Listener,
      ListenerProbe<Channel> | ListenerProbe<ReliablePeer>
    >()

    this.readers = new Map<number, number>()
    this.entries = new Map<number, BookEntry>()
    this.holders = []
    this.numbers = new Map<Session, number>()
    this.since = performance.now()
  }

  /**
   * Looks at every connection again
   */
  public look(): void {
    const now = performance.now()
    const scale = 1000 / Math.max(1, now - this.since)
    this.since = now
    this.entries = new Map<number, BookEntry>()
    this.numbers = new Map<Session, number>()

    const threads: InspectedThread[] = []
    const worlds = this.targets.watchers()
    for (const listener of this.targets.listeners) {
      const probe = this.listeners.get(listener) ?? listener.probe()
      this.listeners.set(listener, probe)

      const server = this.targets.serverOf(listener)
      const label = ConnectionBook.labelOf(probe)
      threads.push(
        ...probe.threads().map((thread: ProbedThread): InspectedThread => ({
          ...thread,
          server: label,
        })),
      )

      for (const connection of probe.connections()) {
        const session = server?.sessionOf(connection.source) ?? null
        const { totalReceived, totalSent, ...read } = connection.read(scale)
        const name =
          session === null ? read.name : (this.called(session) ?? read.name)

        this.entries.set(connection.id, {
          probe: connection,
          session,
          row: {
            ...read,
            total: totalReceived + totalSent,
            name: name ?? (read.address === '' ? label : read.address),
            isNamed: name !== null,
            server: label,
            world: session === null ? null : (worlds.get(session) ?? null),
          },
        })

        if (session !== null) this.numbers.set(session, connection.id)
      }
    }

    this.holders = threads
    for (const [listener, probe] of this.listeners) {
      if (this.targets.listeners.has(listener)) continue

      probe.end()
      this.listeners.delete(listener)
    }
  }

  /**
   * Lets go of every connection
   */
  public end(): void {
    for (const probe of this.listeners.values()) probe.end()
    this.listeners.clear()
    this.readers.clear()
    this.entries.clear()
    this.holders = []
    this.numbers.clear()
  }

  /**
   * Threads that hold connections, at the last look
   */
  public get threads(): readonly InspectedThread[] {
    return this.holders
  }

  /**
   * What to call a session, or null
   * @param session who it is
   */
  public nameOf(session: Session): string | null {
    const name = this.called(session)
    if (name !== null) return name

    const { peer, channel } = session
    const address = peer?.address.hostname ?? channel.remoteAddress
    return address === '' ? null : address
  }

  /**
   * An open connection, or null
   * @param id its number, or null
   */
  public find(id: number | null): BookEntry | null {
    return id === null ? null : (this.entries.get(id) ?? null)
  }

  /**
   * Number of the connection a session is on, or null
   * @param session who it is
   */
  public numberOf(session: Session): number | null {
    return this.numbers.get(session) ?? null
  }

  /**
   * Starts writing down the bytes of a connection
   * @param id its number
   */
  public tap(id: number): void {
    const entry = this.find(id)
    if (entry === null) return

    this.readers.set(id, (this.readers.get(id) ?? 0) + 1)
    entry.probe.tap()
  }

  /**
   * Stops writing them down after the last page left
   * @param id number of the connection
   */
  public untap(id: number): void {
    const readers = (this.readers.get(id) ?? 0) - 1
    if (readers > 0) {
      this.readers.set(id, readers)
      return
    }

    this.readers.delete(id)
    this.find(id)?.probe.untap()
  }

  /**
   * A connection with its handlers and bytes, or null
   * @param id its number, or null
   */
  public focus(id: number | null): InspectedFocus | null {
    const entry = this.find(id)
    if (entry === null) return null

    const { probe, row, session } = entry
    return {
      connection: row,
      hasPackets: session !== null,
      handlers: probe.handlers(),
      bytes: probe.bytes.map(
        ({ start, ...rest }: ProbedBytes): InspectedBytes => ({
          ...rest,
          text: Excerpt.text(start),
          hex: Excerpt.hex(start),
          isCut: rest.size > start.length,
        }),
      ),
    }
  }

  /**
   * Connections for a page
   * @param search part of a name, address, server or world
   * @param column what they're sorted by
   */
  public list(search: string, column: ConnectionColumn): InspectedConnections {
    const rows = [...this.entries.values()].map(
      ({ row }: BookEntry): InspectedConnection => row,
    )

    const found = ConnectionOrder.find<InspectedConnection>(rows, search)

    return {
      found: found.length,
      rows: found
        .toSorted(ConnectionOrder.by(column))
        .slice(0, ConnectionBook.most),
      slow: ConnectionBook.slow(rows),
    }
  }

  /**
   * How many there are and what they send together
   */
  public traffic(): InspectedTraffic {
    const sum = { tcp: 0, websocket: 0, udp: 0, received: 0, sent: 0 }
    for (const { row } of this.entries.values()) {
      sum[row.transport === 'unix' ? 'tcp' : row.transport] += 1
      sum.received += row.received
      sum.sent += row.sent
    }

    return sum
  }

  /**
   * Name of a session in the code, or null
   * @param session who it is
   */
  private called(session: Session): string | null {
    try {
      return (
        this.namer?.(session) ??
        this.targets.serverFor(session)?.nameOf(session) ??
        null
      )
    } catch (error) {
      return `nameOf threw ${error instanceof Error ? error.message : String(error)}`
    }
  }

  /**
   * Connections with a bad time, worst first
   * @param rows every connection
   */
  private static slow(
    rows: readonly InspectedConnection[],
  ): readonly SlowConnection[] {
    return rows
      .flatMap((row: InspectedConnection): SlowConnection[] => {
        const { transport, waiting, rtt } = row
        const most =
          transport === 'udp' && rtt !== null
            ? ConnectionBook.queue
            : ConnectionBook.backlog

        const isBehind = waiting > most
        return isBehind || (rtt ?? 0) > ConnectionBook.far
          ? [{ ...row, isBehind }]
          : []
      })
      .toSorted(ConnectionOrder.by('waiting'))
      .slice(0, ConnectionBook.few)
  }

  /**
   * What to call a listener
   * @param probe the listener
   */
  private static labelOf(
    probe: ListenerProbe<Channel> | ListenerProbe<ReliablePeer>,
  ): string {
    const kinds = {
      tcp: 'TCP',
      unix: 'Unix',
      websocket: 'WebSocket',
      udp: 'UDP',
    }

    return `${kinds[probe.transport]} ${probe.address.replace(/^0\.0\.0\.0/, '')}`
  }
}
