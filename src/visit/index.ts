import type {
  ProbedPacket,
  ProtocolServer,
  Session,
  SyncWorld,
} from '@netifyjs/protocol'

import type { MoveLog } from '../agent/moves/index.ts'
import type { ConnectionBook } from '../connections/book/index.ts'
import type { LensPool } from '../lens/pool/index.ts'
import type { PacketLens } from '../lens/packets/index.ts'
import type { WorldLens } from '../lens/world/index.ts'
import type {
  ConnectionColumn,
  InspectedMove,
  InspectorLive,
  InspectorStats,
  ProcessReport,
  ProcessRequest,
} from '../report/index.ts'
import type { InspectorTargets } from '../targets/index.ts'
import type { InspectedTotals } from '../totals/index.ts'

/**
 * What the open pages share
 */
export type VisitTools = {
  /**
   * Everything there is to look at
   */
  readonly targets: InspectorTargets

  /**
   * Remembers who came from another shard
   */
  readonly log: MoveLog

  /**
   * Every connection in the process
   */
  readonly book: ConnectionBook

  /**
   * Watches worlds
   */
  readonly worlds: LensPool<SyncWorld, WorldLens>

  /**
   * Counts packets
   */
  readonly packets: LensPool<ProtocolServer, PacketLens>
}

/**
 * What one open page sees of this process
 * @class
 */
export class InspectorVisit {
  /**
   * Moves it keeps for the next set of numbers
   */
  private static readonly most: number = 100

  /**
   * Sends the page a message
   */
  private readonly send: (report: ProcessReport) => void

  /**
   * What it shares with other pages
   */
  private readonly tools: VisitTools

  /**
   * Counts the packets of every server
   */
  private readonly servers: Map<ProtocolServer, PacketLens>

  /**
   * Players who changed shards since the last numbers
   */
  private moves: InspectedMove[]

  /**
   * Watches the world on show, or null
   */
  private world: WorldLens | null

  /**
   * Number of the picked connection, or null
   */
  private connection: number | null

  /**
   * Session on the picked connection, or null
   */
  private session: Session | null

  /**
   * Number of the connection whose bytes it reads, or null
   */
  private tapped: number | null

  /**
   * Picked entity, or null
   */
  private entity: number | null

  /**
   * Name of the open packet class, or null
   */
  private packet: string | null

  /**
   * Part of a name or address to look for
   */
  private search: string

  /**
   * What the connections are sorted by
   */
  private column: ConnectionColumn

  /**
   * Ticket of a player it's looking for, or null
   */
  private token: string | null

  /**
   * @param send sends the page a message
   * @param tools what it shares with other pages
   */
  public constructor(send: (report: ProcessReport) => void, tools: VisitTools) {
    this.send = send
    this.tools = tools
    this.servers = new Map<ProtocolServer, PacketLens>()
    this.moves = []
    this.world = null
    this.connection = null
    this.session = null
    this.tapped = null
    this.entity = null
    this.packet = null
    this.search = ''
    this.column = 'traffic'
    this.token = null
  }

  /**
   * Checks what there is again and tells the page
   */
  public refresh(): void {
    const { targets, packets } = this.tools
    const listening = new Set<ProtocolServer>(targets.listening)
    for (const [server, lens] of this.servers) {
      if (listening.has(server)) continue

      packets.give(lens)
      this.servers.delete(server)
    }

    for (const server of listening) {
      if (this.servers.has(server)) continue

      this.servers.set(server, packets.take(server, this.session))
    }

    if (targets.nameOf(this.world?.target ?? null) === null) this.show(null)
    this.greet()
  }

  /**
   * Shows what the page asked for
   * @param request what it wants
   */
  public ask(request: ProcessRequest): void {
    this.entity = request.entity
    this.packet = request.packet
    this.token = request.token
    this.search = request.search
    this.column = request.column
    const isNew = this.show(this.tools.targets.world(request.world))
    if (request.connection !== this.connection) {
      this.connection = request.connection
      this.session = null
    }

    this.aim()
    if (isNew) this.greet()
    this.find()
  }

  /**
   * Takes note of a player who changed shards
   * @param move where they went
   * @param session the player
   */
  public moved(move: Omit<InspectedMove, 'isPicked'>, session: Session): void {
    if (this.moves.length >= InspectorVisit.most) this.moves.shift()

    this.moves.push({ ...move, isPicked: this.session === session })
  }

  /**
   * The world right now, or null
   * @param round number of this look
   */
  public live(round: number): InspectorLive | null {
    return this.world === null
      ? null
      : { type: 'live', world: this.world.live(round, this.entity) }
  }

  /**
   * Numbers for the last second
   * @param round number of this look
   * @param totals numbers every page gets
   */
  public stats(round: number, totals: InspectedTotals): InspectorStats {
    const { moves } = this
    const { book } = this.tools
    this.moves = []
    this.aim()
    return {
      type: 'stats',
      ...totals,
      world: this.world?.view(round) ?? null,
      connections: book.list(this.search, this.column),
      focus: book.focus(this.connection),
      packets: [...this.servers.values()].flatMap(
        (lens: PacketLens): readonly ProbedPacket[] =>
          lens.read(round, this.packet),
      ),
      moves,
    }
  }

  /**
   * Stops watching
   */
  public end(): void {
    for (const lens of this.servers.values()) this.tools.packets.give(lens)
    this.servers.clear()
    this.listen(null)
    this.show(null)
  }

  /**
   * Looks for the player with the ticket
   */
  public find(): void {
    if (this.token === null) return

    const { log, book, targets } = this.tools
    const session = log.find(this.token)
    const number = session === null ? null : book.numberOf(session)
    if (number === null) return

    this.token = null
    this.connection = number
    this.show(targets.world(book.find(number)?.row.world ?? null))
    this.aim()
    this.greet()
  }

  /**
   * Narrows everything down to the picked connection
   */
  private aim(): void {
    const { book, worlds, packets } = this.tools
    const entry = book.find(this.connection)
    if (entry !== null) this.session = entry.session

    const { session } = this
    this.listen(session === null ? (entry?.row.id ?? null) : null)
    if (this.world !== null) this.world = worlds.swap(this.world, session)
    for (const [server, lens] of this.servers) {
      this.servers.set(server, packets.swap(lens, session))
    }
  }

  /**
   * Reads the bytes of another connection
   * @param id its number, or null for none
   */
  private listen(id: number | null): void {
    if (id === this.tapped) return

    const { book } = this.tools
    if (this.tapped !== null) book.untap(this.tapped)
    this.tapped = id
    if (id !== null) book.tap(id)
  }

  /**
   * Shows a world, true if it's another one
   * @param world the world, or null
   */
  private show(world: SyncWorld | null): boolean {
    if (world === (this.world?.target ?? null)) return false

    const { worlds } = this.tools
    if (this.world !== null) worlds.give(this.world)
    this.world = world === null ? null : worlds.take(world, this.session)
    return true
  }

  /**
   * Tells the page what there is
   */
  private greet(): void {
    const { targets } = this.tools
    this.send({
      type: 'hello',
      worlds: targets.names,
      world: targets.nameOf(this.world?.target ?? null),
      connection: this.connection,
      hasPackets: this.servers.size > 0,
      kinds: this.world?.kinds ?? [],
      mapped: this.world?.isMapped ?? false,
    })
  }
}
