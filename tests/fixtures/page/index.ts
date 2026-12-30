import type {
  InspectorNote,
  InspectorReport,
  InspectorRequest,
  InspectorRoster,
  ProcessReport,
} from '../../../src/report/index.ts'

/**
 * An open page
 * @class
 */
export class Page {
  /**
   * Everything it was sent
   */
  public readonly reports: InspectorReport[]

  /**
   * Its connection
   */
  public readonly socket: WebSocket

  /**
   * Settles once it's shut
   */
  public readonly closed: Promise<void>

  /**
   * @param socket its connection
   */
  private constructor(socket: WebSocket) {
    this.socket = socket
    this.reports = []
    this.closed = new Promise<void>((resolve): void => {
      socket.addEventListener('close', (): void => {
        resolve()
      })
    })

    socket.addEventListener('error', (): void => undefined)
    socket.addEventListener('message', (event: MessageEvent): void => {
      this.reports.push(JSON.parse(String(event.data)) as InspectorReport)
    })
  }

  /**
   * Opens one
   * @param url where it is
   * @param headers headers on the upgrade
   */
  public static open(
    url: string,
    headers: Readonly<Record<string, string>> = {},
  ): Page {
    const { origin } = new URL(url)
    const address = new URL('/live', url.replace(/^http/, 'ws'))
    return new Page(
      new WebSocket(address, {
        headers: { origin, ...headers },
        tls: { rejectUnauthorized: false },
      }),
    )
  }

  /**
   * Asks to see something
   * @param request what to show, nothing by default
   */
  public ask(request: Partial<InspectorRequest>): void {
    const nothing = {
      process: null,
      world: null,
      connection: null,
      token: null,
      entity: null,
      packet: null,
      search: '',
      column: 'traffic' as const,
    }

    this.socket.send(JSON.stringify({ ...nothing, ...request }))
  }

  /**
   * Next message of a kind from any process that passes a check
   * @param type kind of message
   * @param check what it has to pass
   */
  public async next<R extends ProcessReport>(
    type: R['type'],
    check: (report: R) => boolean = (): boolean => true,
  ): Promise<R> {
    const { report } = await this.wait(
      (one: InspectorReport): one is InspectorNote =>
        one.type === 'note' &&
        one.report.type === type &&
        check(one.report as R),
    )

    return report as R
  }

  /**
   * Next list of processes that passes a check
   * @param check what it has to pass
   */
  public roster(
    check: (roster: InspectorRoster) => boolean,
  ): Promise<InspectorRoster> {
    const known = this.reports.findLast(
      (one: InspectorReport): one is InspectorRoster => one.type === 'roster',
    )
    if (known !== undefined && check(known)) return Promise.resolve(known)

    return this.wait(
      (one: InspectorReport): one is InspectorRoster =>
        one.type === 'roster' && check(one),
    )
  }

  /**
   * Waits for a message that passes a check
   * @param check what it has to pass
   */
  private async wait<R extends InspectorReport>(
    check: (report: InspectorReport) => report is R,
  ): Promise<R> {
    const from = this.reports.length
    const end = Date.now() + 5000
    for (;;) {
      const found = this.reports.slice(from).find(check)
      if (found !== undefined) return found
      if (Date.now() > end) throw new Error('Timed out')

      await new Promise<void>((resolve): void => {
        setTimeout(resolve, 5)
      })
    }
  }
}
