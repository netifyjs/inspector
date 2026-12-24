import type {
  PlayerNamer,
  ProbedPlayer,
  ProtocolServer,
  ServerProbe,
  Session,
  SyncWorld,
  WorldProbe,
  WorldPulse,
} from '@netifyjs/protocol'

import type { MoveLog } from '../agent/moves/index.ts'
import type { ConnectionBook } from '../connections/book/index.ts'
import { ProcessGauge } from '../gauge/index.ts'
import type {
  ConnectionColumn,
  InspectedMove,
  InspectedPlayer,
  InspectedView,
  InspectedWorld,
  ProcessReport,
  ProcessRequest,
} from '../report/index.ts'
import { ScalingGauge } from '../scaling/index.ts'
import type { InspectorTargets } from '../targets/index.ts'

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
   * Everything there is to look at
   */
  private readonly targets: InspectorTargets

  /**
   * Remembers who came from another shard
   */
  private readonly log: MoveLog

  /**
   * Every connection in the process
   */
  private readonly book: ConnectionBook

  /**
   * Names the sessions
   */
  private readonly namer: PlayerNamer

  /**
   * Reads how the process is doing
   */
  private readonly gauge: ProcessGauge

  /**
   * Reads how it works with others
   */
  private readonly scaling: ScalingGauge

  /**
   * Counts every world by name
   */
  private readonly pulses: Map<string, WorldPulse>

  /**
   * Counts the packets of every server
   */
  private readonly servers: Map<ProtocolServer, ServerProbe>

  /**
   * Players who changed shards since the last numbers
   */
  private moves: InspectedMove[]

  /**
   * World on show, or null
   */
  private world: SyncWorld | null

  /**
   * Watches that world, or null
   */
  private probe: WorldProbe | null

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
   * @param targets everything there is to look at
   * @param log remembers who came from another shard
   * @param book every connection in the process
   */
  public constructor(
    send: (report: ProcessReport) => void,
    targets: InspectorTargets,
    log: MoveLog,
    book: ConnectionBook,
  ) {
    this.send = send
    this.targets = targets
    this.log = log
    this.book = book
    this.namer = (session: Session): string | null => book.nameOf(session)
    this.gauge = new ProcessGauge()
    this.scaling = new ScalingGauge()
    this.pulses = new Map<string, WorldPulse>()
    this.servers = new Map<ProtocolServer, ServerProbe>()
    this.moves = []
    this.world = null
    this.probe = null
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
    const { names } = this.targets
    for (const [name, pulse] of this.pulses) {
      pulse.end()
      this.pulses.delete(name)
    }

    for (const name of names) {
      const world = this.targets.world(name)
      if (world !== null) this.pulses.set(name, world.pulse())
    }

    for (const server of this.targets.listening) {
      if (this.servers.has(server)) continue

      this.servers.set(server, server.probe(this.namer))
    }

    if (this.targets.nameOf(this.world) === null) this.show(null)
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
    const isNew = this.show(this.targets.world(request.world))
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
   * Sends the world right now
   */
  public sendLive(): void {
    this.find()
    if (this.probe === null) return

    this.send({ type: 'live', world: this.probe.live(this.entity) })
  }

  /**
   * Sends the numbers for the last second
   */
  public sendStats(): void {
    const { moves, book } = this
    this.moves = []
    this.aim()
    this.send({
      type: 'stats',
      server: this.gauge.read(book.traffic()),
      worlds: this.worlds(),
      world: this.view(),
      connections: book.list(this.search, this.column),
      threads: book.threads,
      focus: book.focus(this.connection),
      packets: [...this.servers.values()].flatMap((server: ServerProbe) =>
        server.packets(this.packet),
      ),
      scaling: this.scaling.read(this.targets),
      moves,
    })
  }

  /**
   * Stops watching
   */
  public end(): void {
    for (const pulse of this.pulses.values()) pulse.end()
    for (const server of this.servers.values()) server.end()
    this.pulses.clear()
    this.servers.clear()
    this.listen(null)
    this.show(null)
  }

  /**
   * Looks for the player with the ticket
   */
  private find(): void {
    if (this.token === null) return

    const session = this.log.find(this.token)
    const number = session === null ? null : this.book.numberOf(session)
    if (number === null) return

    this.token = null
    this.connection = number
    this.show(this.targets.world(this.book.find(number)?.row.world ?? null))
    this.aim()
    this.greet()
  }

  /**
   * Narrows everything down to the picked connection
   */
  private aim(): void {
    const entry = this.book.find(this.connection)
    if (entry !== null) this.session = entry.session

    const { session, probe } = this
    this.listen(session === null ? (entry?.row.id ?? null) : null)
    probe?.pick(session === null ? null : probe.keyOf(session))
    for (const server of this.servers.values()) server.pick(session)
  }

  /**
   * Reads the bytes of another connection
   * @param id its number, or null for none
   */
  private listen(id: number | null): void {
    if (id === this.tapped) return

    if (this.tapped !== null) this.book.untap(this.tapped)
    this.tapped = id
    if (id !== null) this.book.tap(id)
  }

  /**
   * Numbers of the world on show, or null
   */
  private view(): InspectedView | null {
    const { probe, world, book } = this
    if (probe === null || world === null) return null

    const numbers = new Map<number | null, number | null>()
    for (const session of world.internals.viewers.keys()) {
      numbers.set(probe.keyOf(session), book.numberOf(session))
    }

    const { players, ...rest } = probe.stats()
    return {
      ...rest,
      players: players.map((player: ProbedPlayer): InspectedPlayer => ({
        ...player,
        connection: numbers.get(player.key) ?? null,
      })),
    }
  }

  /**
   * Shows a world, true if it's another one
   * @param world the world, or null
   */
  private show(world: SyncWorld | null): boolean {
    if (world === this.world) return false

    this.probe?.end()
    this.world = world
    this.probe = world?.probe(this.namer) ?? null
    return true
  }

  /**
   * Tells the page what there is
   */
  private greet(): void {
    this.send({
      type: 'hello',
      worlds: this.targets.names,
      world: this.targets.nameOf(this.world),
      connection: this.connection,
      hasPackets: this.servers.size > 0,
      kinds: this.probe?.kinds ?? [],
      mapped: this.probe?.isMapped ?? false,
    })
  }

  /**
   * How every world is doing
   */
  private worlds(): InspectedWorld[] {
    return [...this.pulses].flatMap(
      ([name, pulse]: [string, WorldPulse]): InspectedWorld[] => {
        const world = this.targets.world(name)
        if (world === null) return []

        return [
          {
            name,
            players: world.watching,
            entities: world.size,
            ...pulse.take(),
          },
        ]
      },
    )
  }
}
