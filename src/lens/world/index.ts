import type {
  ProbedKind,
  ProbedPlayer,
  ProbedWorld,
  Session,
  SyncWorld,
  WorldProbe,
} from '@netifyjs/protocol'

import type { ConnectionBook } from '../../connections/book/index.ts'
import type { InspectedPlayer, InspectedView } from '../../report/index.ts'
import { Lens } from '../base/index.ts'

/**
 * Watches a world
 * @class
 */
export class WorldLens extends Lens<SyncWorld> {
  /**
   * Does the watching
   */
  private readonly probe: WorldProbe

  /**
   * Every connection in the process
   */
  private readonly book: ConnectionBook

  /**
   * Look the pictures are from
   */
  private round: number

  /**
   * The world at that look by picked entity
   */
  private readonly pictures: Map<number | null, ProbedWorld>

  /**
   * Look the numbers are from
   */
  private counted: number

  /**
   * Numbers at that look, or null
   */
  private numbers: InspectedView | null

  /**
   * @param world the world
   * @param session player to narrow it down to, or null
   * @param book every connection in the process
   */
  public constructor(
    world: SyncWorld,
    session: Session | null,
    book: ConnectionBook,
  ) {
    super(world, session)
    this.book = book
    this.probe = world.probe((one: Session): string | null => book.nameOf(one))
    this.round = -1
    this.pictures = new Map<number | null, ProbedWorld>()
    this.counted = -1
    this.numbers = null
    this.aim()
  }

  /**
   * Entity classes in the world
   */
  public get kinds(): readonly ProbedKind[] {
    return this.probe.kinds
  }

  /**
   * Whether entities have positions
   */
  public get isMapped(): boolean {
    return this.probe.isMapped
  }

  /**
   * The world right now
   * @param round number of this look
   * @param entity picked entity, or null
   */
  public live(round: number, entity: number | null): ProbedWorld {
    if (round !== this.round) {
      this.round = round
      this.pictures.clear()
    }

    const known = this.pictures.get(entity) ?? this.probe.live(entity)
    this.pictures.set(entity, known)
    return known
  }

  /**
   * Numbers since the look before
   * @param round number of this look
   */
  public view(round: number): InspectedView {
    if (round === this.counted && this.numbers !== null) return this.numbers

    this.aim()
    this.counted = round
    this.numbers = this.count()
    return this.numbers
  }

  /**
   * Narrows it down to another player
   * @param session the player, or null
   */
  public override pick(session: Session | null): void {
    super.pick(session)
    this.aim()
  }

  /**
   * Stops watching
   */
  public override end(): void {
    this.probe.end()
  }

  /**
   * Finds the picked player among those in the world
   */
  private aim(): void {
    const { probe, picked } = this
    probe.pick(picked === null ? null : probe.keyOf(picked))
  }

  /**
   * Numbers with the connection of each player
   */
  private count(): InspectedView {
    const { probe, book, target } = this
    const connections = new Map<number | null, number | null>()
    for (const session of target.internals.viewers.keys()) {
      connections.set(probe.keyOf(session), book.numberOf(session))
    }

    const { players, ...rest } = probe.stats()
    return {
      ...rest,
      players: players.map((player: ProbedPlayer): InspectedPlayer => ({
        ...player,
        connection: connections.get(player.key) ?? null,
      })),
    }
  }
}
