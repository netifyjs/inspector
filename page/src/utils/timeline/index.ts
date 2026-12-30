import type { InspectedSample } from '../../../../src/report/index.ts'
import type { Life, Stretch } from '../../types/life/index.ts'

/**
 * Highest of each number a process had in a stretch
 */
type Peak = Pick<
  InspectedSample,
  'load' | 'delay' | 'memory' | 'connections' | 'closed' | 'errors'
>

/**
 * Lays the lives of all processes along one line
 * @class
 */
export class Timeline {
  /**
   * Milliseconds a sample can stand for, as old ones are packed by ten
   */
  private static readonly reach: number = 11_000

  /**
   * Milliseconds the next sample can be late
   */
  private static readonly late: number = 3000

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Cuts a stretch of time into equal parts
   * @param lives the processes
   * @param from when it starts
   * @param to when it ends
   * @param count how many parts
   */
  public static cut(
    lives: readonly Life[],
    from: number,
    to: number,
    count: number,
  ): readonly Stretch[] {
    const width = (to - from) / Math.max(1, count)
    const tracks = lives.map((life: Life): readonly (Peak | null)[] =>
      Timeline.track(life, from, width, count),
    )

    return Array.from(
      { length: count },
      (_: unknown, index: number): Stretch => {
        const peaks = tracks.flatMap((track): Peak[] => {
          const peak = track[index] ?? null
          return peak === null ? [] : [peak]
        })

        const at = from + index * width
        if (peaks.length === 0) {
          return {
            at,
            load: null,
            delay: null,
            memory: null,
            connections: null,
            closed: 0,
            errors: 0,
          }
        }

        const sum = (read: (peak: Peak) => number): number =>
          peaks.reduce((all: number, peak: Peak): number => all + read(peak), 0)

        return {
          at,
          load: Math.max(...peaks.map(({ load }): number => load)),
          delay: Math.max(...peaks.map(({ delay }): number => delay)),
          memory: sum(({ memory }): number => memory),
          connections: sum(({ connections }): number => connections),
          closed: sum(({ closed }): number => closed),
          errors: sum(({ errors }): number => errors),
        }
      },
    )
  }

  /**
   * One process cut into parts, null where it wasn't running
   * @param life the process
   * @param from when the first part starts
   * @param width milliseconds in a part
   * @param count how many parts
   */
  private static track(
    { samples, stopped }: Life,
    from: number,
    width: number,
    count: number,
  ): readonly (Peak | null)[] {
    const parts = Array.from({ length: count }, (): Peak | null => null)
    let before = 0
    let known: InspectedSample | null = null
    for (const sample of samples) {
      const index = Math.floor((sample.at - from) / width)
      if (known !== null && sample.at - known.at < Timeline.reach) {
        for (let gap = Math.max(0, before + 1); gap < index; gap++) {
          if (gap < count) parts[gap] = { ...sample, closed: 0, errors: 0 }
        }
      }

      if (index >= 0 && index < count) {
        parts[index] = Timeline.higher(parts[index] ?? null, sample)
      }

      before = index
      known = sample
    }

    if (known === null || stopped !== null) return parts

    const last = Math.floor((known.at + Timeline.late - from) / width)
    for (let gap = before + 1; gap <= Math.min(last, count - 1); gap++) {
      if (gap >= 0) parts[gap] = { ...known, closed: 0, errors: 0 }
    }

    return parts
  }

  /**
   * The higher of each number
   * @param peak highest so far, or null
   * @param sample the next sample
   */
  private static higher(peak: Peak | null, sample: InspectedSample): Peak {
    if (peak === null) return sample

    return {
      load: Math.max(peak.load, sample.load),
      delay: Math.max(peak.delay, sample.delay),
      memory: Math.max(peak.memory, sample.memory),
      connections: Math.max(peak.connections, sample.connections),
      closed: peak.closed + sample.closed,
      errors: peak.errors + sample.errors,
    }
  }
}
