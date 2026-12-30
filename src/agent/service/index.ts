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
import { ProcessDiary } from '../../diary/service/index.ts'
import { ProcessorRecorder } from '../../profile/recorder/index.ts'
import { LensPool } from '../../lens/pool/index.ts'
import { PacketLens } from '../../lens/packets/index.ts'
import { WorldLens } from '../../lens/world/index.ts'
import type {
  InspectedProcess,
  ProcessNews,
  ProcessProfile,
  ProcessReport,
  ProcessRequest,
} from '../../report/index.ts'
import { InspectorTargets } from '../../targets/index.ts'
import { ProcessTotals } from '../../totals/index.ts'
import { InspectorVisit, type VisitTools } from '../../visit/index.ts'
import { MoveLog } from '../moves/index.ts'

/**
 * Where an agent's findings go
 */
export type AgentOutput = {
  /**
   * Answers open pages
   * @param visits numbers of the pages
   * @param report what there is to say
   */
  report(visits: readonly number[], report: ProcessReport): void

  /**
   * Whether too much is waiting already
   */
  isBacked(): boolean

  /**
   * Says the process is something else now
   * @param process what it is
   */
  describe(process: InspectedProcess): void

  /**
   * Passes on what happened in the last second
   * @param news what happened
   */
  tell(news: ProcessNews): void

  /**
   * Keeps the last words of a crash
   * @param news what happened since the last second
   */
  crash(news: ProcessNews): void

  /**
   * Passes on a recording
   * @param visit number of the page that asked
   * @param profile the recording
   */
  recorded(visit: number, profile: ProcessProfile): void
}

/**
 * A report and the pages that get it
 */
type Answer = {
  /**
   * What there is to say
   */
  readonly report: ProcessReport

  /**
   * Numbers of the pages
   */
  readonly visits: number[]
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
   * Looks so far
   */
  private round: number

  /**
   * What the open pages share
   */
  private readonly tools: VisitTools

  /**
   * Measures what every page gets, or null while none is open
   */
  private totals: ProcessTotals | null

  /**
   * What it last said the process is
   */
  private described: string

  /**
   * Writes down what happens, or null
   */
  private diary: ProcessDiary | null

  /**
   * Records processor time
   */
  private readonly recorder: ProcessorRecorder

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
    this.round = 0
    this.totals = null
    this.described = ''
    this.diary = null
    this.recorder = new ProcessorRecorder()
    this.tools = {
      targets: this.targets,
      log: this.log,
      book: this.book,
      worlds: new LensPool<SyncWorld, WorldLens>(
        (world: SyncWorld, session: Session | null): WorldLens =>
          new WorldLens(world, session, this.book),
      ),
      packets: new LensPool<ProtocolServer, PacketLens>(
        (server: ProtocolServer, session: Session | null): PacketLens =>
          new PacketLens(server, session, (one: Session): string | null =>
            this.book.nameOf(one),
          ),
      ),
    }
  }

  /**
   * What this process is
   */
  public get process(): InspectedProcess {
    const { pid } = process
    const thread = isMainThread ? null : threadId
    const [first] = this.targets.links.entries
    const link = first?.[1] ?? null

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
   * Starts writing down what happens
   */
  public start(): void {
    this.diary ??= new ProcessDiary(this.book, this.output)
  }

  /**
   * Stops writing it down
   */
  public stop(): void {
    this.diary?.end()
    this.diary = null
  }

  /**
   * Records where the processor time goes
   * @param visit number of the page that asked
   * @param seconds how long
   */
  public async record(visit: number, seconds: number): Promise<void> {
    this.output.recorded(visit, await this.recorder.record(seconds))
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
    this.targets.grow()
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
    this.targets.grow()
    this.targets.addServer(server)
    this.refresh()
  }

  /**
   * Shows the connections of a listener
   * @param listener the listener
   */
  public addListener(listener: ServerChannel | DatagramChannel): void {
    this.tidy()
    this.targets.listeners.add(listener)
  }

  /**
   * Shows a cluster
   * @param cluster the cluster
   */
  public addCluster(cluster: Cluster): void {
    this.tidy()
    this.targets.clusters.add(cluster)
    this.describe()
  }

  /**
   * Shows a server spread over threads
   * @param group the threads
   */
  public addGroup(group: WorkerGroup): void {
    this.tidy()
    this.targets.groups.add(group)
    this.describe()
  }

  /**
   * Shows a link to other shards
   * @param link the link
   */
  public addLink(link: ShardLink): void {
    this.tidy()
    this.targets.links.add(link)
    this.describe()
  }

  /**
   * Shows a slot table
   * @param slots the table
   */
  public addSlots(slots: ShardSlots): void {
    this.tidy()
    this.targets.slots.add(slots)
  }

  /**
   * Shows a router
   * @param router the router
   */
  public addRouter(router: ShardRouter): void {
    this.tidy()
    this.targets.routers.add(router)
  }

  /**
   * Shows a gateway
   * @param gateway the gateway
   */
  public addGateway(gateway: Gateway): void {
    this.tidy()
    this.targets.gateways.add(gateway)
  }

  /**
   * Shows a pool of worker threads
   * @param pool the pool
   */
  public addPool(pool: WorkerPool<unknown, unknown>): void {
    this.tidy()
    this.targets.pools.add(pool)
  }

  /**
   * Takes note of a player who changed shards
   * @param move the player and where they went
   */
  public addMove(move: PlayerMove): void {
    if (this.visits.size === 0) return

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
      visit = new InspectorVisit((report: ProcessReport): void => {
        this.output.report([number], report)
      }, this.tools)

      if (this.visits.size === 0) {
        this.targets.tidy()
        this.describe()
        this.book.look()
      }

      this.totals ??= new ProcessTotals(this.targets, this.book)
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
    this.totals?.end()
    this.totals = null
    this.book.end()
  }

  /**
   * Sends every page what's new
   */
  private look(): void {
    this.looked += 1
    this.round += 1
    const full = this.looked >= InspectorAgent.looks
    if (full) {
      this.looked = 0
      if (this.targets.tidy()) this.refresh()
      this.describe()
      this.book.look()
    }

    for (const visit of this.visits.values()) visit.find()
    if (!this.output.isBacked()) {
      this.answer((visit): ProcessReport | null => visit.live(this.round))
    }

    const totals = full ? this.totals?.read() : undefined
    if (totals === undefined) return

    this.answer((visit): ProcessReport => visit.stats(this.round, totals))
  }

  /**
   * Sends each page its report, and equal ones once
   * @param read reads what a page gets, or null for nothing
   */
  private answer(read: (visit: InspectorVisit) => ProcessReport | null): void {
    const answers: Answer[] = []
    for (const [number, visit] of this.visits) {
      const report = read(visit)
      if (report === null) continue

      const equal = answers.find((one: Answer): boolean =>
        InspectorAgent.isSame(one.report, report),
      )
      if (equal === undefined) answers.push({ report, visits: [number] })
      else equal.visits.push(number)
    }

    for (const { report, visits } of answers) this.output.report(visits, report)
  }

  /**
   * Tells every page the worlds changed
   */
  private refresh(): void {
    this.totals?.refresh()
    for (const visit of this.visits.values()) visit.refresh()
  }

  /**
   * Looks for closed things once in a while
   */
  private tidy(): void {
    if (this.targets.grow()) this.refresh()
  }

  /**
   * Says what the process is after a change
   */
  private describe(): void {
    const { process } = this
    const text = JSON.stringify(process)
    if (text === this.described) return

    this.described = text
    this.output.describe(process)
  }

  /**
   * Whether two reports have the same parts
   * @param left one of them
   * @param right the other
   */
  private static isSame(left: ProcessReport, right: ProcessReport): boolean {
    const parts = new Map<string, unknown>(Object.entries(right))
    return Object.entries(left).every(
      ([name, part]: [string, unknown]): boolean =>
        InspectorAgent.isShared(part, parts.get(name)),
    )
  }

  /**
   * Whether two parts are one and the same
   * @param left one of them
   * @param right the other
   */
  private static isShared(left: unknown, right: unknown): boolean {
    if (!Array.isArray(left) || !Array.isArray(right)) return left === right

    return (
      left.length === right.length &&
      left.every((item: unknown, index): boolean => item === right[index])
    )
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
