import type { SyncWorld, WorldPulse } from '@netifyjs/protocol'

import type { ConnectionBook } from '../connections/book/index.ts'
import { ProcessGauge } from '../gauge/index.ts'
import type { InspectedWorld, InspectorStats } from '../report/index.ts'
import { ScalingGauge } from '../scaling/index.ts'
import type { InspectorTargets } from '../targets/index.ts'

/**
 * Numbers every page gets
 */
export type InspectedTotals = Pick<
  InspectorStats,
  'server' | 'worlds' | 'threads' | 'scaling'
>

/**
 * A world and what counts it
 */
type Counted = {
  /**
   * The world
   */
  readonly world: WeakRef<SyncWorld>

  /**
   * Counts its ticks and bytes
   */
  readonly pulse: WorldPulse
}

/**
 * Measures what every page gets, once for all of them
 * @class
 */
export class ProcessTotals {
  /**
   * Everything there is to look at
   */
  private readonly targets: InspectorTargets

  /**
   * Every connection in the process
   */
  private readonly book: ConnectionBook

  /**
   * Reads how the process is doing
   */
  private readonly gauge: ProcessGauge

  /**
   * Reads how it works with others
   */
  private readonly scaling: ScalingGauge

  /**
   * Counted worlds by name
   */
  private readonly worlds: Map<string, Counted>

  /**
   * @param targets everything there is to look at
   * @param book every connection in the process
   */
  public constructor(targets: InspectorTargets, book: ConnectionBook) {
    this.targets = targets
    this.book = book
    this.gauge = new ProcessGauge()
    this.scaling = new ScalingGauge()
    this.worlds = new Map<string, Counted>()
    this.refresh()
  }

  /**
   * Starts on new worlds and lets go of old ones
   */
  public refresh(): void {
    for (const [name, { world, pulse }] of this.worlds) {
      const now = this.targets.world(name)
      if (now !== null && now === world.deref()) continue

      pulse.end()
      this.worlds.delete(name)
    }

    for (const name of this.targets.names) {
      const world = this.targets.world(name)
      if (world === null || this.worlds.has(name)) continue

      const pulse = world.pulse()
      this.worlds.set(name, { world: new WeakRef<SyncWorld>(world), pulse })
    }
  }

  /**
   * Numbers since the last time
   */
  public read(): InspectedTotals {
    return {
      server: this.gauge.read(this.book.traffic()),
      worlds: [...this.worlds].flatMap(
        ([name, { world, pulse }]: [string, Counted]): InspectedWorld[] => {
          const { watching: players, size: entities } = world.deref() ?? {}
          return players === undefined || entities === undefined
            ? []
            : [{ name, players, entities, ...pulse.take() }]
        },
      ),
      threads: this.book.threads,
      scaling: this.scaling.read(this.targets),
    }
  }

  /**
   * Stops measuring
   */
  public end(): void {
    for (const { pulse } of this.worlds.values()) pulse.end()
    this.worlds.clear()
  }
}
