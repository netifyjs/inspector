/**
 * Explains packets the library sends by itself
 * @class
 */
export class PacketWords {
  /**
   * What each one is for
   */
  private static readonly known: ReadonlyMap<string, string> = new Map<
    string,
    string
  >([
    ['State', 'entity changes'],
    ['Seen', 'changes a player has'],
    ['RpcRequest', 'questions'],
    ['RpcReply', 'answers'],
    ['Hello', 'handshake'],
    ['Welcome', 'handshake'],
    ['Resume', 'coming back'],
    ['Move', 'going to another shard'],
    ['Arrive', 'coming from another shard'],
  ])

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * What a packet is for, or null
   * @param name name of its class
   */
  public static about(name: string): string | null {
    return PacketWords.known.get(name) ?? null
  }
}
