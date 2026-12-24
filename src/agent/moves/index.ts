import type { PlayerMove, PlayerNamer, Session } from '@netifyjs/protocol'

import type { InspectedMove } from '../../report/index.ts'

/**
 * Remembers players who changed shards
 * @class
 */
export class MoveLog {
  /**
   * Arrivals it remembers
   */
  private static readonly most: number = 1000

  /**
   * Names the players
   */
  private readonly namer: PlayerNamer

  /**
   * Players who arrived by ticket
   */
  private readonly arrivals: Map<string, WeakRef<Session>>

  /**
   * @param namer names the players
   */
  public constructor(namer: PlayerNamer) {
    this.namer = namer
    this.arrivals = new Map<string, WeakRef<Session>>()
  }

  /**
   * Writes a move down
   * @param move the player and where they went
   */
  public add(move: PlayerMove): Omit<InspectedMove, 'isPicked'> {
    const { direction, session, shard, token } = move
    if (direction === 'in') {
      this.arrivals.set(token, new WeakRef<Session>(session))
      const [oldest] = this.arrivals.keys()
      if (this.arrivals.size > MoveLog.most && oldest !== undefined) {
        this.arrivals.delete(oldest)
      }
    }

    const name = this.namer(session) ?? 'someone'
    return { direction, name, shard, token, at: Date.now() }
  }

  /**
   * Player who arrived with a ticket, or null
   * @param token the ticket
   */
  public find(token: string): Session | null {
    return this.arrivals.get(token)?.deref() ?? null
  }
}
