import type { ProbedMessage, ProbedPacket } from '@netifyjs/protocol'

import { ConnectionOrder } from '../../../../src/connections/order/index.ts'
import type {
  ConnectionColumn,
  InspectedConnection,
  InspectedMember,
  InspectedServer,
  InspectedWorld,
} from '../../../../src/report/index.ts'
import type { PlacedConnection } from '../../types/connection/index.ts'
import type {
  FleetPart,
  FleetReport,
  PlacedWorld,
} from '../../types/fleet/index.ts'
import type { NamedPlace } from '../../types/place/index.ts'

/**
 * A process and the names of its worlds
 */
export type WorldList = readonly [
  member: InspectedMember,
  worlds: readonly string[],
]

/**
 * Adds processes up
 * @class
 */
export class Fleet {
  /**
   * Packets of a class to keep
   */
  private static readonly most: number = 50

  /**
   * Connections on show at most
   */
  private static readonly rows: number = 100

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Every process as one
   * @param parts the processes on their own
   */
  public static sum(parts: readonly FleetPart[]): FleetReport {
    return {
      parts,
      server: Fleet.server(parts),
      worlds: Fleet.worlds(parts),
      packets: Fleet.packets(parts),
    }
  }

  /**
   * Every world, with its process in the name if that's needed
   * @param lists processes and the names of their worlds
   */
  public static places(lists: readonly WorldList[]): NamedPlace[] {
    const uses = new Map<string, number>()
    for (const [, names] of lists) {
      for (const name of names) uses.set(name, (uses.get(name) ?? 0) + 1)
    }

    return lists.flatMap(([member, names]: WorldList): NamedPlace[] =>
      names.map((world: string): NamedPlace => ({
        process: member.id,
        world,
        label: uses.get(world) === 1 ? world : `${world}, ${member.name}`,
      })),
    )
  }

  /**
   * Connections of every process in one list
   * @param parts the processes on their own
   * @param search part of a name, address, server or world
   * @param column what they're sorted by
   */
  public static connections(
    parts: readonly FleetPart[],
    search: string,
    column: ConnectionColumn,
  ): readonly PlacedConnection[] {
    const rows = parts.flatMap((part: FleetPart): PlacedConnection[] =>
      part.stats.connections.rows.map(
        (row: InspectedConnection): PlacedConnection => Fleet.placed(part, row),
      ),
    )

    return ConnectionOrder.first<PlacedConnection>(
      ConnectionOrder.find<PlacedConnection>(rows, search),
      column,
      Fleet.rows,
    )
  }

  /**
   * A connection with the process it's in
   * @param part the process
   * @param row the connection
   */
  public static placed(
    { member }: FleetPart,
    row: InspectedConnection,
  ): PlacedConnection {
    return { ...row, process: member.id, processName: member.name }
  }

  /**
   * How the processes do together
   * @param parts the processes on their own
   */
  private static server(parts: readonly FleetPart[]): InspectedServer {
    const seen = new Set<string>()
    const sum = {
      tcp: 0,
      websocket: 0,
      udp: 0,
      received: 0,
      sent: 0,
      memory: 0,
      load: 0,
    }

    for (const { member, stats } of parts) {
      sum.tcp += stats.server.tcp
      sum.websocket += stats.server.websocket
      sum.udp += stats.server.udp
      sum.received += stats.server.received
      sum.sent += stats.server.sent

      const key = `${member.host} ${String(member.pid)}`
      if (seen.has(key)) continue

      seen.add(key)
      sum.memory += stats.server.memory
      sum.load += stats.server.load
    }

    return sum
  }

  /**
   * Every world with a name of its own
   * @param parts the processes on their own
   */
  private static worlds(parts: readonly FleetPart[]): PlacedWorld[] {
    const all = parts.flatMap(({ stats }: FleetPart) => stats.worlds)
    const places = Fleet.places(
      parts.map(({ member, stats }: FleetPart): WorldList => [
        member,
        stats.worlds.map(({ name }: InspectedWorld): string => name),
      ]),
    )

    return all.flatMap(
      (world: InspectedWorld, index: number): PlacedWorld[] => {
        const place = places[index]
        return place === undefined
          ? []
          : [{ ...world, place, label: place.label }]
      },
    )
  }

  /**
   * Every packet class once
   * @param parts the processes on their own
   */
  private static packets(parts: readonly FleetPart[]): ProbedPacket[] {
    const sums = new Map<string, ProbedPacket>()
    for (const { stats } of parts) {
      for (const packet of stats.packets) {
        const key = `${packet.direction} ${packet.name}`
        const sum = sums.get(key)
        sums.set(key, sum === undefined ? packet : Fleet.join(sum, packet))
      }
    }

    return [...sums.values()]
  }

  /**
   * Two counts of one packet class as one
   * @param left one of them
   * @param right the other
   */
  private static join(left: ProbedPacket, right: ProbedPacket): ProbedPacket {
    const count = left.count + right.count
    const time = left.time * left.count + right.time * right.count

    return {
      ...left,
      count,
      bytes: left.bytes + right.bytes,
      time: count === 0 ? 0 : time / count,
      slowest: Math.max(left.slowest, right.slowest),
      blocked: Math.max(left.blocked, right.blocked),
      failures: left.failures + right.failures,
      error: left.error ?? right.error,
      recent: [...left.recent, ...right.recent]
        .sort(
          (one: ProbedMessage, other: ProbedMessage): number =>
            other.at - one.at,
        )
        .slice(0, Fleet.most),
    }
  }
}
