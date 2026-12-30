import type {
  CloseCause,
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
   * Its number
   */
  readonly process: number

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
 * A second in the life of a process, or the worst of ten
 */
export type InspectedSample = {
  /**
   * When it was taken
   */
  readonly at: number

  /**
   * Processor use, 1 for a whole core
   */
  readonly load: number

  /**
   * Memory of the process
   */
  readonly memory: number

  /**
   * Memory of its objects
   */
  readonly heap: number

  /**
   * Memory of its buffers
   */
  readonly buffers: number

  /**
   * Longest wait of the event loop in milliseconds
   */
  readonly delay: number

  /**
   * Milliseconds of garbage collection, or null
   */
  readonly collected: number | null

  /**
   * Open connections
   */
  readonly connections: number

  /**
   * Connections that opened
   */
  readonly opened: number

  /**
   * Connections that ended
   */
  readonly closed: number

  /**
   * Errors and warnings
   */
  readonly errors: number
}

/**
 * How serious a line is
 */
export type LineLevel = 'error' | 'warn' | 'info' | 'debug'

/**
 * A line the process logged, or an error it didn't handle
 */
export type InspectedLine = {
  /**
   * When it was written
   */
  readonly at: number

  /**
   * How serious it is
   */
  readonly level: LineLevel

  /**
   * What it says
   */
  readonly text: string

  /**
   * Stack of its error, or null
   */
  readonly stack: string | null

  /**
   * Connection it's about, or null
   */
  readonly who: string | null
}

/**
 * A connection that ended
 */
export type InspectedEnding = {
  /**
   * When it ended
   */
  readonly at: number

  /**
   * Its name or address
   */
  readonly name: string

  /**
   * Address of the other end
   */
  readonly address: string

  /**
   * How it got here
   */
  readonly transport: ConnectionTransport

  /**
   * Listener it was on
   */
  readonly server: string

  /**
   * Who ended it, or what did
   */
  readonly cause: CloseCause

  /**
   * Why it ended, in words
   */
  readonly reason: string

  /**
   * WebSocket close code, or null
   */
  readonly code: number | null

  /**
   * Error right before it ended, or null
   */
  readonly error: string | null

  /**
   * Line of code that ended it, or null
   */
  readonly place: string | null

  /**
   * Stack of that code, or null
   */
  readonly stack: string | null

  /**
   * Milliseconds it was open, or null
   */
  readonly lasted: number | null

  /**
   * Bytes it sent here
   */
  readonly received: number

  /**
   * Bytes it was sent
   */
  readonly sent: number
}

/**
 * What a process wrote down in the last second
 */
export type ProcessNews = {
  /**
   * The second itself
   */
  readonly sample: InspectedSample

  /**
   * What was logged
   */
  readonly lines: readonly InspectedLine[]

  /**
   * Connections that ended
   */
  readonly endings: readonly InspectedEnding[]

  /**
   * Lines and endings there was no room for
   */
  readonly missed: number
}

/**
 * Something with the process it came from
 */
export type Dated<T> = T & {
  /**
   * Number nothing else on the page has
   */
  readonly id: number

  /**
   * Number of the process
   */
  readonly process: number

  /**
   * What the process was called
   */
  readonly from: string
}

/**
 * Life of one process so far
 */
export type InspectedPast = {
  /**
   * Number of the process
   */
  readonly process: number

  /**
   * What it's called
   */
  readonly name: string

  /**
   * When it stopped, or null
   */
  readonly stopped: number | null

  /**
   * Its samples, oldest first
   */
  readonly samples: readonly InspectedSample[]
}

/**
 * Everything from before the page opened
 */
export type InspectorPast = {
  /**
   * Which report it is
   */
  readonly type: 'past'

  /**
   * Life of each process
   */
  readonly processes: readonly InspectedPast[]

  /**
   * What was logged, oldest first
   */
  readonly lines: readonly Dated<InspectedLine>[]

  /**
   * Connections that ended, oldest first
   */
  readonly endings: readonly Dated<InspectedEnding>[]
}

/**
 * A process's last second
 */
export type InspectorNews = Omit<ProcessNews, 'lines' | 'endings'> & {
  /**
   * Which report it is
   */
  readonly type: 'news'

  /**
   * Number of the process
   */
  readonly process: number

  /**
   * What was logged
   */
  readonly lines: readonly Dated<InspectedLine>[]

  /**
   * Connections that ended
   */
  readonly endings: readonly Dated<InspectedEnding>[]
}

/**
 * A function in a recording, with what it called
 */
export type ProfiledCall = {
  /**
   * Its name
   */
  readonly name: string

  /**
   * File and line, or empty
   */
  readonly place: string

  /**
   * Milliseconds in it and what it called
   */
  readonly total: number

  /**
   * What it called, longest first
   */
  readonly calls: readonly ProfiledCall[]
}

/**
 * A function over a whole recording
 */
export type ProfiledFunction = {
  /**
   * Its name
   */
  readonly name: string

  /**
   * File and line, or empty
   */
  readonly place: string

  /**
   * Milliseconds in its own code
   */
  readonly self: number

  /**
   * Milliseconds in it and what it called
   */
  readonly total: number
}

/**
 * What a process's processor time went to
 */
export type ProcessProfile = {
  /**
   * When it started
   */
  readonly at: number

  /**
   * Milliseconds it was recorded for
   */
  readonly length: number

  /**
   * Milliseconds it did something
   */
  readonly busy: number

  /**
   * Busiest functions first
   */
  readonly functions: readonly ProfiledFunction[]

  /**
   * What called what, longest first
   */
  readonly calls: readonly ProfiledCall[]

  /**
   * The recording for other tools, or null
   */
  readonly file: string | null

  /**
   * Why there's nothing, or null
   */
  readonly failure: string | null
}

/**
 * A recording for the page
 */
export type InspectorProfile = {
  /**
   * Which report it is
   */
  readonly type: 'profile'

  /**
   * Number of the process
   */
  readonly process: number

  /**
   * The recording
   */
  readonly profile: ProcessProfile
}

/**
 * Everything a page can hear
 */
export type InspectorReport =
  | InspectorRoster
  | InspectorNote
  | InspectorPast
  | InspectorNews
  | InspectorProfile

/**
 * A page asking for a recording
 */
export type RecordRequest = {
  /**
   * Which process to record
   */
  readonly record: number

  /**
   * How long for
   */
  readonly seconds: number
}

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
