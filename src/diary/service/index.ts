import { subscribe, unsubscribe } from 'node:diagnostics_channel'

import type {
  ClosedConnection,
  ConnectionFault,
  ConnectionSource,
} from '@netifyjs/netify'

import type { ConnectionBook } from '../../connections/book/index.ts'
import type {
  InspectedEnding,
  InspectedLine,
  LineLevel,
  ProcessNews,
} from '../../report/index.ts'
import { EndingReader } from '../endings/index.ts'
import { OutputReader } from '../output/index.ts'
import { ProcessSampler } from '../sampler/index.ts'
import { StackReader } from '../stack/index.ts'

/**
 * Gets what the diary has to say
 */
export type DiaryReader = {
  /**
   * Takes the last second
   * @param news what happened in it
   */
  tell(news: ProcessNews): void

  /**
   * Takes the last words of a process that crashes
   * @param news what happened since the last second
   */
  crash(news: ProcessNews): void
}

/**
 * Writes down what a process does, second by second
 * @class
 */
export class ProcessDiary {
  /**
   * Milliseconds between entries
   */
  private static readonly pace: number = 1000

  /**
   * Most lines and most endings in one entry
   */
  private static readonly most: number = 200

  /**
   * Gets each entry
   */
  private readonly reader: DiaryReader

  /**
   * Counts the connections
   */
  private readonly book: ConnectionBook

  /**
   * Measures the process
   */
  private readonly sampler: ProcessSampler

  /**
   * Finds out why connections end
   */
  private readonly ends: EndingReader

  /**
   * Reads what's printed
   */
  private readonly output: OutputReader

  /**
   * Errors already written down
   */
  private readonly noted: WeakSet<Error>

  /**
   * Lines since the last entry
   */
  private lines: InspectedLine[]

  /**
   * Endings since the last entry
   */
  private endings: InspectedEnding[]

  /**
   * Endings since the last entry, kept or missed
   */
  private closed: number

  /**
   * Errors and warnings since the last entry
   */
  private errors: number

  /**
   * What there was no room for since the last entry
   */
  private missed: number

  /**
   * Connections at the last entry
   */
  private before: number

  /**
   * Wakes it up for the next entry
   */
  private readonly timer: ReturnType<typeof setInterval>

  /**
   * Stops listening
   */
  private readonly undo: (() => void)[]

  /**
   * @param book counts and names the connections
   * @param reader gets each entry
   */
  public constructor(book: ConnectionBook, reader: DiaryReader) {
    this.reader = reader
    this.book = book
    this.sampler = new ProcessSampler()
    this.ends = new EndingReader(book)
    this.output = new OutputReader(
      (line: InspectedLine, error: Error | null): void => {
        if (error !== null && this.noted.has(error)) return
        if (error !== null) this.noted.add(error)

        this.write(line)
      },
    )

    this.noted = new WeakSet<Error>()
    this.lines = []
    this.endings = []
    this.closed = 0
    this.errors = 0
    this.missed = 0
    this.before = 0
    this.undo = []
    this.listen()
    this.output.start()
    this.timer = setInterval((): void => {
      this.reader.tell(this.take())
    }, ProcessDiary.pace)

    this.timer.unref()
  }

  /**
   * Stops writing
   */
  public end(): void {
    clearInterval(this.timer)
    this.output.end()
    this.sampler.end()
    for (const undo of this.undo.splice(0)) undo()
  }

  /**
   * Everything since the last entry
   */
  private take(): ProcessNews {
    const { lines, endings, missed, closed, errors, before } = this
    const connections = this.book.count()
    this.lines = []
    this.endings = []
    this.missed = 0
    this.closed = 0
    this.errors = 0
    this.before = connections

    const opened = Math.max(0, connections - before + closed)
    const sample = this.sampler.take({ connections, opened, closed, errors })
    return { sample, lines, endings, missed }
  }

  /**
   * Hears about connections and crashes
   */
  private listen(): void {
    this.watch('open', (source: unknown): void => {
      this.ends.opened(source as ConnectionSource)
    })

    this.watch('close', (closed: unknown): void => {
      this.finish(closed as ClosedConnection)
    })

    this.watch('fault', (fault: unknown): void => {
      const { source, error } = fault as ConnectionFault
      this.ends.failed({ source, error })
      this.fail(
        error,
        ProcessDiary.levelOf(error),
        this.book.describe(source)?.name ?? null,
      )
    })

    const crash = (error: unknown): void => {
      this.fail(error, 'error', null)
      this.reader.crash(this.take())
    }

    process.on('uncaughtExceptionMonitor', crash)
    this.undo.push((): void => {
      process.off('uncaughtExceptionMonitor', crash)
    })

    if ('bun' in process.versions) this.watchRejections()
  }

  /**
   * Hears about rejections on Bun, which keeps them from the monitor
   */
  private watchRejections(): void {
    const hear = (error: unknown): void => {
      if (process.listenerCount('unhandledRejection') === 1) throw error

      this.fail(error, 'error', null)
    }

    process.on('unhandledRejection', hear)
    this.undo.push((): void => {
      process.off('unhandledRejection', hear)
    })
  }

  /**
   * Hears what Netify announces
   * @param kind what it's about
   * @param hear gets each announcement
   */
  private watch(kind: string, hear: (value: unknown) => void): void {
    const name = `netifyjs:${kind}`
    subscribe(name, hear)
    this.undo.push((): void => {
      unsubscribe(name, hear)
    })
  }

  /**
   * Writes down a connection that ended
   * @param closed the connection and who ended it
   */
  private finish(closed: ClosedConnection): void {
    if (this.endings.length >= ProcessDiary.most) {
      this.closed += 1
      this.missed += 1
      return
    }

    const ending = this.ends.read(closed)
    if (ending === null) return

    this.closed += 1
    this.endings.push(ending)
  }

  /**
   * How serious an error on a connection is
   * @param error whatever was thrown
   */
  private static levelOf(error: unknown): LineLevel {
    const isFromSystem =
      error instanceof Error && 'code' in error && 'syscall' in error

    return isFromSystem ? 'warn' : 'error'
  }

  /**
   * Writes down an error once
   * @param error whatever was thrown
   * @param level how serious it is
   * @param who the connection it's about, or null
   */
  private fail(error: unknown, level: LineLevel, who: string | null): void {
    if (error instanceof Error) {
      if (this.noted.has(error)) return

      this.noted.add(error)
    }

    this.write({
      at: Date.now(),
      level,
      text: String(error),
      stack:
        error instanceof Error
          ? StackReader.shorten(StackReader.tidy(error.stack))
          : null,
      who,
    })
  }

  /**
   * Writes a line down
   * @param line the line
   */
  private write(line: InspectedLine): void {
    if (line.level === 'error' || line.level === 'warn') this.errors += 1
    if (this.lines.length < ProcessDiary.most) this.lines.push(line)
    else this.missed += 1
  }
}
