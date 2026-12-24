import type {
  Cluster,
  ClusterWorker,
  Gateway,
  ShardConnection,
  ShardLink,
  ShardRouter,
  ShardSlots,
  WorkerGroup,
  WorkerPool,
} from '@netifyjs/netify'

import type { InspectorTargets } from '../targets/index.ts'

/**
 * A cluster and its workers
 */
export type InspectedCluster = {
  /**
   * Workers it should have
   */
  readonly size: number

  /**
   * Workers restarted after a crash
   */
  readonly restarts: number

  /**
   * The worker in each slot
   */
  readonly workers: readonly ClusterWorker[]
}

/**
 * A server spread over threads
 */
export type InspectedGroup = {
  /**
   * Threads it should have
   */
  readonly size: number

  /**
   * Threads running now
   */
  readonly alive: number

  /**
   * Threads restarted after a crash
   */
  readonly restarts: number
}

/**
 * A shard's link to the others
 */
export type InspectedLink = {
  /**
   * This shard
   */
  readonly shard: number

  /**
   * Every shard it knows about, this one included
   */
  readonly members: readonly number[]

  /**
   * Whether it lost its place in the cluster
   */
  readonly isFenced: boolean

  /**
   * Messages sent a second
   */
  readonly sent: number

  /**
   * Messages received a second
   */
  readonly received: number

  /**
   * Requests a second
   */
  readonly requests: number

  /**
   * Requests that failed a second
   */
  readonly failures: number

  /**
   * Messages dropped a second
   */
  readonly shed: number

  /**
   * Players waiting to arrive somewhere else
   */
  readonly departing: number

  /**
   * Players who moved out since it opened
   */
  readonly moved: number

  /**
   * Players nobody picked up since it opened
   */
  readonly expired: number

  /**
   * Connections to the others, with bytes a second
   */
  readonly connections: readonly ShardConnection[]
}

/**
 * A shard's part of a slot table
 */
export type InspectedSlots = {
  /**
   * What the table is called
   */
  readonly name: string

  /**
   * This shard
   */
  readonly shard: number

  /**
   * Slots it holds
   */
  readonly held: number

  /**
   * Slots on their way out
   */
  readonly moving: number

  /**
   * Slots that moved out since it opened
   */
  readonly sent: number

  /**
   * Slots that moved in since it opened
   */
  readonly received: number
}

/**
 * A gateway and its topics
 */
export type InspectedGateway = {
  /**
   * Topics someone here listens to
   */
  readonly topics: number

  /**
   * Connections listening
   */
  readonly channels: number

  /**
   * Publishes a second
   */
  readonly published: number

  /**
   * Frames delivered a second
   */
  readonly delivered: number

  /**
   * Frames dropped a second
   */
  readonly dropped: number
}

/**
 * A router and what goes through it
 */
export type InspectedRouter = {
  /**
   * Requests asked here a second
   */
  readonly asked: number

  /**
   * Requests handled here a second
   */
  readonly answered: number

  /**
   * Extra tries a second
   */
  readonly retries: number

  /**
   * Requests and scattered parts that failed a second
   */
  readonly failures: number

  /**
   * Messages sent a second
   */
  readonly sent: number

  /**
   * Messages delivered here a second
   */
  readonly received: number

  /**
   * Messages lost a second
   */
  readonly dropped: number

  /**
   * Messages waiting for a slot
   */
  readonly held: number

  /**
   * Calls to every shard a second
   */
  readonly scattered: number
}

/**
 * A pool of worker threads
 */
export type InspectedPool = {
  /**
   * Threads up now
   */
  readonly threads: number

  /**
   * Jobs on a thread
   */
  readonly running: number

  /**
   * Jobs waiting for one
   */
  readonly queued: number

  /**
   * Whether it turns jobs away
   */
  readonly isFull: boolean

  /**
   * Jobs done a second
   */
  readonly completed: number

  /**
   * Jobs that failed a second
   */
  readonly failed: number

  /**
   * Threads restarted since it opened
   */
  readonly restarts: number
}

/**
 * How a process works with others
 */
export type InspectedScaling = {
  /**
   * Clusters it started
   */
  readonly clusters: readonly InspectedCluster[]

  /**
   * Servers it spread over threads
   */
  readonly groups: readonly InspectedGroup[]

  /**
   * Its links to other shards
   */
  readonly links: readonly InspectedLink[]

  /**
   * Its part of each slot table
   */
  readonly slots: readonly InspectedSlots[]

  /**
   * Its routers
   */
  readonly routers: readonly InspectedRouter[]

  /**
   * Its gateways
   */
  readonly gateways: readonly InspectedGateway[]

  /**
   * Its worker pools
   */
  readonly pools: readonly InspectedPool[]
}

/**
 * Reads how a process works with others
 * @class
 */
export class ScalingGauge {
  /**
   * Totals at the last reading by owner and name
   */
  private totals: Map<object, Map<string, number>>

  /**
   * Totals of this reading
   */
  private fresh: Map<object, Map<string, number>>

  /**
   * Moment of the last reading
   */
  private since: number

  /**
   * Turns a difference into a rate
   */
  private scale: number

  /**
   * Starts from now
   */
  public constructor() {
    this.totals = new Map<object, Map<string, number>>()
    this.fresh = new Map<object, Map<string, number>>()
    this.since = performance.now()
    this.scale = 1
  }

  /**
   * How it's been since the last reading
   * @param targets everything in the process
   */
  public read(targets: InspectorTargets): InspectedScaling {
    const now = performance.now()
    this.scale = 1000 / Math.max(1, now - this.since)
    this.since = now
    this.fresh = new Map<object, Map<string, number>>()

    const scaling: InspectedScaling = {
      clusters: [...targets.clusters].map(
        (cluster: Cluster): InspectedCluster => ScalingGauge.cluster(cluster),
      ),
      groups: [...targets.groups].map((group: WorkerGroup): InspectedGroup => ({
        size: group.size,
        ...group.stats,
      })),
      links: [...targets.links].map((link: ShardLink): InspectedLink =>
        this.link(link),
      ),
      slots: [...targets.slots].map((slots: ShardSlots): InspectedSlots =>
        ScalingGauge.slots(slots),
      ),
      routers: [...targets.routers].map(
        (router: ShardRouter): InspectedRouter => this.router(router),
      ),
      gateways: [...targets.gateways].map(
        (gateway: Gateway): InspectedGateway => this.gateway(gateway),
      ),
      pools: [...targets.pools].map(
        (pool: WorkerPool<unknown, unknown>): InspectedPool => this.pool(pool),
      ),
    }

    this.totals = this.fresh
    return scaling
  }

  /**
   * Reads a link
   * @param link the link
   */
  private link(link: ShardLink): InspectedLink {
    const { stats, members } = link

    return {
      shard: link.id,
      members: members.ids,
      isFenced: members.isFenced,
      sent: this.rate(link, 'sent', stats.sent),
      received: this.rate(link, 'received', stats.received),
      requests: this.rate(link, 'requests', stats.requests),
      failures: this.rate(link, 'failures', stats.failures),
      shed: this.rate(link, 'shed', stats.shed),
      departing: stats.departing,
      moved: stats.claimed,
      expired: stats.expired,
      connections: members.connections.map(
        (one: ShardConnection): ShardConnection => ({
          ...one,
          bytes: this.rate(link, `to ${String(one.shard)}`, one.bytes),
        }),
      ),
    }
  }

  /**
   * Reads a router
   * @param router the router
   */
  private router(router: ShardRouter): InspectedRouter {
    const { stats } = router

    return {
      asked: this.rate(router, 'asked', stats.asked),
      answered: this.rate(router, 'answered', stats.answered),
      retries: this.rate(router, 'retries', stats.retries),
      failures: this.rate(router, 'failures', stats.failures),
      sent: this.rate(router, 'sent', stats.sent),
      received: this.rate(router, 'received', stats.received),
      dropped: this.rate(router, 'dropped', stats.dropped),
      held: stats.held,
      scattered: this.rate(router, 'scattered', stats.scattered),
    }
  }

  /**
   * Reads a gateway
   * @param gateway the gateway
   */
  private gateway(gateway: Gateway): InspectedGateway {
    const { topics, channels, published, delivered, dropped } = gateway.stats

    return {
      topics,
      channels,
      published: this.rate(gateway, 'published', published),
      delivered: this.rate(gateway, 'delivered', delivered),
      dropped: this.rate(gateway, 'dropped', dropped),
    }
  }

  /**
   * Reads a pool
   * @param pool the pool
   */
  private pool(pool: WorkerPool<unknown, unknown>): InspectedPool {
    const { stats, isFull } = pool

    return {
      ...stats,
      isFull,
      completed: this.rate(pool, 'completed', stats.completed),
      failed: this.rate(pool, 'failed', stats.failed),
    }
  }

  /**
   * How much a total grew in a second
   * @param owner what it's counted on
   * @param name which total it is
   * @param total what it is now
   */
  private rate(owner: object, name: string, total: number): number {
    const totals = this.fresh.get(owner) ?? new Map<string, number>()
    totals.set(name, total)
    this.fresh.set(owner, totals)

    const last = this.totals.get(owner)?.get(name) ?? total
    return (total < last ? total : total - last) * this.scale
  }

  /**
   * Reads a cluster
   * @param cluster the cluster
   */
  private static cluster(cluster: Cluster): InspectedCluster {
    return {
      size: cluster.size,
      restarts: cluster.stats.restarts,
      workers: cluster.workers,
    }
  }

  /**
   * Reads a slot table
   * @param slots the table
   */
  private static slots(slots: ShardSlots): InspectedSlots {
    const { held, moving, sent, received } = slots.stats
    return {
      name: slots.name,
      shard: slots.link.id,
      held,
      moving,
      sent,
      received,
    }
  }
}
