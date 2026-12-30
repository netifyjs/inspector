import type { Dated, InspectedLine } from '../../../../../src/report/index.ts'
import type { Life } from '../../../types/life/index.ts'
import type { Problem } from '../../../types/problem/index.ts'
import { Amount } from '../../amount/index.ts'

/**
 * Looks for errors and freezes
 * @class
 */
export class TroubleProblems {
  /**
   * Milliseconds back it looks
   */
  private static readonly recent: number = 60_000

  /**
   * Milliseconds an event loop can be stuck for
   */
  private static readonly frozen: number = 100

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Everything that went wrong in the last minute
   * @param lines what was logged, oldest first
   * @param lives every process
   * @param now time of the newest sample
   */
  public static find(
    lines: readonly Dated<InspectedLine>[],
    lives: ReadonlyMap<number, Life>,
    now: number,
  ): Problem[] {
    const from = now - TroubleProblems.recent
    return [
      ...TroubleProblems.errors(lines.filter(({ at }): boolean => at > from)),
      ...[...lives].flatMap(([process, life]): Problem[] =>
        TroubleProblems.freeze(process, life, from),
      ),
    ]
  }

  /**
   * Errors, whoever threw them
   * @param lines what was logged lately
   */
  private static errors(lines: readonly Dated<InspectedLine>[]): Problem[] {
    const errors = lines.filter(
      ({ level, stack }): boolean => level === 'error' || stack !== null,
    )

    const last = errors.at(-1)
    if (last === undefined) return []

    const { length } = errors
    return [
      TroubleProblems.problem(
        'errors',
        `${Amount.count(length)} ${length === 1 ? 'error' : 'errors'} in the last minute`,
        `The last one was “${last.text.split('\n')[0] ?? ''}”`,
        'Logs',
      ),
    ]
  }

  /**
   * A process that was stuck
   * @param process its number
   * @param life what's known about it
   * @param from when to start looking
   */
  private static freeze(
    process: number,
    { name, samples }: Life,
    from: number,
  ): Problem[] {
    let longest = 0
    for (let index = samples.length - 1; index >= 0; index--) {
      const sample = samples[index]
      if (sample === undefined || sample.at <= from) break

      longest = Math.max(longest, sample.delay)
    }

    if (longest < TroubleProblems.frozen) return []

    return [
      TroubleProblems.problem(
        `freeze ${String(process)}`,
        `${name} was stuck for ${Amount.time(longest)}`,
        'Nobody on it got an answer in that time. Record it to see which function did it.',
        'Processor',
      ),
    ]
  }

  /**
   * A problem that's about a page and nothing on it
   * @param key tells problems apart
   * @param title what's going on
   * @param detail what it means
   * @param page page that shows it
   */
  private static problem(
    key: string,
    title: string,
    detail: string,
    page: Problem['page'],
  ): Problem {
    return {
      key,
      title,
      detail,
      page,
      packet: null,
      place: null,
      connection: null,
    }
  }
}
