import type { ProbedKind, ProbedPacket } from '@netifyjs/protocol'

import type {
  InspectedView,
  SlowConnection,
} from '../../../../src/report/index.ts'
import type { FleetPart, PlacedWorld } from '../../types/fleet/index.ts'
import type { Problem } from '../../types/problem/index.ts'
import { Amount } from '../amount/index.ts'
import { Fleet } from '../fleet/index.ts'
import { ScalingProblems } from './scaling/index.ts'

/**
 * Looks for things worth fixing
 * @class
 */
export class ProblemFinder {
  /**
   * Share of the time between ticks that's too much
   */
  private static readonly busy: number = 0.5

  /**
   * Handler time in ms that holds everyone up
   */
  private static readonly slow: number = 10

  /**
   * Share of a world's bytes that makes a field worth a look
   */
  private static readonly heavy: number = 0.25

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Everything that stands out
   * @param parts every process and its numbers
   * @param kinds classes of the world on show by number
   */
  public static find(
    parts: readonly FleetPart[],
    kinds: ReadonlyMap<number, ProbedKind>,
  ): Problem[] {
    const { packets, worlds } = Fleet.sum(parts)

    return [
      ...parts.flatMap((part: FleetPart): Problem[] =>
        ScalingProblems.find(part),
      ),
      ...packets.flatMap((packet: ProbedPacket): Problem[] =>
        ProblemFinder.packet(packet),
      ),
      ...parts.flatMap((part: FleetPart): Problem[] =>
        part.stats.connections.slow.map((row: SlowConnection): Problem =>
          ProblemFinder.connection(part, row),
        ),
      ),
      ...worlds.flatMap((world: PlacedWorld): Problem[] =>
        ProblemFinder.world(world),
      ),
      ...parts.flatMap(({ stats }: FleetPart): Problem[] =>
        stats.world === null ? [] : ProblemFinder.fields(stats.world, kinds),
      ),
    ]
  }

  /**
   * Handlers that throw or take long
   * @param packet the packet they're for
   */
  private static packet(packet: ProbedPacket): Problem[] {
    const { name, failures, error, blocked } = packet
    const problems: Problem[] = []
    if (failures > 0) {
      problems.push({
        key: `fail ${name}`,
        title: `${name} threw ${Amount.count(failures)} ${failures === 1 ? 'time' : 'times'}`,
        detail: error ?? '',
        page: 'Packets',
        packet: name,
        place: null,
        connection: null,
      })
    }

    if (blocked > ProblemFinder.slow) {
      problems.push({
        key: `slow ${name}`,
        title: `${name} held everyone up for ${Amount.time(blocked)}`,
        detail: 'Its handler does that much work in one go',
        page: 'Packets',
        packet: name,
        place: null,
        connection: null,
      })
    }

    return problems
  }

  /**
   * Ticks that take too long
   * @param world the world
   */
  private static world(world: PlacedWorld): Problem[] {
    if (world.rate === 0 || world.ticks.length === 0) return []

    const gap = 1000 / world.rate
    const usual =
      world.ticks.reduce((sum: number, tick: number): number => sum + tick, 0) /
      world.ticks.length
    if (usual < gap * ProblemFinder.busy) return []

    return [
      {
        key: `tick ${world.label}`,
        title: `Ticks in ${world.label} take ${Amount.time(usual)}`,
        detail: `There are ${Amount.time(gap)} between ticks. Shorter ranges or fewer changes help most`,
        page: 'World',
        packet: null,
        place: world.place,
        connection: null,
      },
    ]
  }

  /**
   * A connection with a bad time
   * @param part the process it's in
   * @param row the connection
   */
  private static connection(part: FleetPart, row: SlowConnection): Problem {
    const { id, name, rtt, world, isBehind } = row
    const key = `${String(part.member.id)} ${String(id)}`
    const advice =
      world === null
        ? 'They read slower than you send'
        : 'A maxBytes option on watch caps what they get'

    return {
      key: `${isBehind ? 'behind' : 'far'} ${key}`,
      title: isBehind
        ? `${name} can't keep up`
        : `${name} has a ping of ${(rtt ?? 0).toFixed(0)} ms`,
      detail: isBehind
        ? `${Amount.waiting(row)} waiting. ${advice}`
        : 'Their connection is slow or far away',
      page: 'Connections',
      packet: null,
      place: null,
      connection: Fleet.placed(part, row),
    }
  }

  /**
   * Fields that cost a lot
   * @param stats numbers of the world
   * @param kinds its classes by number
   */
  private static fields(
    stats: InspectedView,
    kinds: ReadonlyMap<number, ProbedKind>,
  ): Problem[] {
    const { costs } = stats
    let total = costs.leaves
    for (const cost of costs.kinds) total += cost.bytes

    return costs.kinds.flatMap((cost): Problem[] => {
      const kind = kinds.get(cost.kind)
      return cost.fields.flatMap((bytes: number, index: number): Problem[] => {
        const each = bytes / Math.max(1, cost.updates)
        const share = bytes / Math.max(1, total)
        if (each < 3 || share < ProblemFinder.heavy) return []

        const name = `${kind?.name ?? ''} ${kind?.fields[index] ?? ''}`
        return [
          {
            key: `field ${name}`,
            title: `${name} is ${(share * 100).toFixed(0)}% of what players are sent`,
            detail: `About ${each.toFixed(1)} bytes an update. Field.quantized makes numbers smaller`,
            page: 'World',
            packet: null,
            place: null,
            connection: null,
          },
        ]
      })
    })
  }
}
