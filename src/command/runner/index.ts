import { type ChildProcess, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { constants } from 'node:os'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RuntimePreload, type RuntimeTlsOptions } from '@netifyjs/netify'

import { AgentSettings } from '../../agent/index.ts'
import { TokenKeys } from '../../keys/index.ts'
import { Inspector } from '../../service/index.ts'
import {
  type CertificateFiles,
  CommandArguments,
  type CommandOptions,
} from '../arguments/index.ts'

/**
 * Runs a server with the page in it
 * @class
 */
export class ServerRunner {
  /**
   * Ports to try after the first
   */
  private static readonly tries: number = 20

  /**
   * Milliseconds before it says nothing turned up
   */
  private static readonly patience: number = 3000

  /**
   * Module every process of the server loads first
   */
  private static readonly agent: URL = new URL(
    `../../agent/start/index${extname(import.meta.url)}`,
    import.meta.url,
  )

  /**
   * What to start and how
   */
  private readonly options: CommandOptions

  /**
   * @param options what to start and how
   */
  public constructor(options: CommandOptions) {
    this.options = options
  }

  /**
   * Runs it and returns its exit code
   */
  public async run(): Promise<number> {
    const { join } = this.options
    const page = join === null ? await this.open() : null
    const entrance = page?.entrance ?? join
    if (entrance === null) throw new Error('Inspector is missing')

    const [program = '', ...words] = this.command()
    const child = spawn(program, words, {
      stdio: 'inherit',
      env: {
        ...process.env,
        [CommandArguments.variable]: undefined,
        [AgentSettings.variable]: AgentSettings.write(entrance),
        [RuntimePreload.variable]: fileURLToPath(ServerRunner.agent),
      },
    })

    ServerRunner.pass(child)
    try {
      const code = await ServerRunner.wait(child)
      if (page !== null) await ServerRunner.linger(code)

      return code
    } finally {
      page?.close()
    }
  }

  /**
   * Program and arguments that start the server
   */
  public command(): string[] {
    const { file, rest, watch } = this.options
    const isBun = this.isBun()
    const isHere = isBun === 'bun' in process.versions

    return [
      isHere ? process.execPath : isBun ? 'bun' : 'node',
      ...(watch ? ['--watch'] : []),
      ...(isBun
        ? ['--preload', fileURLToPath(ServerRunner.agent)]
        : ['--import', ServerRunner.agent.href]),
      file,
      ...rest,
    ]
  }

  /**
   * Opens the page on the first free port
   */
  private async open(): Promise<Inspector> {
    const { port, hostname, token, agents, tls } = this.options.page
    const certificate = tls === null ? {} : { tls: ServerRunner.load(tls) }
    for (let next = port; ; next++) {
      try {
        const page = await Inspector.listen({
          port: next,
          hostname,
          ...certificate,
          ...(token === null ? {} : { token }),
          ...(agents === null ? {} : { agents }),
        })

        const query = token === null ? '' : `?token=${TokenKeys.page(token)}`
        ServerRunner.say(`Inspector is on ${page.url}${query}`)
        setTimeout((): void => {
          if (!page.hasFound)
            ServerRunner.say('Inspector is waiting for a server')
        }, ServerRunner.patience).unref()

        return page
      } catch (error) {
        const isTaken =
          error instanceof Error &&
          'code' in error &&
          error.code === 'EADDRINUSE'
        if (isTaken && port !== 0 && next - port < ServerRunner.tries) continue

        throw error
      }
    }
  }

  /**
   * Reads a certificate and its key
   * @param files where they are
   */
  private static load({ cert, key }: CertificateFiles): RuntimeTlsOptions {
    try {
      return { cert: readFileSync(cert), key: readFileSync(key) }
    } catch (cause) {
      throw new Error('Certificate or key is not readable', { cause })
    }
  }

  /**
   * Whether Bun runs the server
   */
  private isBun(): boolean {
    const { runtime } = this.options
    if (runtime !== null) return runtime === 'bun'

    const agent = process.env['npm_config_user_agent'] ?? ''
    return 'bun' in process.versions || agent.startsWith('bun/')
  }

  /**
   * Writes a line for whoever started it
   * @param line the line
   */
  private static say(line: string): void {
    process.stderr.write(`${line}\n`)
  }

  /**
   * Waits for the server to stop and returns its exit code
   * @param child the server
   */
  private static wait(child: ChildProcess): Promise<number> {
    return new Promise<number>((resolve, reject): void => {
      child.on('error', reject)
      child.on('exit', (code: number | null, signal): void => {
        resolve(code ?? 128 + (signal === null ? 0 : constants.signals[signal]))
      })
    })
  }

  /**
   * Keeps the page up after a crash until Ctrl+C, in a terminal
   * @param code what the server ended with
   */
  private static linger(code: number): Promise<void> {
    if (code === 0 || code > 128 || !process.stdin.isTTY) {
      return Promise.resolve()
    }

    ServerRunner.say(
      `Server stopped with code ${String(code)}, Ctrl+C closes the page`,
    )

    return new Promise<void>((resolve: () => void): void => {
      const timer = setInterval((): void => undefined, 60_000)
      process.once('SIGINT', (): void => {
        clearInterval(timer)
        resolve()
      })
    })
  }

  /**
   * Passes signals on to the server
   * @param child the server
   */
  private static pass(child: ChildProcess): void {
    process.on('SIGINT', (): void => undefined)
    for (const signal of ['SIGTERM', 'SIGHUP'] as const) {
      process.on(signal, (): void => {
        child.kill(signal)
      })
    }
  }
}
