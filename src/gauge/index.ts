import type { InspectedServer, InspectedTraffic } from '../report/index.ts'

/**
 * Reads how the process is doing
 * @class
 */
export class ProcessGauge {
  /**
   * Processor time at the last reading
   */
  private used: NodeJS.CpuUsage

  /**
   * Moment of the last reading
   */
  private since: number

  /**
   * Starts from now
   */
  public constructor() {
    this.used = process.cpuUsage()
    this.since = performance.now()
  }

  /**
   * How it's been since the last reading
   * @param traffic what goes over its connections
   */
  public read(traffic: InspectedTraffic): InspectedServer {
    const now = performance.now()
    const { user, system } = process.cpuUsage(this.used)
    const load = (user + system) / 1000 / Math.max(1, now - this.since)
    this.used = process.cpuUsage()
    this.since = now

    return { ...traffic, memory: process.memoryUsage.rss(), load }
  }
}
