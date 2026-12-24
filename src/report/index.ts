import type {
  ConnectionTransport,
  ProbedHandler,
  ProbedThread,
} from '@netifyjs/netify'

import type {
  ProbedKind,
  ProbedPacket,
  ProbedPlayer,
  ProbedStats,
  ProbedWorld,
} from '@netifyjs/protocol'

import type { InspectedScaling } from '../scaling/index.ts'

/**
 * Worlds to pick from, and the one on show
 */
export type InspectorHello = {
  /**
   * Tells messages apart
   */
  readonly type: 'hello'

  /**
   * Names of the worlds
   */
  readonly worlds: readonly string[]

  /**
   * World on show, or null
   */
  readonly world: string | null

  /**
   * Number of the picked connection, or null
   */
  readonly connection: number | null

  /**
   * Whether any server speaks a protocol
   */
  readonly hasPackets: boolean

  /**
   * Entity classes in it
   */
  readonly kinds: readonly ProbedKind[]

  /**
   * Whether its entities have positions
   */
  readonly mapped: boolean
}

/**
 * The world right now
 */
export type InspectorLive = {
  /**
   * Tells messages apart
   */
  readonly type: 'live'

  /**
   * Where everything stands
   */
  readonly world: ProbedWorld
}

/**
 * How one world is doing
 */
export type InspectedWorld = {
  /**
   * What it's called
   */
  readonly name: string

  /**
   * How many players watch it
   */
  readonly players: number

  /**
   * How many entities it has
   */
  readonly entities: number

  /**
   * How long each tick of the last second took in ms
   */
  readonly ticks: readonly number[]

  /**
   * Ticks a second
   */
  readonly rate: number

  /**
   * Bytes of entity changes a second
   */
  readonly bytes: number
}

/**
 * How many connections there are and what they send together
 */
export type InspectedTraffic = {
  /**
   * Connections on TCP and Unix sockets
   */
  readonly tcp: number

  /**
   * Connections on WebSocket
   */
  readonly websocket: number

  /**
   * Connections on UDP
   */
  readonly udp: number

  /**
   * Bytes received a second
   */
  readonly received: number

  /**
   * Bytes sent a second
   */
  readonly sent: number
}

/**
 * How the process is doing
 */
export type InspectedServer = InspectedTraffic & {
  /**
   * Memory in bytes
   */
  readonly memory: number

  /**
   * Share of one core in use
   */
  readonly load: number
}

/**
 * What connections are sorted by
 */
export type ConnectionColumn =
  | 'name'
  | 'server'
  | 'world'
  | 'rtt'
  | 'waiting'
  | 'received'
  | 'sent'
  | 'traffic'

/**
 * How one connection is doing
 */
export type InspectedConnection = {
  /**
   * Its number in the process
   */
  readonly id: number

  /**
   * What to call it
   */
  readonly name: string

  /**
   * Whether the name is more than its address
   */
  readonly isNamed: boolean

  /**
   * Where it comes from, or empty
   */
  readonly address: string

  /**
   * Server it's on
   */
  readonly server: string

  /**
   * How it gets here
   */
  readonly transport: ConnectionTransport

  /**
   * World it watches, or null
   */
  readonly world: string | null

  /**
   * Bytes received a second
   */
  readonly received: number

  /**
   * Bytes sent a second
   */
  readonly sent: number

  /**
   * Bytes both ways since it opened
   */
  readonly total: number

  /**
   * Bytes waiting to go out, or messages on reliable UDP
   */
  readonly waiting: number

  /**
   * Round trip in ms, or null
   */
  readonly rtt: number | null

  /**
   * Whether reads are held back
   */
  readonly isPaused: boolean

  /**
   * Connection thread that holds it, or null
   */
  readonly thread: number | null
}

/**
 * A thread that holds connections of a server
 */
export type InspectedThread = ProbedThread & {
  /**
   * The server it works for
   */
  readonly server: string
}

/**
 * A connection with a bad time
 */
export type SlowConnection = InspectedConnection & {
  /**
   * Whether too much is waiting to go out
   */
  readonly isBehind: boolean
}

/**
 * The connections a page asked for
 */
export type InspectedConnections = {
  /**
   * How many fit the search
   */
  readonly found: number

  /**
   * The first of them
   */
  readonly rows: readonly InspectedConnection[]

  /**
   * Those that can't keep up or are far away
   */
  readonly slow: readonly SlowConnection[]
}

/**
 * One read or write on a connection
 */
export type InspectedBytes = {
  /**
   * When it went by, in ms since 1970
   */
  readonly at: number

  /**
   * Whether it came in or went out
   */
  readonly direction: 'in' | 'out'

  /**
   * How many bytes there were
   */
  readonly size: number

  /**
   * The start of it as text, or null
   */
  readonly text: string | null

  /**
   * The start of it in hexadecimal
   */
  readonly hex: string

  /**
   * Whether there was more
   */
  readonly isCut: boolean
}

/**
 * The picked connection up close
 */
export type InspectedFocus = {
  /**
   * How it's doing
   */
  readonly connection: InspectedConnection

  /**
   * Whether it speaks a protocol
   */
  readonly hasPackets: boolean

  /**
   * Its handlers, socket end first
   */
  readonly handlers: readonly ProbedHandler[]

  /**
   * Its last bytes, newest first
   */
  readonly bytes: readonly InspectedBytes[]
}

/**
 * Someone who watches the world on show
 */
export type InspectedPlayer = ProbedPlayer & {
  /**
   * Number of their connection, or null
   */
  readonly connection: number | null
}

/**
 * Numbers of the world on show
 */
export type InspectedView = Omit<ProbedStats, 'players'> & {
  /**
   * Everyone watching it
   */
  readonly players: readonly InspectedPlayer[]
}

/**
 * A player who changed shards
 */
export type InspectedMove = {
  /**
   * Whether they left or arrived
   */
  readonly direction: 'out' | 'in'

  /**
   * What they're called
   */
  readonly name: string

  /**
   * Shard at the other end
   */
  readonly shard: number

  /**
   * Ticket both shards know them by
   */
  readonly token: string

  /**
   * When it happened, in ms since 1970
   */
  readonly at: number

  /**
   * Whether they were the picked player
   */
  readonly isPicked: boolean
}

/**
 * Numbers for the last second
 */
export type InspectorStats = {
  /**
   * Tells messages apart
   */
  readonly type: 'stats'

  /**
   * How the process is doing
   */
  readonly server: InspectedServer

  /**
   * Every world
   */
  readonly worlds: readonly InspectedWorld[]

  /**
   * The world on show, or null
   */
  readonly world: InspectedView | null

  /**
   * Connections the page asked for
   */
  readonly connections: InspectedConnections

  /**
   * Threads that hold its connections
   */
  readonly threads: readonly InspectedThread[]

  /**
   * The picked connection, or null
   */
  readonly focus: InspectedFocus | null

  /**
   * Every packet class
   */
  readonly packets: readonly ProbedPacket[]

  /**
   * How it works with other processes
   */
  readonly scaling: InspectedScaling

  /**
   * Players who changed shards
   */
  readonly moves: readonly InspectedMove[]
}

/**
 * What one process has to say
 */
export type ProcessReport = InspectorHello | InspectorLive | InspectorStats

/**
 * A process or thread on the page
 */
export type InspectedProcess = {
  /**
   * What to call it
   */
  readonly name: string

  /**
   * Machine it's on
   */
  readonly host: string

  /**
   * Its process id
   */
  readonly pid: number

  /**
   * Thread inside the process, or null for the main one
   */
  readonly thread: number | null

  /**
   * Place in its cluster, or null
   */
  readonly worker: number | null

  /**
   * Shard it is, or null
   */
  readonly shard: number | null

  /**
   * What it runs on
   */
  readonly runtime: string

  /**
   * When it started, in ms since 1970
   */
  readonly started: number
}

/**
 * A process and the number the page knows it by
 */
export type InspectedMember = InspectedProcess & {
  /**
   * Its number
   */
  readonly id: number
}

/**
 * A process that came or went
 */
export type InspectedEvent = {
  /**
   * When it happened, in ms since 1970
   */
  readonly at: number

  /**
   * Whether it started or stopped
   */
  readonly kind: 'started' | 'stopped'

  /**
   * What it's called
   */
  readonly name: string

  /**
   * Its process id
   */
  readonly pid: number
}

/**
 * Every process on the page
 */
export type InspectorRoster = {
  /**
   * Tells messages apart
   */
  readonly type: 'roster'

  /**
   * The processes in order
   */
  readonly processes: readonly InspectedMember[]

  /**
   * Those that came and went, oldest first
   */
  readonly events: readonly InspectedEvent[]
}

/**
 * Something a process said
 */
export type InspectorNote = {
  /**
   * Tells messages apart
   */
  readonly type: 'note'

  /**
   * Number of the process
   */
  readonly process: number

  /**
   * What it said
   */
  readonly report: ProcessReport
}

/**
 * Anything the page is sent
 */
export type InspectorReport = InspectorRoster | InspectorNote

/**
 * What to show of one process
 */
export type ProcessRequest = {
  /**
   * Name of the world, or null
   */
  readonly world: string | null

  /**
   * Number of the picked connection, or null
   */
  readonly connection: number | null

  /**
   * Ticket of a player who came from another shard, or null
   */
  readonly token: string | null

  /**
   * Id of the picked entity, or null
   */
  readonly entity: number | null

  /**
   * Name of the open packet class, or null
   */
  readonly packet: string | null

  /**
   * Part of a name or address to look for
   */
  readonly search: string

  /**
   * What the connections are sorted by
   */
  readonly column: ConnectionColumn
}

/**
 * What the page asks to see
 */
export type InspectorRequest = ProcessRequest & {
  /**
   * Number of the process it's about, or null
   */
  readonly process: number | null
}
