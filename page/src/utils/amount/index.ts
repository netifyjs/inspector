import type { InspectedConnection } from '../../../../src/report/index.ts'

/**
 * Writes numbers for people
 * @class
 */
export class Amount {
  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * A count
   * @param value the number
   */
  public static count(value: number): string {
    return value.toLocaleString('en-GB', {
      maximumFractionDigits: value < 10 ? 1 : 0,
    })
  }

  /**
   * A time in ms
   * @param value how long
   */
  public static time(value: number): string {
    if (value > 0 && value < 0.01) return '<0.01 ms'

    return `${value.toFixed(value < 10 ? 2 : 0)} ms`
  }

  /**
   * Part of a whole in percent, or a dash
   * @param value between 0 and 1, or null
   */
  public static share(value: number | null): string {
    return value === null ? '–' : `${(value * 100).toFixed(0)}%`
  }

  /**
   * How long something's been going
   * @param value how long in ms
   */
  public static age(value: number): string {
    const seconds = Math.max(0, Math.round(value / 1000))
    if (seconds < 60) return `${String(seconds)} s`
    if (seconds < 3600) return `${String(Math.floor(seconds / 60))} min`

    const hours = Math.floor(seconds / 3600)
    return hours < 48
      ? `${String(hours)} h ${String(Math.floor((seconds % 3600) / 60))} min`
      : `${String(Math.floor(hours / 24))} days`
  }

  /**
   * How much of a connection still has to go out
   * @param row the connection
   */
  public static waiting({
    transport,
    rtt,
    waiting,
  }: Pick<InspectedConnection, 'transport' | 'rtt' | 'waiting'>): string {
    return transport === 'udp' && rtt !== null && waiting > 0
      ? `${Amount.count(waiting)} ${waiting === 1 ? 'message' : 'messages'}`
      : Amount.size(waiting)
  }

  /**
   * A moment to the millisecond
   * @param at the moment in ms since 1970
   */
  public static moment(at: number): string {
    const date = new Date(at)
    const part = String(date.getMilliseconds()).padStart(3, '0')
    return `${date.toLocaleTimeString('en-GB')}.${part}`
  }

  /**
   * A size
   * @param value how many bytes
   */
  public static size(value: number): string {
    if (value < 1000) return `${String(Math.round(value))} B`
    if (value < 1e6) return `${(value / 1000).toFixed(1)} KB`

    return `${(value / 1e6).toFixed(1)} MB`
  }
}
