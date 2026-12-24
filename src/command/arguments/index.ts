import { parseArgs } from 'node:util'

import { InspectorAccess } from '../../access/index.ts'

/**
 * Where the page goes
 */
export type PageOptions = {
  /**
   * Port for the page
   */
  readonly port: number

  /**
   * Interface to bind
   */
  readonly hostname: string

  /**
   * What visitors have to know, or null
   */
  readonly token: string | null

  /**
   * Port where other machines join, or null
   */
  readonly agents: number | null
}

/**
 * An inspector on another machine
 */
export type JoinOptions = {
  /**
   * Host it's on
   */
  readonly hostname: string

  /**
   * Port it lets processes in on
   */
  readonly port: number

  /**
   * Its token
   */
  readonly secret: string
}

/**
 * What to start and how
 */
export type CommandOptions = {
  /**
   * File the server starts from
   */
  readonly file: string

  /**
   * Arguments for the server
   */
  readonly rest: readonly string[]

  /**
   * What runs it, or null to go by how the command was started
   */
  readonly runtime: 'bun' | 'node' | null

  /**
   * Whether to restart it after a change
   */
  readonly watch: boolean

  /**
   * Where the page goes
   */
  readonly page: PageOptions

  /**
   * Inspector to join in place of a page of its own, or null
   */
  readonly join: JoinOptions | null
}

/**
 * Reads the command line
 * @class
 */
export class CommandArguments {
  /**
   * What --help prints
   */
  public static readonly help: string = `Usage: netify-inspector [options] <file> [arguments]

Starts your server with a page that shows what it does.

  -p, --port <port>       Port for the page, 7100 by default
      --host <hostname>   Interface for the page, 127.0.0.1 by default
      --token <token>     What visitors have to know, needed for other machines
      --agents <port>     Port where servers on other machines join
      --join <host:port>  Join an inspector on another machine
  -w, --watch             Restart the server after a change
      --runtime <name>    bun or node
  -h, --help              Show this`

  /**
   * Flags before the file
   */
  private static readonly flags = {
    port: { type: 'string', short: 'p', default: '7100' },
    host: { type: 'string', default: '127.0.0.1' },
    token: { type: 'string' },
    agents: { type: 'string' },
    join: { type: 'string' },
    watch: { type: 'boolean', short: 'w', default: false },
    runtime: { type: 'string' },
    help: { type: 'boolean', short: 'h', default: false },
  } as const

  /**
   * Static helpers only
   */
  private constructor() {
    return
  }

  /**
   * Options from the command line, or null for the help
   * @param words what was typed after the command
   */
  public static read(words: readonly string[]): CommandOptions | null {
    const { flags: options } = CommandArguments
    const place = CommandArguments.placeOf(words)
    const { values } = parseArgs({ args: words.slice(0, place), options })
    if (values.help) return null

    const { host: hostname, token = null, runtime = null, watch } = values
    const port = CommandArguments.port(values.port)
    const agents =
      values.agents === undefined ? null : CommandArguments.port(values.agents)

    const [file] = words.slice(place)
    if (file === undefined) throw new Error('File is missing')
    if (runtime !== null && runtime !== 'bun' && runtime !== 'node') {
      throw new Error('Runtime is unknown')
    }

    if ((agents !== null || values.join !== undefined) && token === null) {
      throw new Error('Token is missing')
    }

    InspectorAccess.of(hostname, token)
    return {
      file,
      rest: words.slice(place + 1),
      runtime,
      watch,
      page: { port, hostname, token, agents },
      join: CommandArguments.join(values.join ?? null, token ?? ''),
    }
  }

  /**
   * Reads a port
   * @param text what was typed
   */
  private static port(text: string): number {
    const port = Number(text)
    if (text === '' || !Number.isInteger(port) || port < 0 || port > 65_535) {
      throw new Error('Port is invalid')
    }

    return port
  }

  /**
   * Reads where another inspector is, or null
   * @param text what was typed, or null
   * @param secret its token
   */
  private static join(text: string | null, secret: string): JoinOptions | null {
    if (text === null) return null
    if (!URL.canParse(`tcp://${text}`)) throw new Error('Address is invalid')

    const { hostname, port } = new URL(`tcp://${text}`)
    if (hostname === '' || port === '') throw new Error('Address is invalid')

    return {
      hostname: hostname.replace(/^\[|\]$/g, ''),
      port: CommandArguments.port(port),
      secret,
    }
  }

  /**
   * Where the file is among the words
   * @param words what was typed after the command
   */
  private static placeOf(words: readonly string[]): number {
    const { tokens } = parseArgs({
      args: [...words],
      options: CommandArguments.flags,
      strict: false,
      tokens: true,
    })

    const file = tokens.find((token): boolean => token.kind === 'positional')
    return file?.index ?? words.length
  }
}
