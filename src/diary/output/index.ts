import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { format } from 'node:util'

import type { InspectedLine, LineLevel } from '../../report/index.ts'
import { StackReader } from '../stack/index.ts'

/**
 * Anything with a method that prints
 */
type Printer = Record<string, (...values: unknown[]) => unknown>

/**
 * A line of a JSON logger like pino
 */
type JsonLine = {
  /**
   * How serious it is
   */
  readonly level?: unknown

  /**
   * What it says
   */
  readonly msg?: unknown

  /**
   * What it says, in other loggers
   */
  readonly message?: unknown

  /**
   * The error it's about
   */
  readonly err?: { readonly stack?: unknown; readonly message?: unknown }
}

/**
 * Reads along with what the process prints
 * @class
 */
export class OutputReader {
  /**
   * Longest text kept
   */
  private static readonly longest: number = 2000

  /**
   * What each console method counts as
   */
  private static readonly levels: Readonly<Record<string, LineLevel>> = {
    error: 'error',
    warn: 'warn',
    info: 'info',
    log: 'info',
    debug: 'debug',
  }

  /**
   * Gets each line
   */
  private readonly hear: (line: InspectedLine, error: Error | null) => void

  /**
   * Puts everything back
   */
  private readonly undo: (() => void)[]

  /**
   * Whether it's inside a print already
   */
  private inside: boolean

  /**
   * @param hear gets each line
   */
  public constructor(hear: (line: InspectedLine, error: Error | null) => void) {
    this.hear = hear
    this.undo = []
    this.inside = false
  }

  /**
   * Starts reading along
   */
  public start(): void {
    const printer = console as unknown as Printer
    for (const [name, level] of Object.entries(OutputReader.levels)) {
      this.wrap(printer, name, (values: readonly unknown[]): void => {
        this.logged(level, values)
      })
    }

    const files = fs as unknown as Printer
    for (const name of ['write', 'writeSync']) {
      this.wrap(files, name, ([file, text]: readonly unknown[]): void => {
        if (file === 1 || file === 2) this.printed(file === 2, text)
      })
    }

    syncBuiltinESMExports()
    for (const stream of [process.stdout, process.stderr]) {
      this.wrap(
        stream as unknown as Printer,
        'write',
        ([text]: readonly unknown[]): void => {
          this.printed(stream === process.stderr, text)
        },
      )
    }
  }

  /**
   * Stops reading along
   */
  public end(): void {
    for (const undo of this.undo.splice(0)) undo()
    syncBuiltinESMExports()
  }

  /**
   * Reads what goes through a method before it does
   * @param target what the method is on
   * @param name the method
   * @param read reads what it was called with
   */
  private wrap(
    target: Printer,
    name: string,
    read: (values: readonly unknown[]) => void,
  ): void {
    const original = target[name]
    if (original === undefined) return

    const wrapped = (...values: unknown[]): unknown => {
      if (this.inside) return original.apply(target, values)

      this.inside = true
      try {
        read(values)
        return original.apply(target, values)
      } finally {
        this.inside = false
      }
    }

    target[name] = wrapped
    this.undo.push((): void => {
      if (target[name] === wrapped) target[name] = original
    })
  }

  /**
   * Notes a call to the console
   * @param level how serious it is
   * @param values what was logged
   */
  private logged(level: LineLevel, values: readonly unknown[]): void {
    const error = OutputReader.errorIn(values)
    this.note(level, format(...values), error?.stack ?? null, error)
  }

  /**
   * Notes what was printed around the console
   * @param isError whether it went to stderr
   * @param text what was printed
   */
  private printed(isError: boolean, text: unknown): void {
    if (typeof text !== 'string' && !(text instanceof Uint8Array)) return

    const lines = Buffer.from(text as Uint8Array)
      .toString()
      .split('\n')

    for (const line of lines) {
      if (line.trim() === '') continue

      const json = OutputReader.json(line)
      if (json === null) this.note(isError ? 'error' : 'info', line, null)
      else {
        const { level, msg, message, err } = json
        this.note(
          OutputReader.level(level),
          [msg ?? message ?? line, err?.message]
            .filter((part: unknown): part is string => typeof part === 'string')
            .join(': '),
          typeof err?.stack === 'string' ? err.stack : null,
        )
      }
    }
  }

  /**
   * Passes a line on
   * @param level how serious it is
   * @param text what it says
   * @param stack stack of its error, or null
   * @param error the error itself, or null
   */
  private note(
    level: LineLevel,
    text: string,
    stack: string | null,
    error: Error | null = null,
  ): void {
    const line = {
      at: Date.now(),
      level,
      text: text.slice(0, OutputReader.longest),
      stack: StackReader.shorten(StackReader.tidy(stack)),
      who: null,
    }

    this.hear(line, error)
  }

  /**
   * First error in what was logged, one level deep
   * @param values what was logged
   */
  private static errorIn(values: readonly unknown[]): Error | null {
    for (const value of values) {
      if (value instanceof Error) return value
      if (typeof value !== 'object' || value === null) continue

      const inner = Object.values(value).find(
        (one: unknown): one is Error => one instanceof Error,
      )
      if (inner !== undefined) return inner
    }

    return null
  }

  /**
   * Reads a line of a JSON logger, or null
   * @param line the line
   */
  private static json(line: string): JsonLine | null {
    if (!line.startsWith('{') || !line.includes('"level"')) return null

    try {
      return JSON.parse(line) as JsonLine
    } catch {
      return null
    }
  }

  /**
   * How serious a JSON logger says it is
   * @param level its number or name
   */
  private static level(level: unknown): LineLevel {
    if (typeof level === 'number') {
      if (level >= 50) return 'error'
      if (level >= 40) return 'warn'
      return level >= 30 ? 'info' : 'debug'
    }

    const name = String(level).toLowerCase()
    return OutputReader.levels[name] ?? (name === 'fatal' ? 'error' : 'info')
  }
}
