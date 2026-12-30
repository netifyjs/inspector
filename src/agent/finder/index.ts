import { subscribe } from 'node:diagnostics_channel'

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

import type { PlayerMove, ProtocolServer, SyncWorld } from '@netifyjs/protocol'

import type { AgentLine } from '../line/index.ts'

/**
 * Finds what a process opens and shows it on the page
 * @class
 */
export class TargetFinder {
  /**
   * Connection to the inspector
   */
  private readonly line: AgentLine

  /**
   * Worlds found so far
   */
  private found: number

  /**
   * @param line connection to the inspector
   */
  public constructor(line: AgentLine) {
    this.line = line
    this.found = 0
  }

  /**
   * Starts looking
   */
  public start(): void {
    const { agent } = this.line
    agent.start()

    this.watch('world', (world: unknown): void => {
      if (TargetFinder.isProbed(world)) this.show(world as SyncWorld)
    })

    this.watch('server', (server: unknown): void => {
      if (TargetFinder.isProbed(server)) {
        agent.addServer(server as ProtocolServer)
      }
    })

    this.watch('listener', (listener: unknown): void => {
      if (TargetFinder.isProbed(listener)) {
        agent.addListener(listener as ServerChannel | DatagramChannel)
      }
    })

    this.watch('cluster', (cluster: unknown): void => {
      agent.addCluster(cluster as Cluster)
    })

    this.watch('group', (group: unknown): void => {
      agent.addGroup(group as WorkerGroup)
    })

    this.watch('link', (link: unknown): void => {
      agent.addLink(link as ShardLink)
    })

    this.watch('slots', (slots: unknown): void => {
      agent.addSlots(slots as ShardSlots)
    })

    this.watch('router', (router: unknown): void => {
      agent.addRouter(router as ShardRouter)
    })

    this.watch('gateway', (gateway: unknown): void => {
      agent.addGateway(gateway as Gateway)
    })

    this.watch('pool', (pool: unknown): void => {
      agent.addPool(pool as WorkerPool<unknown, unknown>)
    })

    this.watch('move', (move: unknown): void => {
      agent.addMove(move as PlayerMove)
    })
  }

  /**
   * Connects to the inspector once something of a kind turns up
   * @param kind the kind
   * @param show shows it
   */
  private watch(kind: string, show: (value: unknown) => void): void {
    subscribe(`netifyjs:${kind}`, (value: unknown): void => {
      show(value)
      this.line.open()
    })
  }

  /**
   * Puts a world on the page
   * @param world the world
   */
  private show(world: SyncWorld): void {
    this.found += 1
    const { agent } = this.line
    const name = world.name ?? `world ${String(this.found)}`

    let free = name
    for (let number = 2; agent.has(free); number++) {
      free = `${name} ${String(number)}`
    }

    agent.addWorld(free, world)
  }

  /**
   * Whether the page can measure something
   * @param value what was announced
   */
  private static isProbed(value: unknown): boolean {
    return (
      typeof value === 'object' &&
      value !== null &&
      'probe' in value &&
      typeof value.probe === 'function'
    )
  }
}
