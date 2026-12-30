import type {
  PlayerNamer,
  ProbedMessage,
  ProbedPacket,
  ProtocolServer,
  ServerProbe,
  Session,
} from '@netifyjs/protocol'

import { Lens } from '../base/index.ts'

/**
 * Counts the packets of a server
 * @class
 */
export class PacketLens extends Lens<ProtocolServer> {
  /**
   * Does the counting
   */
  private readonly probe: ServerProbe

  /**
   * Look the counts are from
   */
  private round: number

  /**
   * Every class at that look
   */
  private counts: readonly ProbedPacket[]

  /**
   * The same with one class open, by its name
   */
  private readonly opened: Map<string, readonly ProbedPacket[]>

  /**
   * @param server the server
   * @param session player to narrow it down to, or null
   * @param namer names the players
   */
  public constructor(
    server: ProtocolServer,
    session: Session | null,
    namer: PlayerNamer,
  ) {
    super(server, session)
    this.probe = server.probe(namer)
    this.probe.pick(session)
    this.round = -1
    this.counts = []
    this.opened = new Map<string, readonly ProbedPacket[]>()
  }

  /**
   * Counts since the look before
   * @param round number of this look
   * @param open name of the class to see up close, or null
   */
  public read(round: number, open: string | null): readonly ProbedPacket[] {
    if (round !== this.round) {
      this.round = round
      this.counts = this.probe.packets()
      this.opened.clear()
    }

    if (open === null) return this.counts

    const known = this.opened.get(open) ?? this.open(open)
    this.opened.set(open, known)
    return known
  }

  /**
   * Narrows it down to another player
   * @param session the player, or null
   */
  public override pick(session: Session | null): void {
    super.pick(session)
    this.probe.pick(session)
  }

  /**
   * Stops counting
   */
  public override end(): void {
    this.probe.end()
  }

  /**
   * Adds the latest packets of a class to the counts
   * @param name name of the class
   */
  private open(name: string): readonly ProbedPacket[] {
    if (!this.counts.some((one): boolean => one.name === name)) {
      return this.counts
    }

    const latest = new Map<string, readonly ProbedMessage[]>()
    for (const packet of this.probe.packets(name)) {
      if (packet.name === name) latest.set(packet.direction, packet.recent)
    }

    return this.counts.map((packet: ProbedPacket): ProbedPacket =>
      packet.name === name
        ? { ...packet, recent: latest.get(packet.direction) ?? [] }
        : packet,
    )
  }
}
