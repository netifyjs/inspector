import { readFileSync, readdirSync } from 'node:fs'
import { extname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { PageReply } from '../reply/index.ts'

/**
 * A file the page loads
 */
type PageFile = {
  /**
   * What's in it
   */
  readonly content: Uint8Array<ArrayBuffer>

  /**
   * Its media type
   */
  readonly type: string
}

/**
 * Files of the page
 * @class
 */
export class PageFiles {
  /**
   * Media type by extension
   */
  private static readonly types: ReadonlyMap<string, string> = new Map<
    string,
    string
  >([
    ['.html', 'text/html; charset=utf-8'],
    ['.css', 'text/css; charset=utf-8'],
    ['.js', 'text/javascript; charset=utf-8'],
    ['.woff2', 'font/woff2'],
  ])

  /**
   * Files by path
   */
  private readonly files: ReadonlyMap<string, PageFile>

  /**
   * @param files files by path
   */
  private constructor(files: ReadonlyMap<string, PageFile>) {
    this.files = files
  }

  /**
   * Reads them all from disk
   */
  public static load(): PageFiles {
    const folder = fileURLToPath(new URL('../../dist/page/', import.meta.url))
    const files = new Map<string, PageFile>()

    try {
      for (const name of readdirSync(folder, { recursive: true })) {
        const path = String(name)
        const type = PageFiles.types.get(extname(path))
        if (type === undefined) continue

        files.set(`/${path.replaceAll(sep, '/')}`, {
          content: new Uint8Array(readFileSync(join(folder, path))),
          type,
        })
      }
    } catch (cause) {
      throw new Error('Page is not built', { cause })
    }

    return new PageFiles(files)
  }

  /**
   * Answers a request for a file
   * @param path path in the address
   */
  public respond(path: string): Response {
    const file = this.files.get(path === '/' ? '/index.html' : path)
    return file === undefined
      ? PageReply.missing()
      : PageReply.file(file.content, file.type)
  }
}
