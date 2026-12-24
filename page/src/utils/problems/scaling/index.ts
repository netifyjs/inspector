import type { ClusterWorker, ShardConnection } from '@netifyjs/netify'

import type {
  InspectedCluster,
  InspectedGateway,
  InspectedLink,
  InspectedPool,
  InspectedRouter,
} from '../../../../../src/scaling/index.ts'
import type { InspectedThread } from '../../../../../src/report/index.ts'
import type { FleetPart } from '../../../types/fleet/index.ts'
import type { Problem } from '../../../types/problem/index.ts'
import { Amount } from '../../amount/index.ts'

/**
 * Looks for things worth fixing between processes
 * @class
 */
export class ScalingProblems {
  /**
   * Bytes waiting for another shard that are too many
   */
  private static readonly backlog: number = 1024 * 1024

  /**
   * Failed dials in a row that are too many
   */
  private static readonly dials: number = 3

  /**
   * Milliseconds a worker may take to get ready
   */
  private static readonly start: number = 10_000

  /**
   * Share of a core that leaves no room
   */
  private static readonly full: number = 0.95

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Everything that stands out in a process
   * @param part the process and its numbers
   */
  public static find(part: FleetPart): Problem[] {
    const { name } = part.member
    const { clusters, links, routers, gateways, pools } = part.stats.scaling

    return [
      ...part.stats.threads.flatMap((one: InspectedThread): Problem[] =>
        ScalingProblems.thread(name, one),
      ),
      ...clusters.flatMap((one: InspectedCluster): Problem[] =>
        ScalingProblems.cluster(one),
      ),
      ...links.flatMap((one: InspectedLink): Problem[] =>
        ScalingProblems.link(name, one),
      ),
      ...routers.flatMap((one: InspectedRouter): Problem[] =>
        ScalingProblems.router(name, one),
      ),
      ...gateways.flatMap((one: InspectedGateway): Problem[] =>
        ScalingProblems.gateway(name, one),
      ),
      ...pools.flatMap((one: InspectedPool): Problem[] =>
        ScalingProblems.pool(name, one),
      ),
    ]
  }

  /**
   * Connection threads that are down or out of room
   * @param name the process
   * @param thread the thread
   */
  private static thread(name: string, thread: InspectedThread): Problem[] {
    const { number, server, isRunning, load } = thread
    const title = `Thread ${String(number)} of ${server} on ${name}`
    if (!isRunning) {
      return [ScalingProblems.of(`${title} is down`, 'Netify starts it again')]
    }

    if ((load ?? 0) < ScalingProblems.full) return []

    return [
      ScalingProblems.of(
        `${title} is flat out`,
        'A higher threads number spreads the connections further',
      ),
    ]
  }

  /**
   * Workers that aren't running
   * @param cluster the cluster
   */
  private static cluster(cluster: InspectedCluster): Problem[] {
    return cluster.workers.flatMap((worker: ClusterWorker): Problem[] => {
      const name = `worker ${String(worker.index)}`
      if (worker.pid === null) {
        return [
          ScalingProblems.of(
            `${name} is down`,
            'The cluster starts it again, slower after each crash',
          ),
        ]
      }

      if (worker.isReady || worker.age < ScalingProblems.start) return []

      return [
        ScalingProblems.of(
          `${name} isn't ready`,
          `It's been ${Amount.age(worker.age)}. Cluster.ready() says it is`,
        ),
      ]
    })
  }

  /**
   * Shards that can't talk to each other
   * @param name the process
   * @param link its link
   */
  private static link(name: string, link: InspectedLink): Problem[] {
    const problems: Problem[] = []
    if (link.isFenced) {
      problems.push(
        ScalingProblems.of(
          `${name} lost its place`,
          'Another process has its id, or discovery was out of reach',
        ),
      )
    }

    if (link.shed > 0) {
      problems.push(
        ScalingProblems.of(
          `${name} drops messages`,
          `${Amount.count(link.shed)} a second to shards that are down or behind`,
        ),
      )
    }

    if (link.failures > 0) {
      problems.push(
        ScalingProblems.of(
          `Requests from ${name} fail`,
          `${Amount.count(link.failures)} a second`,
        ),
      )
    }

    return [
      ...problems,
      ...link.connections.flatMap((one: ShardConnection): Problem[] => {
        const other = `shard ${String(one.shard)}`
        if (one.failures >= ScalingProblems.dials) {
          return [
            ScalingProblems.of(
              `${name} can't reach ${other}`,
              `${Amount.count(one.failures)} tries in a row at ${one.address}`,
            ),
          ]
        }

        if (one.pending < ScalingProblems.backlog) return []

        return [
          ScalingProblems.of(
            `${other} can't keep up with ${name}`,
            `${Amount.size(one.pending)} are waiting`,
          ),
        ]
      }),
    ]
  }

  /**
   * Routers that lose things
   * @param name the process
   * @param router its router
   */
  private static router(name: string, router: InspectedRouter): Problem[] {
    const problems: Problem[] = []
    if (router.dropped > 0) {
      problems.push(
        ScalingProblems.of(
          `The router on ${name} drops messages`,
          `${Amount.count(router.dropped)} a second with nowhere to go`,
        ),
      )
    }

    if (router.failures > 0) {
      problems.push(
        ScalingProblems.of(
          `Routed requests from ${name} fail`,
          `${Amount.count(router.failures)} a second`,
        ),
      )
    }

    return problems
  }

  /**
   * Gateways with slow connections
   * @param name the process
   * @param gateway its gateway
   */
  private static gateway(name: string, gateway: InspectedGateway): Problem[] {
    if (gateway.dropped === 0) return []

    return [
      ScalingProblems.of(
        `The gateway on ${name} drops frames`,
        `${Amount.count(gateway.dropped)} a second for connections that are behind`,
      ),
    ]
  }

  /**
   * Pools with too much to do
   * @param name the process
   * @param pool its pool
   */
  private static pool(name: string, pool: InspectedPool): Problem[] {
    if (pool.isFull) {
      return [
        ScalingProblems.of(
          `The pool on ${name} is full`,
          'It turns new jobs away. More workers or a higher maxQueued helps',
        ),
      ]
    }

    if (pool.failed === 0) return []

    return [
      ScalingProblems.of(
        `Jobs on ${name} fail`,
        `${Amount.count(pool.failed)} a second`,
      ),
    ]
  }

  /**
   * A problem on the processes page
   * @param title what's going on
   * @param detail what it means
   */
  private static of(title: string, detail: string): Problem {
    return {
      key: title,
      title,
      detail,
      page: 'Processes',
      packet: null,
      place: null,
      connection: null,
    }
  }
}
