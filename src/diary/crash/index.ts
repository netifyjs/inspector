import { createHash } from 'node:crypto'
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Last words of a process that crashed
 */
export type LastWords = {
  /**
   * Number of the process
   */
  readonly pid: number

  /**
   * Number of the thread, or 0
   */
  readonly thread: number

  /**
   * What it said
   */
  readonly news: unknown
}

/**
 * Keeps last words in files, which outlive a crash
 * @class
 */
export class CrashNotes {
  /**
   * Name of a file
   */
  private static readonly shape: RegExp = /^(\d+)-(\d+)\.json$/

  /**
   * Where the files are
   */
  private readonly folder: string

  /**
   * @param secret what the inspector and its processes share
   */
  public constructor(secret: string) {
    const name = createHash('sha256').update(`notes ${secret}`).digest('hex')
    this.folder = join(tmpdir(), `netify-inspector-${name.slice(0, 32)}`)
  }

  /**
   * Writes last words down
   * @param words the last words
   */
  public write({ pid, thread, news }: LastWords): void {
    try {
      mkdirSync(this.folder, { recursive: true, mode: 0o700 })
      writeFileSync(this.path(pid, thread), JSON.stringify(news), {
        mode: 0o600,
      })
    } catch (error) {
      process.emitWarning(`Last words were not kept, ${String(error)}`)
    }
  }

  /**
   * Reads the last words of one process and throws the file away
   * @param pid number of the process
   * @param thread number of the thread, or 0
   */
  public take(pid: number, thread: number): LastWords | null {
    const path = this.path(pid, thread)
    try {
      const news: unknown = JSON.parse(readFileSync(path, 'utf8'))
      rmSync(path)
      return { pid, thread, news }
    } catch {
      return null
    }
  }

  /**
   * Reads all there are and throws the files away
   */
  public takeAll(): readonly LastWords[] {
    return this.files().flatMap((file: string): LastWords[] => {
      const [, pid, thread] = CrashNotes.shape.exec(file) ?? []
      const words = this.take(Number(pid), Number(thread))
      return words === null ? [] : [words]
    })
  }

  /**
   * Throws the folder away
   */
  public clear(): void {
    rmSync(this.folder, { recursive: true, force: true })
  }

  /**
   * Names of the files
   */
  private files(): readonly string[] {
    try {
      return readdirSync(this.folder)
    } catch {
      return []
    }
  }

  /**
   * File of one process
   * @param pid number of the process
   * @param thread number of the thread, or 0
   */
  private path(pid: number, thread: number): string {
    return join(this.folder, `${String(pid)}-${String(thread)}.json`)
  }
}
