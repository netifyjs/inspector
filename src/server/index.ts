import {
  Runtime,
  type RuntimeTlsOptions,
  type RuntimeWebSocket,
  type RuntimeWebSocketServer,
} from '@netifyjs/netify'

import type { InspectorAccess } from '../access/index.ts'
import { PageFiles } from '../files/index.ts'
import type { Hub } from '../hub/index.ts'
import type { InspectorReport } from '../report/index.ts'
import { PageReply } from '../reply/index.ts'
import { RequestReader } from '../request/index.ts'

/**
 * Serves the page
 * @class
 */
export class PageServer {
  /**
   * Pages open at once
   */
  private static readonly crowd: number = 16

  /**
   * Largest request a page may send
   */
  private static readonly largest: number = 1024

  /**
   * Bytes a slow page may have waiting
   */
  private static readonly backlog: number = 1024 * 1024

  /**
   * Methods that only read
   */
  private static readonly methods: ReadonlySet<string> = new Set<string>([
    'GET',
    'HEAD',
  ])

  /**
   * Brings pages and processes together
   */
  private readonly hub: Hub

  /**
   * Who may see the page
   */
  private readonly access: InspectorAccess

  /**
   * Files of the page
   */
  private readonly files: PageFiles

  /**
   * Numbers of the open pages by socket
   */
  private readonly visits: Map<RuntimeWebSocket, number>

  /**
   * Certificate for HTTPS, or null
   */
  private readonly tls: RuntimeTlsOptions | null

  /**
   * Serves the page, or null
   */
  private server: RuntimeWebSocketServer | null

  /**
   * Last message that went out, or null
   */
  private said: InspectorReport | null

  /**
   * Its text
   */
  private text: string

  /**
   * @param hub brings pages and processes together
   * @param access who may see the page
   * @param tls certificate for HTTPS, or null
   */
  private constructor(
    hub: Hub,
    access: InspectorAccess,
    tls: RuntimeTlsOptions | null,
  ) {
    this.hub = hub
    this.access = access
    this.files = PageFiles.load()
    this.visits = new Map<RuntimeWebSocket, number>()
    this.tls = tls
    this.server = null
    this.said = null
    this.text = ''
  }

  /**
   * Starts serving
   * @param hub brings pages and processes together
   * @param access who may see the page
   * @param hostname interface to bind
   * @param port port to bind, or 0 for a free one
   * @param tls certificate for HTTPS, or null
   */
  public static async open(
    hub: Hub,
    access: InspectorAccess,
    hostname: string,
    port: number,
    tls: RuntimeTlsOptions | null = null,
  ): Promise<PageServer> {
    const server = new PageServer(hub, access, tls)
    await server.listen(hostname, port)
    return server
  }

  /**
   * Address of the page
   */
  public get url(): string {
    const { hostname = '', port = 0 } = this.server ?? {}
    const host = hostname.includes(':') ? `[${hostname}]` : hostname

    const scheme = this.tls === null ? 'http' : 'https'
    return `${scheme}://${host}:${String(port)}/`
  }

  /**
   * Takes the page down
   */
  public close(): void {
    for (const visit of this.visits.values()) this.hub.close(visit)
    this.visits.clear()
    void this.server?.stop(true)
    this.server = null
  }

  /**
   * Starts serving
   * @param hostname interface to bind
   * @param port port to bind
   */
  private async listen(hostname: string, port: number): Promise<void> {
    this.server = await Runtime.current.serveWebSocket({
      hostname,
      port,
      ...(this.tls === null ? {} : { tls: this.tls }),
      fetch: (
        request: Request,
        server: RuntimeWebSocketServer,
      ): Response | undefined => this.answer(request, server),
      websocket: {
        maxPayloadLength: PageServer.largest,
        idleTimeout: 120,
        backpressureLimit: 16 * 1024 * 1024,
        closeOnBackpressureLimit: true,
        perMessageDeflate: false,
        sendPings: true,
        open: (socket: RuntimeWebSocket): void => {
          this.welcome(socket)
        },
        message: (
          socket: RuntimeWebSocket,
          message: string | Uint8Array,
        ): void => {
          this.hear(socket, message)
        },
        close: (socket: RuntimeWebSocket): void => {
          this.leave(socket)
        },
      },
    })

    this.server.unref()
  }

  /**
   * Answers a request
   * @param request the request
   * @param server upgrades it
   */
  private answer(
    request: Request,
    server: RuntimeWebSocketServer,
  ): Response | undefined {
    if (!PageServer.methods.has(request.method)) return PageReply.readOnly()

    const url = new URL(request.url)
    const admission = this.access.admit(request, url)
    if (admission !== null) return admission
    if (!this.access.allows(request, url)) return PageReply.refusal()

    if (url.pathname !== '/live') return this.files.respond(url.pathname)
    if (!this.access.owns(request, url)) return PageReply.refusal()
    if (this.visits.size >= PageServer.crowd) return PageReply.full()

    return server.upgrade(request, { data: null })
      ? undefined
      : PageReply.upgrade()
  }

  /**
   * Welcomes a page
   * @param socket connection to it
   */
  private welcome(socket: RuntimeWebSocket): void {
    const visit = this.hub.open((report: InspectorReport): void => {
      const isLive = report.type === 'note' && report.report.type === 'live'
      if (isLive && socket.getBufferedAmount() > PageServer.backlog) return

      socket.sendText(this.write(report))
    })

    this.visits.set(socket, visit)
  }

  /**
   * Text of a message, written once for every page
   * @param report the message
   */
  private write(report: InspectorReport): string {
    if (report !== this.said) {
      this.said = report
      this.text = JSON.stringify(report)
    }

    return this.text
  }

  /**
   * Hears what a page wants to see
   * @param socket connection to it
   * @param message what it sent
   */
  private hear(socket: RuntimeWebSocket, message: string | Uint8Array): void {
    const visit = this.visits.get(socket)
    const text = typeof message === 'string' ? message : ''
    const recording = RequestReader.record(text)
    if (recording !== null) {
      if (visit !== undefined) {
        this.hub.record(visit, recording.record, recording.seconds)
      }

      return
    }

    const request = RequestReader.read(text)
    if (request === null) {
      socket.close(1008, 'Request is invalid')
      return
    }

    if (visit !== undefined) this.hub.want(visit, request)
  }

  /**
   * Forgets a page
   * @param socket connection to it
   */
  private leave(socket: RuntimeWebSocket): void {
    const visit = this.visits.get(socket)
    this.visits.delete(socket)
    if (visit !== undefined) this.hub.close(visit)
  }
}
