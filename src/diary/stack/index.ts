import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Finds who's behind a stack
 * @class
 */
export class StackReader {
  /**
   * Longest stack kept
   */
  private static readonly longest: number = 8000

  /**
   * Where a line of a stack points
   */
  private static readonly spot: RegExp =
    /\(?((?:file:\/\/|\/|[A-Z]:\\)[^()]+):(\d+):\d+\)?$/

  /**
   * Folders of Netify itself
   */
  private static readonly insides: readonly string[] = [
    '/@netifyjs/',
    ...['@netifyjs/netify', '@netifyjs/protocol'].flatMap(
      (name: string): string[] => StackReader.folder(name),
    ),
  ]

  /**
   * Parts of Netify that end connections, with why they do
   */
  private static readonly reasons: readonly (readonly [
    part: string,
    reason: string,
  ])[] = [
    ['/handler/timeout/', 'Timed out'],
    ['/tcp/deadline/', 'Never finished the TLS handshake'],
    ['/server/deadline/', 'Never logged in'],
    ['/group/slow/', 'Too slow to keep up'],
    ['/session/registry/frame/', 'Too slow to keep up'],
    ['/channel/pipeline/tail/', 'Sent something unreadable'],
    ['/tcp/listener/', 'Server closed'],
  ]

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Drops the message and Netify's own announcement from a stack
   * @param stack the stack, or null
   */
  public static tidy(stack: string | null | undefined): string | null {
    if (stack == null) return null

    const lines = stack
      .split('\n')
      .filter((line: string): boolean => /^\s+at /.test(line))
      .filter((line: string): boolean => !line.includes('/news/index.'))
      .map((line: string): string => line.trim())

    return lines.length === 0
      ? null
      : lines.join('\n').slice(0, StackReader.longest)
  }

  /**
   * The same stack with paths from where the server was started
   * @param stack a tidy stack, or null
   */
  public static shorten(stack: string | null): string | null {
    return (
      stack
        ?.replaceAll(/file:\/\/[^\s():]+/g, (url: string): string =>
          fileURLToPath(url),
        )
        .replaceAll(
          /(?<=[\s(])\/[^\s():]+/g,
          (path: string): string => relative(process.cwd(), path) || path,
        ) ?? null
    )
  }

  /**
   * First line of the server's own code, or null
   * @param stack a tidy stack, or null
   */
  public static place(stack: string | null): string | null {
    for (const line of stack?.split('\n') ?? []) {
      const [, path, row] = StackReader.spot.exec(line) ?? []
      if (path === undefined || row === undefined) continue
      if (path.includes('node:')) continue

      const file = path.startsWith('file:') ? fileURLToPath(path) : path
      if (StackReader.isInside(file)) continue

      return `${relative(process.cwd(), file)}:${row}`
    }

    return null
  }

  /**
   * Why Netify ended a connection by itself, or null
   * @param stack a tidy stack, or null
   */
  public static reason(stack: string | null): string | null {
    if (stack === null) return null

    const found = StackReader.reasons.find(([part]): boolean =>
      stack.includes(part),
    )

    return found?.[1] ?? null
  }

  /**
   * Whether a file belongs to Netify
   * @param file its path
   */
  private static isInside(file: string): boolean {
    return StackReader.insides.some((folder: string): boolean =>
      file.includes(folder),
    )
  }

  /**
   * Folder a package is in
   * @param name the package
   */
  private static folder(name: string): string[] {
    try {
      const entry = fileURLToPath(import.meta.resolve(name))
      return [entry.replace(/(src|dist)[/\\]index\.[jt]s$/, '')]
    } catch {
      return []
    }
  }
}
