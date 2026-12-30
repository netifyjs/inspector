import type {
  ConnectionColumn,
  InspectorRequest,
  ProcessRequest,
  RecordRequest,
} from '../report/index.ts'
import { Value } from '../value/index.ts'

/**
 * Reads what a page asks for
 * @class
 */
export class RequestReader {
  /**
   * Most characters in a search
   */
  private static readonly longest: number = 200

  /**
   * Most seconds a recording can take
   */
  private static readonly longestRecord: number = 60

  /**
   * What connections can be sorted by
   */
  private static readonly columns: ReadonlySet<unknown> =
    new Set<ConnectionColumn>([
      'name',
      'server',
      'world',
      'rtt',
      'waiting',
      'received',
      'sent',
      'traffic',
    ])

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * What a page asks for, or null for nonsense
   * @param text what it sent
   */
  public static read(text: string): InspectorRequest | null {
    const value = RequestReader.parse(text)
    const request = RequestReader.process(value)
    const { process } = Value.members<InspectorRequest>(value) ?? {}
    return request !== null && Value.isWholeOrNull(process)
      ? { process, ...request }
      : null
  }

  /**
   * Reads a page asking for a recording, or null
   * @param text what it sent
   */
  public static record(text: string): RecordRequest | null {
    const { record, seconds } =
      Value.members<RecordRequest>(RequestReader.parse(text)) ?? {}

    return Value.isWhole(record) && RequestReader.isLength(seconds)
      ? { record, seconds }
      : null
  }

  /**
   * Whether a recording can be this long
   * @param value anything
   */
  public static isLength(value: unknown): value is number {
    return (
      Value.isWhole(value) && value > 0 && value <= RequestReader.longestRecord
    )
  }

  /**
   * Parses JSON, or null
   * @param text what was sent
   */
  private static parse(text: string): unknown {
    try {
      return JSON.parse(text)
    } catch {
      return null
    }
  }

  /**
   * What a process is asked for, or null for nonsense
   * @param value what came in
   */
  public static process(value: unknown): ProcessRequest | null {
    const members = Value.members<ProcessRequest>(value)
    if (members === null) return null

    const { world, connection, token, entity, packet, search, column } = members
    if (!Value.isTextOrNull(world) || !Value.isWholeOrNull(connection)) {
      return null
    }

    if (!Value.isTextOrNull(token) || !Value.isWholeOrNull(entity)) return null
    if (!Value.isTextOrNull(packet) || !Value.isText(search)) return null
    if (search.length > RequestReader.longest) return null
    if (!RequestReader.isColumn(column)) return null

    return { world, connection, token, entity, packet, search, column }
  }

  /**
   * Whether connections can be sorted by it
   * @param value what came in
   */
  private static isColumn(value: unknown): value is ConnectionColumn {
    return RequestReader.columns.has(value)
  }
}
