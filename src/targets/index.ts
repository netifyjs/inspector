import type {
  Cluster,
  DatagramChannel,
  Gateway,
  ServerChannel,
  ShardLink,
  ShardRouter,
  ShardSlots,
  WorkerGroup,
  WorkerPool,
} from '@netifyjs/netify'

import type { ProtocolServer, Session, SyncWorld } from '@netifyjs/protocol'

import { LooseSet } from '../loose/index.ts'

/**
 * Everything there is to look at
 * @class
 */
export class InspectorTargets {
  /**
   * Things to have before it looks for closed ones on its own
   */
  private static readonly least: number = 64

  /**
   * Worlds by name
   */
  private readonly worlds: Map<string, WeakRef<SyncWorld>>

  /**
   * Servers in the order they came
   */
  private readonly servers: Set<ProtocolServer>

  /**
   * Everything that listens
   */
  public readonly listeners: Set<ServerChannel | DatagramChannel>

  /**
   * Clusters started here
   */
  public readonly clusters: LooseSet<Cluster>

  /**
   * Links to other shards
   */
  public readonly links: LooseSet<ShardLink>

  /**
   * Slot tables
   */
  public readonly slots: LooseSet<ShardSlots>

  /**
   * Routers
   */
  public readonly routers: LooseSet<ShardRouter>

  /**
   * Gateways
   */
  public readonly gateways: LooseSet<Gateway>

  /**
   * Pools of worker threads
   */
  public readonly pools: LooseSet<WorkerPool<unknown, unknown>>

  /**
   * Servers spread over threads
   */
  public readonly groups: LooseSet<WorkerGroup>

  /**
   * Things to have before the next look
   */
  private limit: number

  /**
   * Starts with nothing
   */
  public constructor() {
    this.limit = InspectorTargets.least
    this.worlds = new Map<string, WeakRef<SyncWorld>>()
    this.servers = new Set<ProtocolServer>()
    this.listeners = new Set<ServerChannel | DatagramChannel>()
    this.clusters = new LooseSet<Cluster>()
    this.links = new LooseSet<ShardLink>()
    this.slots = new LooseSet<ShardSlots>()
    this.routers = new LooseSet<ShardRouter>()
    this.gateways = new LooseSet<Gateway>()
    this.pools = new LooseSet<WorkerPool<unknown, unknown>>()
    this.groups = new LooseSet<WorkerGroup>()
  }

  /**
   * Names of the worlds
   */
  public get names(): string[] {
    return [...this.worlds.keys()]
  }

  /**
   * Every server
   */
  public get listening(): readonly ProtocolServer[] {
    return [...this.servers]
  }

  /**
   * A world by name, or null
   * @param name its name, or null
   */
  public world(name: string | null): SyncWorld | null {
    return name === null ? null : (this.worlds.get(name)?.deref() ?? null)
  }

  /**
   * Name of a world, or null
   * @param world the world, or null
   */
  public nameOf(world: SyncWorld | null): string | null {
    for (const name of this.worlds.keys()) {
      if (world !== null && this.world(name) === world) return name
    }

    return null
  }

  /**
   * Name of the world each session watches
   */
  public watchers(): ReadonlyMap<Session, string> {
    const watchers = new Map<Session, string>()
    for (const name of this.worlds.keys()) {
      for (const session of this.world(name)?.internals.viewers.keys() ?? []) {
        watchers.set(session, name)
      }
    }

    return watchers
  }

  /**
   * Server a listener belongs to, or null without a protocol
   * @param listener the listener
   */
  public serverOf(
    listener: ServerChannel | DatagramChannel,
  ): ProtocolServer | null {
    const isTheirs = ({ tcp, websocket, udp }: ProtocolServer): boolean =>
      [tcp, websocket, udp?.channel].includes(listener)

    return [...this.servers].find(isTheirs) ?? null
  }

  /**
   * Server a session is on, or null
   * @param session who it is
   */
  public serverFor(session: Session): ProtocolServer | null {
    for (const server of this.servers) {
      if (server.protocol === session.protocol) return server
    }

    return null
  }

  /**
   * Adds a world
   * @param name what to call it
   * @param world the world
   */
  public addWorld(name: string, world: SyncWorld): void {
    if (this.world(name) !== null) {
      throw new Error('World name is already used')
    }

    this.worlds.set(name, new WeakRef<SyncWorld>(world))
  }

  /**
   * Takes a world out, true if it was there
   * @param name what it's called
   */
  public deleteWorld(name: string): boolean {
    return this.worlds.delete(name)
  }

  /**
   * Adds a server
   * @param server the server
   */
  public addServer(server: ProtocolServer): void {
    this.servers.add(server)
    for (const listener of [
      server.tcp,
      server.websocket,
      server.udp?.channel,
    ]) {
      if (listener != null) this.listeners.add(listener)
    }
  }

  /**
   * Drops what closed or went away, true if a world or server did
   */
  public tidy(): boolean {
    this.links.sweep(({ isOpen }: ShardLink): boolean => isOpen)
    this.slots.sweep(({ link }: ShardSlots): boolean => link.isOpen)
    this.routers.sweep(({ isOpen }: ShardRouter): boolean => isOpen)
    this.gateways.sweep(({ isOpen }: Gateway): boolean => isOpen)
    this.pools.sweep(
      ({ isOpen }: WorkerPool<unknown, unknown>): boolean => isOpen,
    )

    this.clusters.sweep()
    this.groups.sweep()

    for (const listener of this.listeners) {
      if (InspectorTargets.isGone(listener)) this.listeners.delete(listener)
    }

    const before = this.worlds.size + this.servers.size
    for (const server of this.servers) {
      if (InspectorTargets.isClosed(server)) this.servers.delete(server)
    }

    for (const name of this.names) {
      if (this.world(name) === null) this.worlds.delete(name)
    }

    return this.worlds.size + this.servers.size !== before
  }

  /**
   * Tidies up each time there's twice as much, true if a world or server went
   */
  public grow(): boolean {
    if (this.size < this.limit) return false

    const isLess = this.tidy()
    this.limit = Math.max(InspectorTargets.least, this.size * 2)
    return isLess
  }

  /**
   * How much there is to look at
   */
  private get size(): number {
    return [
      this.worlds,
      this.servers,
      this.listeners,
      this.clusters,
      this.groups,
      this.links,
      this.slots,
      this.routers,
      this.gateways,
      this.pools,
    ].reduce((sum: number, { size }): number => sum + size, 0)
  }

  /**
   * Whether every listener of a server is gone
   * @param server the server
   */
  private static isClosed({ tcp, websocket, udp }: ProtocolServer): boolean {
    return [tcp, websocket, udp?.channel].every(
      (listener): boolean =>
        listener == null || InspectorTargets.isGone(listener),
    )
  }

  /**
   * Whether a listener stopped and everyone left
   * @param listener the listener
   */
  private static isGone(listener: ServerChannel | DatagramChannel): boolean {
    return 'connections' in listener
      ? !listener.isOpen && listener.connections === 0
      : !listener.isActive
  }
}
