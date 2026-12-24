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

/**
 * Everything there is to look at, without keeping worlds alive
 * @class
 */
export class InspectorTargets {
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
  public readonly clusters: Set<Cluster>

  /**
   * Links to other shards
   */
  public readonly links: Set<ShardLink>

  /**
   * Slot tables
   */
  public readonly slots: Set<ShardSlots>

  /**
   * Routers
   */
  public readonly routers: Set<ShardRouter>

  /**
   * Gateways
   */
  public readonly gateways: Set<Gateway>

  /**
   * Pools of worker threads
   */
  public readonly pools: Set<WorkerPool<unknown, unknown>>

  /**
   * Servers spread over threads
   */
  public readonly groups: Set<WorkerGroup>

  /**
   * Starts with nothing
   */
  public constructor() {
    this.worlds = new Map<string, WeakRef<SyncWorld>>()
    this.servers = new Set<ProtocolServer>()
    this.listeners = new Set<ServerChannel | DatagramChannel>()
    this.clusters = new Set<Cluster>()
    this.links = new Set<ShardLink>()
    this.slots = new Set<ShardSlots>()
    this.routers = new Set<ShardRouter>()
    this.gateways = new Set<Gateway>()
    this.pools = new Set<WorkerPool<unknown, unknown>>()
    this.groups = new Set<WorkerGroup>()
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
   * Drops what closed or went away, true if a world did
   */
  public tidy(): boolean {
    for (const link of this.links) if (!link.isOpen) this.links.delete(link)
    for (const slots of this.slots) {
      if (!slots.link.isOpen) this.slots.delete(slots)
    }

    for (const router of this.routers) {
      if (!router.isOpen) this.routers.delete(router)
    }

    for (const listener of this.listeners) {
      if (InspectorTargets.isGone(listener)) this.listeners.delete(listener)
    }

    const before = this.worlds.size
    for (const name of this.names) {
      if (this.world(name) === null) this.worlds.delete(name)
    }

    return this.worlds.size !== before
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
