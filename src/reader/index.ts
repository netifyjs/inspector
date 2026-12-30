import type { AgentMessage, HubMessage } from '../message/index.ts'
import type {
  InspectedProcess,
  ProcessNews,
  ProcessProfile,
  ProcessReport,
} from '../report/index.ts'
import { RequestReader } from '../request/index.ts'
import { Value } from '../value/index.ts'

/**
 * Any message by the names of its members
 */
type Members = {
  /**
   * Tells messages apart
   */
  readonly type: unknown

  /**
   * Which messages it speaks
   */
  readonly version: unknown

  /**
   * What a process is
   */
  readonly process: unknown

  /**
   * Number of a page
   */
  readonly visit: unknown

  /**
   * Numbers of several pages
   */
  readonly visits: unknown

  /**
   * What a page asked for
   */
  readonly request: unknown

  /**
   * What a process has to say
   */
  readonly report: unknown

  /**
   * What happened in a second
   */
  readonly news: unknown

  /**
   * Number of a process
   */
  readonly pid: unknown

  /**
   * Number of a thread
   */
  readonly thread: unknown

  /**
   * A recording
   */
  readonly profile: unknown

  /**
   * How long to record
   */
  readonly seconds: unknown
}

/**
 * Checks what processes and the inspector tell each other
 * @class
 */
export class MessageReader {
  /**
   * Kinds of reports
   */
  private static readonly reports: ReadonlySet<unknown> = new Set<
    ProcessReport['type']
  >(['hello', 'live', 'stats'])

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * What a process said, or null for nonsense
   * @param value what came in
   */
  public static agent(value: unknown): AgentMessage | null {
    const members = Value.members<Members>(value)
    if (members === null) return null

    const { type, version, visits, report } = members
    if (type === 'report') {
      return MessageReader.areWhole(visits) && MessageReader.isReport(report)
        ? { type, visits, report }
        : null
    }

    if (type === 'news' || type === 'words' || type === 'profile') {
      return MessageReader.told(members)
    }

    const process = MessageReader.process(members.process)
    if (process === null) return null
    if (type === 'process') return { type, process }

    return type === 'join' && Value.isWhole(version)
      ? { type, version, process }
      : null
  }

  /**
   * What the inspector said, or null for nonsense
   * @param value what came in
   */
  public static hub(value: unknown): HubMessage | null {
    const members = Value.members<Members>(value)
    if (members === null) return null

    const { type, visit } = members
    if (type === 'welcome') return { type }
    if (!Value.isWhole(visit)) return null
    if (type === 'leave') return { type, visit }
    if (type === 'record') {
      const { seconds } = members
      return RequestReader.isLength(seconds) ? { type, visit, seconds } : null
    }

    if (type !== 'ask') return null

    const request = RequestReader.process(members.request)
    return request === null ? null : { type, visit, request }
  }

  /**
   * Checks what a process has to tell, or null
   * @param members the message
   */
  private static told(members: Partial<Members>): AgentMessage | null {
    const { type, news, pid, thread, visit, profile } = members
    if (type === 'profile') {
      return Value.isWhole(visit) && MessageReader.isProfile(profile)
        ? { type, visit, profile }
        : null
    }

    if (!MessageReader.isNews(news)) return null
    if (type === 'news') return { type, news }

    return type === 'words' && Value.isWhole(pid) && Value.isWhole(thread)
      ? { type, pid, thread, news }
      : null
  }

  /**
   * Whether it's a second in the life of a process
   * @param value anything
   */
  private static isNews(value: unknown): value is ProcessNews {
    const { sample, lines, endings } = Value.members<ProcessNews>(value) ?? {}
    return (
      Value.areObjects([sample]) &&
      Value.areObjects(lines) &&
      Value.areObjects(endings)
    )
  }

  /**
   * Whether it's a recording
   * @param value anything
   */
  private static isProfile(value: unknown): value is ProcessProfile {
    const { functions, calls } = Value.members<ProcessProfile>(value) ?? {}
    return Value.areObjects(functions) && Value.areObjects(calls)
  }

  /**
   * What a process is, or null for nonsense
   * @param value what came in
   */
  private static process(value: unknown): InspectedProcess | null {
    const members = Value.members<InspectedProcess>(value)
    if (members === null) return null

    const { name, host, runtime, pid, started, thread, worker, shard } = members
    if (!Value.isText(name) || !Value.isText(host)) return null
    if (!Value.isText(runtime) || !Value.isWhole(pid)) return null
    if (!Value.isWhole(started) || !Value.isWholeOrNull(thread)) return null
    if (!Value.isWholeOrNull(worker) || !Value.isWholeOrNull(shard)) return null

    return { name, host, runtime, pid, started, thread, worker, shard }
  }

  /**
   * Whether it's a list of whole numbers
   * @param value what came in
   */
  private static areWhole(value: unknown): value is readonly number[] {
    return (
      Array.isArray(value) &&
      value.every((one: unknown): boolean => Value.isWhole(one))
    )
  }

  /**
   * Whether it's something for a page
   * @param value what came in
   */
  private static isReport(value: unknown): value is ProcessReport {
    const members = Value.members<ProcessReport>(value)
    return members !== null && MessageReader.reports.has(members.type)
  }
}
