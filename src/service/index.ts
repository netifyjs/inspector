import { randomBytes } from 'node:crypto'

import type {
  DatagramChannel,
  RuntimeTlsOptions,
  ServerChannel,
} from '@netifyjs/netify'

import type { PlayerNamer, ProtocolServer, SyncWorld } from '@netifyjs/protocol'

import { InspectorAccess } from '../access/index.ts'
import type { AgentOptions } from '../agent/settings/index.ts'
import { InspectorAgent } from '../agent/service/index.ts'
import { AgentDoor } from '../door/index.ts'
import { Hub } from '../hub/index.ts'
import { TokenKeys } from '../keys/index.ts'
import type {
  InspectedProcess,
  ProcessNews,
  ProcessProfile,
  ProcessReport,
  ProcessRequest,
} from '../report/index.ts'
import { PageServer } from '../server/index.ts'

/**
 * Where the page is and who may see it
 */
export type InspectorOptions = {
  /**
   * Port for the page, or 0 for a free one
   */
  readonly port: number

  /**
   * Interface to bind, 127.0.0.1 by default
   */
  readonly hostname?: string

  /**
   * What visitors have to know, needed for other machines
   */
  readonly token?: string

  /**
   * Port where servers on other machines join, none by default
   */
  readonly agents?: number

  /**
   * Certificate and key to serve the page over HTTPS, none by default
   */
  readonly tls?: RuntimeTlsOptions

  /**
   * What to call a session, nameOf on the server by default
   */
  readonly name?: PlayerNamer
}

/**
 * A page that shows what Netify servers do
 * @class
 */
export class Inspector {
  /**
   * Interface by default
   */
  private static readonly hostname: string = '127.0.0.1'

  /**
   * Every interface
   */
  private static readonly anywhere: string = '0.0.0.0'

  /**
   * Brings pages and processes together
   */
  private readonly hub: Hub

  /**
   * Serves the page
   */
  private readonly pages: PageServer

  /**
   * Lets other processes in
   */
  private readonly door: AgentDoor

  /**
   * How other processes get in
   */
  public readonly entrance: AgentOptions

  /**
   * Watches this process
   */
  private readonly agent: InspectorAgent

  /**
   * Number of this process, or null while there's nothing to show
   */
  private own: number | null

  /**
   * @param hub brings pages and processes together
   * @param pages serves the page
   * @param door lets other processes in
   * @param entrance how other processes get in
   * @param namer names the players, or null
   */
  private constructor(
    hub: Hub,
    pages: PageServer,
    door: AgentDoor,
    entrance: AgentOptions,
    namer: PlayerNamer | null,
  ) {
    this.hub = hub
    this.pages = pages
    this.door = door
    this.entrance = entrance
    this.own = null
    this.agent = new InspectorAgent(
      {
        report: (visits: readonly number[], report: ProcessReport): void => {
          if (this.own !== null) hub.deliver(this.own, visits, report)
        },
        isBacked: (): boolean => false,
        describe: (process: InspectedProcess): void => {
          if (this.own !== null) hub.update(this.own, process)
        },
        tell: (news: ProcessNews): void => {
          if (this.own !== null) hub.tell(this.own, news)
        },
        crash: (): void => undefined,
        recorded: (visit: number, profile: ProcessProfile): void => {
          if (this.own !== null) hub.recorded(this.own, visit, profile)
        },
      },
      namer,
    )
  }

  /**
   * Opens the page
   * @param options where it is and who may see it
   */
  public static async listen(options: InspectorOptions): Promise<Inspector> {
    const { port, agents, token = null, name = null, tls = null } = options
    const { hostname = Inspector.hostname } = options
    if (agents !== undefined && token === null) {
      throw new Error('Token is missing')
    }

    const access = InspectorAccess.of(hostname, token)
    const hub = new Hub()
    const pages = await PageServer.open(hub, access, hostname, port, tls)
    const secret =
      agents === undefined || token === null
        ? randomBytes(32).toString('hex')
        : TokenKeys.agents(token)

    try {
      const host =
        agents === undefined ? Inspector.hostname : Inspector.anywhere

      const door = await AgentDoor.open(hub, host, agents ?? 0, secret)
      const entrance = {
        hostname: Inspector.reach(host),
        port: door.port,
        secret,
      }

      return new Inspector(hub, pages, door, entrance, name)
    } catch (cause) {
      pages.close()
      throw new Error('Port for other machines is taken', { cause })
    }
  }

  /**
   * Address of the page
   */
  public get url(): string {
    return this.pages.url
  }

  /**
   * How many pages are open
   */
  public get visitors(): number {
    return this.hub.visitors
  }

  /**
   * Whether there was ever anything to show
   */
  public get hasFound(): boolean {
    return this.hub.hasMet
  }

  /**
   * Shows a world on the page
   * @param name what to call it
   * @param world the world
   */
  public add(name: string, world: SyncWorld): this {
    this.agent.addWorld(name, world)
    this.join()
    return this
  }

  /**
   * Shows a server's connections and packets on the page
   * @param server the server
   */
  public serve(server: ProtocolServer | ServerChannel | DatagramChannel): this {
    if ('dispatcher' in server) this.agent.addServer(server)
    else this.agent.addListener(server)

    this.join()
    return this
  }

  /**
   * Takes a world off the page
   * @param name what it's called
   */
  public delete(name: string): boolean {
    return this.agent.deleteWorld(name)
  }

  /**
   * Takes the page down
   */
  public close(): void {
    this.pages.close()
    this.door.close()
    this.agent.end()
    this.agent.stop()
  }

  /**
   * Puts this process on the page
   */
  private join(): void {
    if (this.own !== null) return

    const { agent } = this
    const channel = {
      ask: (visit: number, request: ProcessRequest): void => {
        queueMicrotask((): void => {
          agent.ask(visit, request)
        })
      },
      leave: (visit: number): void => {
        queueMicrotask((): void => {
          agent.leave(visit)
        })
      },
      record: (visit: number, seconds: number): void => {
        void agent.record(visit, seconds)
      },
    }

    this.own = this.hub.join(agent.process, channel)
    agent.start()
  }

  /**
   * Address this machine reaches an interface on
   * @param hostname the interface
   */
  private static reach(hostname: string): string {
    if (hostname === '0.0.0.0') return Inspector.hostname
    return hostname === '::' ? '::1' : hostname
  }
}
