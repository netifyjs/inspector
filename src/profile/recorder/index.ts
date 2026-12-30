import type { Profiler } from 'node:inspector'
import { Session } from 'node:inspector/promises'

import type { ProcessProfile } from '../../report/index.ts'
import { ProfileTree } from '../tree/index.ts'

/**
 * Records where a process's processor time goes
 * @class
 */
export class ProcessorRecorder {
  /**
   * Largest recording passed on for other tools
   */
  private static readonly largest: number = 8 * 1024 * 1024

  /**
   * Whether it's recording
   */
  private isBusy: boolean

  /**
   * Starts idle
   */
  public constructor() {
    this.isBusy = false
  }

  /**
   * Records for a while
   * @param seconds how long
   */
  public async record(seconds: number): Promise<ProcessProfile> {
    const at = Date.now()
    if (this.isBusy) {
      return ProcessorRecorder.nothing(at, 'Another recording is running')
    }

    this.isBusy = true
    const session = new Session()
    try {
      session.connect()
      await session.post('Profiler.enable')
      await session.post('Profiler.start')

      const since = performance.now()
      await new Promise<void>((resolve: () => void): void => {
        setTimeout(resolve, seconds * 1000)
      })

      const { profile } = await session.post('Profiler.stop')
      return ProcessorRecorder.read(at, performance.now() - since, profile)
    } catch (error) {
      return ProcessorRecorder.nothing(
        at,
        error instanceof Error ? error.message : String(error),
      )
    } finally {
      session.disconnect()
      this.isBusy = false
    }
  }

  /**
   * Turns a recording into something to look at
   * @param at when it started
   * @param length milliseconds it took
   * @param profile the recording
   */
  private static read(
    at: number,
    length: number,
    profile: Profiler.Profile,
  ): ProcessProfile {
    const tree = new ProfileTree(profile)
    const file = JSON.stringify(profile)
    return {
      at,
      length,
      busy: tree.busy,
      functions: tree.list,
      calls: tree.calls,
      file: file.length > ProcessorRecorder.largest ? null : file,
      failure: null,
    }
  }

  /**
   * A recording that didn't work out
   * @param at when it started
   * @param failure why
   */
  private static nothing(at: number, failure: string): ProcessProfile {
    return {
      at,
      length: 0,
      busy: 0,
      functions: [],
      calls: [],
      file: null,
      failure,
    }
  }
}
