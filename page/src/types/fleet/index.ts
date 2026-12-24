import type { ProbedPacket } from '@netifyjs/protocol'

import type {
  InspectedMember,
  InspectedServer,
  InspectedWorld,
  InspectorStats,
} from '../../../../src/report/index.ts'
import type { Place } from '../place/index.ts'

/**
 * A process and its numbers for the last second
 */
export type FleetPart = {
  /**
   * The process
   */
  readonly member: InspectedMember

  /**
   * Its numbers
   */
  readonly stats: InspectorStats
}

/**
 * A world and where it is
 */
export type PlacedWorld = InspectedWorld & {
  /**
   * Where it is
   */
  readonly place: Place

  /**
   * Name nothing else goes by
   */
  readonly label: string
}

/**
 * Every process added up
 */
export type FleetReport = {
  /**
   * The processes on their own
   */
  readonly parts: readonly FleetPart[]

  /**
   * How they're doing together
   */
  readonly server: InspectedServer

  /**
   * Every world
   */
  readonly worlds: readonly PlacedWorld[]

  /**
   * Every packet class
   */
  readonly packets: readonly ProbedPacket[]
}
