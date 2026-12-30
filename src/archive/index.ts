import type {
  Dated,
  InspectedEnding,
  InspectedLine,
  InspectedPast,
  InspectedProcess,
  InspectedSample,
  InspectorNews,
  InspectorPast,
  ProcessNews,
} from '../report/index.ts'

/**
 * Life of one process, still being written
 */
type Life = {
  /**
   * The process
   */
  about: InspectedProcess

  /**
   * When it stopped, or null
   */
  stopped: number | null

  /**
   * Its last minutes, second by second
   */
  readonly recent: InspectedSample[]

  /**
   * Its hours before that, ten seconds at a time
   */
  readonly older: InspectedSample[]
}

/**
 * Keeps what every process did, the stopped ones included
 * @class
 */
export class Archive {
  /**
   * Seconds kept one by one
   */
  private static readonly seconds: number = 300

  /**
   * Seconds that become one sample after that
   */
  private static readonly group: number = 10

  /**
   * Most of those kept, two hours
   */
  private static readonly groups: number = 720

  /**
   * Most lines and most endings kept
   */
  private static readonly most: number = 2000

  /**
   * Most stopped processes kept
   */
  private static readonly graves: number = 32

  /**
   * Processes by number
   */
  private readonly lives: Map<number, Life>

  /**
   * What was logged, oldest first
   */
  private readonly lines: Dated<InspectedLine>[]

  /**
   * Connections that ended, oldest first
   */
  private readonly endings: Dated<InspectedEnding>[]

  /**
   * Number for the next line or ending
   */
  private next: number

  /**
   * Starts empty
   */
  public constructor() {
    this.lives = new Map<number, Life>()
    this.lines = []
    this.endings = []
    this.next = 1
  }

  /**
   * Everything so far
   */
  public get past(): InspectorPast {
    return {
      type: 'past',
      processes: [...this.lives].map(
        ([process, { about, stopped, recent, older }]): InspectedPast => ({
          process,
          name: about.name,
          stopped,
          samples: [...older, ...recent],
        }),
      ),
      lines: [...this.lines],
      endings: [...this.endings],
    }
  }

  /**
   * Starts a life or describes it again
   * @param process number of the process
   * @param about the process
   */
  public meet(process: number, about: InspectedProcess): void {
    const life = this.lives.get(process)
    if (life !== undefined) {
      life.about = about
      return
    }

    this.lives.set(process, { about, stopped: null, recent: [], older: [] })
  }

  /**
   * Number of the last process that fits, or null
   * @param host machine it ran on
   * @param pid number the system gave it
   * @param thread number of the thread, or 0
   */
  public find(host: string, pid: number, thread: number): number | null {
    for (const [process, { about }] of [...this.lives].reverse()) {
      const isIt =
        about.host === host &&
        about.pid === pid &&
        (about.thread ?? 0) === thread
      if (isIt) return process
    }

    return null
  }

  /**
   * Notes that a process stopped
   * @param process number of the process
   */
  public bury(process: number): void {
    const life = this.lives.get(process)
    if (life === undefined) return

    life.stopped = Date.now()
    const graves = [...this.lives].filter(
      ([, { stopped }]): boolean => stopped !== null,
    )

    for (const [old] of graves.slice(0, -Archive.graves)) this.lives.delete(old)
  }

  /**
   * Writes down a second, and gives it back for the pages
   * @param process number of the process
   * @param news what happened in it
   */
  public add(process: number, news: ProcessNews): InspectorNews | null {
    const life = this.lives.get(process)
    if (life === undefined) return null

    const lines = this.date<InspectedLine>(process, life.about.name, news.lines)
    const endings = this.date<InspectedEnding>(
      process,
      life.about.name,
      news.endings,
    )

    Archive.keep<Dated<InspectedLine>>(this.lines, lines)
    Archive.keep<Dated<InspectedEnding>>(this.endings, endings)
    Archive.age(life, news.sample)
    return { ...news, type: 'news', process, lines, endings }
  }

  /**
   * Says which process things came from
   * @param process number of the process
   * @param from what it's called
   * @param things the things
   */
  private date<T>(
    process: number,
    from: string,
    things: readonly T[],
  ): Dated<T>[] {
    return things.map((thing: T): Dated<T> => ({
      ...thing,
      id: this.next++,
      process,
      from,
    }))
  }

  /**
   * Adds to a list and drops the oldest
   * @param kept the list
   * @param added what to add
   */
  private static keep<T>(kept: T[], added: readonly T[]): void {
    kept.push(...added)
    if (kept.length > Archive.most) kept.splice(0, kept.length - Archive.most)
  }

  /**
   * Adds a sample and packs the oldest together
   * @param life the process
   * @param sample the sample
   */
  private static age({ recent, older }: Life, sample: InspectedSample): void {
    recent.push(sample)
    if (recent.length < Archive.seconds + Archive.group) return

    const packed = recent.splice(0, Archive.group).reduce(Archive.worst)
    older.push(packed)
    if (older.length > Archive.groups) older.shift()
  }

  /**
   * Two samples as one, with the worst of both
   * @param left the first
   * @param right the second
   */
  private static readonly worst = (
    left: InspectedSample,
    right: InspectedSample,
  ): InspectedSample => ({
    at: right.at,
    load: Math.max(left.load, right.load),
    memory: Math.max(left.memory, right.memory),
    heap: Math.max(left.heap, right.heap),
    buffers: Math.max(left.buffers, right.buffers),
    delay: Math.max(left.delay, right.delay),
    collected:
      left.collected === null || right.collected === null
        ? null
        : left.collected + right.collected,
    connections: Math.max(left.connections, right.connections),
    opened: left.opened + right.opened,
    closed: left.closed + right.closed,
    errors: left.errors + right.errors,
  })
}
