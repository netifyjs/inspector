import { hostname } from 'node:os'
import { basename, dirname, extname } from 'node:path'
import { isMainThread, threadId } from 'node:worker_threads'

import {
  Cluster,
  type DatagramChannel,
  type Gateway,
  type ServerChannel,
  type ShardLink,
  type ShardRouter,
  type ShardSlots,
  type WorkerGroup,
  type WorkerPool,
} from '@netifyjs/netify'

import type {
  PlayerMove,
  PlayerNamer,
  ProtocolServer,
  Session,
  SyncWorld,
} from '@netifyjs/protocol'

import { ConnectionBook } from '../../connections/index.ts'
import type {
  InspectedProcess,
  ProcessReport,
  ProcessRequest,
} from '../../report/index.ts'
import { InspectorTargets } from '../../targets/index.ts'
import { InspectorVisit } from '../../visit/index.ts'
import { MoveLog } from '../moves/index.ts'

/**
 * Where an agent's findings go
 */
export type AgentOutput = {
  /**
   * Answers an open page
   * @param visit number of the page
   * @param report what there is to say
   */
  report(visit: number, report: ProcessReport): void

  /**
   * Says the process is something else now
   * @param process what it is
   */
  describe(process: InspectedProcess): void
}

/**
 * Watches one process for the open pages
 * @class
 */
export class InspectorAgent {
  /**
   * Milliseconds between looks at the world
   */
  private static readonly pace: number = 100

  /**
   * Looks between two sets of numbers
   */
  private static readonly looks: number = 10

  /**
   * Where its findings go
   */
  private readonly output: AgentOutput

  /**
   * Everything there is to look at
   */
  private readonly targets: InspectorTargets

  /**
   * Every connection in the process
   */
  private readonly book: ConnectionBook

  /**
   * Remembers who came from another shard
   */
  private readonly log: MoveLog

  /**
   * Open pages by number
   */
  private readonly visits: Map<number, InspectorVisit>

  /**
   * When it started, in ms since 1970
   */
  private readonly started: number

  /**
   * Timer while a page is open, or null
   */
  private timer: ReturnType<typeof setInterval> | null

  /**
   * Looks since the last set of numbers
   */
  private looked: number

  /**
   * @param output where its findings go
   * @param namer names a session, or null for what its server calls it
   */
  public constructor(output: AgentOutput, namer: PlayerNamer | null) {
    this.output = output
    this.targets = new InspectorTargets()
    this.book = new ConnectionBook(this.targets, namer)
    this.log = new MoveLog((session: Session): string | null =>
      this.book.nameOf(session),
    )

    this.visits = new Map<number, InspectorVisit>()
    this.started = Date.now()
    this.timer = null
    this.looked = 0
  }

  /**
   * What this process is
   */
  public get process(): InspectedProcess {
    const { pid } = process
    const thread = isMainThread ? null : threadId
    const [link = null] = this.targets.links

    return {
      name: this.name(link),
      host: hostname(),
      pid,
      thread,
      worker: Cluster.workerId,
      shard: link?.id ?? null,
      runtime: navigator.userAgent.replace('/', ' '),
      started: this.started,
    }
  }

  /**
   * Whether a world goes by a name
   * @param name the name
   */
  public has(name: string): boolean {
    return this.targets.world(name) !== null
  }

  /**
   * Shows a world
   * @param name what to call it
   * @param world the world
   */
  public addWorld(name: string, world: SyncWorld): void {
    this.targets.addWorld(name, world)
    this.refresh()
  }

  /**
   * Takes a world off the page, true if it was there
   * @param name what it's called
   */
  public deleteWorld(name: string): boolean {
    if (!this.targets.deleteWorld(name)) return false

    this.refresh()
    return true
  }

  /**
   * Counts a server's packets
   * @param server the server
   */
  public addServer(server: ProtocolServer): void {
    this.targets.addServer(server)
    this.refresh()
  }

  /**
   * Shows the connections of a listener
   * @param listener the listener
   */
  public addListener(listener: ServerChannel | DatagramChannel): void {
    this.targets.listeners.add(listener)
  }

  /**
   * Shows a cluster
   * @param cluster the cluster
   */
  public addCluster(cluster: Cluster): void {
    this.targets.clusters.add(cluster)
    this.describe()
  }

  /**
   * Shows a server spread over threads
   * @param group the threads
   */
  public addGroup(group: WorkerGroup): void {
    this.targets.groups.add(group)
    this.describe()
  }

  /**
   * Shows a link to other shards
   * @param link the link
   */
  public addLink(link: ShardLink): void {
    this.targets.links.add(link)
    this.describe()
  }

  /**
   * Shows a slot table
   * @param slots the table
   */
  public addSlots(slots: ShardSlots): void {
    this.targets.slots.add(slots)
  }

  /**
   * Shows a router
   * @param router the router
   */
  public addRouter(router: ShardRouter): void {
    this.targets.routers.add(router)
  }

  /**
   * Shows a gateway
   * @param gateway the gateway
   */
  public addGateway(gateway: Gateway): void {
    this.targets.gateways.add(gateway)
  }

  /**
   * Shows a pool of worker threads
   * @param pool the pool
   */
  public addPool(pool: WorkerPool<unknown, unknown>): void {
    this.targets.pools.add(pool)
  }

  /**
   * Takes note of a player who changed shards
   * @param move the player and where they went
   */
  public addMove(move: PlayerMove): void {
    const entry = this.log.add(move)
    for (const visit of this.visits.values()) visit.moved(entry, move.session)
  }

  /**
   * Shows a page what it asked for
   * @param number number of the page
   * @param request what it wants
   */
  public ask(number: number, request: ProcessRequest): void {
    let visit = this.visits.get(number)
    if (visit === undefined) {
      visit = new InspectorVisit(
        (report: ProcessReport): void => {
          this.output.report(number, report)
        },
        this.targets,
        this.log,
        this.book,
      )

      if (this.visits.size === 0) this.book.look()
      this.visits.set(number, visit)
      visit.refresh()
      this.wake()
    }

    visit.ask(request)
  }

  /**
   * Forgets a page
   * @param number number of the page
   */
  public leave(number: number): void {
    this.visits.get(number)?.end()
    this.visits.delete(number)
    if (this.visits.size === 0) this.rest()
  }

  /**
   * Forgets every page
   */
  public end(): void {
    for (const number of [...this.visits.keys()]) this.leave(number)
  }

  /**
   * Starts the timer
   */
  private wake(): void {
    this.timer ??= setInterval((): void => {
      this.look()
    }, InspectorAgent.pace)

    this.timer.unref()
  }

  /**
   * Stops the timer
   */
  private rest(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    this.book.end()
  }

  /**
   * Sends every page what's new
   */
  private look(): void {
    this.looked += 1
    const full = this.looked >= InspectorAgent.looks
    if (full) {
      this.looked = 0
      if (this.targets.tidy()) this.refresh()
      this.book.look()
    }

    for (const visit of this.visits.values()) {
      visit.sendLive()
      if (full) visit.sendStats()
    }
  }

  /**
   * Tells every page the worlds changed
   */
  private refresh(): void {
    for (const visit of this.visits.values()) visit.refresh()
  }

  /**
   * Says what the process is now
   */
  private describe(): void {
    this.output.describe(this.process)
  }

  /**
   * What to call this process
   * @param link its link to other shards, or null
   */
  private name(link: ShardLink | null): string {
    if (link !== null) return `shard ${String(link.id)}`

    const { workerId } = Cluster
    const kind = isMainThread ? 'worker' : 'thread'
    if (workerId !== null) return `${kind} ${String(workerId)}`
    if (!isMainThread) return `thread ${String(threadId)}`
    if (this.targets.clusters.size > 0) return 'cluster'

    const path = process.argv[1] ?? 'server'
    const file = basename(path, extname(path))
    return file === 'index' ? basename(dirname(path)) : file
  }
}
