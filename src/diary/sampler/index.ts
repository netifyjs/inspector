import { monitorEventLoopDelay, PerformanceObserver } from 'node:perf_hooks'

import type { InspectedSample } from '../../report/index.ts'

/**
 * What the sampler can't measure itself
 */
export type SampleCounts = Pick<
  InspectedSample,
  'connections' | 'opened' | 'closed' | 'errors'
>

/**
 * Measures the process once a second
 * @class
 */
export class ProcessSampler {
  /**
   * Milliseconds between two looks at the event loop
   */
  private static readonly step: number = 20

  /**
   * Waits of the event loop
   */
  private readonly waits: ReturnType<typeof monitorEventLoopDelay>

  /**
   * Hears about garbage collection, or null
   */
  private readonly observer: PerformanceObserver | null

  /**
   * Milliseconds of garbage collection since the last sample
   */
  private collected: number

  /**
   * Processor time at the last sample
   */
  private used: NodeJS.CpuUsage

  /**
   * Moment of the last sample
   */
  private since: number

  /**
   * Starts measuring
   */
  public constructor() {
    this.waits = monitorEventLoopDelay({ resolution: ProcessSampler.step })
    this.waits.enable()
    this.collected = 0
    this.observer = this.observe()
    this.used = process.cpuUsage()
    this.since = performance.now()
  }

  /**
   * How it went since the last sample
   * @param counts what others counted
   */
  public take(counts: SampleCounts): InspectedSample {
    const now = performance.now()
    const used = process.cpuUsage()
    const spent = used.user - this.used.user + used.system - this.used.system
    const load = spent / 1000 / Math.max(1, now - this.since)
    const { rss, heapUsed, external } = process.memoryUsage()
    const delay = Math.max(0, this.waits.max / 1e6 - ProcessSampler.step)
    const { collected } = this

    this.waits.reset()
    this.collected = 0
    this.used = used
    this.since = now
    return {
      ...counts,
      at: Date.now(),
      load: ProcessSampler.round(load),
      memory: rss,
      heap: heapUsed,
      buffers: external,
      delay: ProcessSampler.round(delay),
      collected:
        this.observer === null ? null : ProcessSampler.round(collected),
    }
  }

  /**
   * Stops measuring
   */
  public end(): void {
    this.waits.disable()
    this.observer?.disconnect()
  }

  /**
   * Listens for garbage collection where the runtime tells
   */
  private observe(): PerformanceObserver | null {
    if (!PerformanceObserver.supportedEntryTypes.includes('gc')) return null

    const observer = new PerformanceObserver((list): void => {
      for (const { duration } of list.getEntries()) this.collected += duration
    })

    observer.observe({ entryTypes: ['gc'] })
    return observer
  }

  /**
   * Cuts a number to three decimals
   * @param value the number
   */
  private static round(value: number): number {
    return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0
  }
}
