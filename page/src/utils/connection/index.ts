import type {
  InspectorReport,
  InspectorRequest,
  RecordRequest,
} from '../../../../src/report/index.ts'

/**
 * Talks to the server
 * @class
 */
export class Connection {
  /**
   * Called with each message
   */
  private readonly hear: (report: InspectorReport) => void

  /**
   * Called with whether it's connected
   */
  private readonly change: (connected: boolean) => void

  /**
   * Connection to the server, or null
   */
  private socket: WebSocket | null

  /**
   * @param hear called with each message
   * @param change called with whether it's connected
   */
  public constructor(
    hear: (report: InspectorReport) => void,
    change: (connected: boolean) => void,
  ) {
    this.hear = hear
    this.change = change
    this.socket = null
  }

  /**
   * Connects, and again each time the server comes back
   */
  public open(): void {
    const socket = new WebSocket(
      `${location.origin.replace(/^http/, 'ws')}/live`,
    )

    this.socket = socket
    socket.addEventListener('open', (): void => {
      this.change(true)
    })

    socket.addEventListener('message', (event: MessageEvent<string>): void => {
      this.hear(JSON.parse(event.data) as InspectorReport)
    })

    socket.addEventListener('close', (): void => {
      this.change(false)
      setTimeout((): void => {
        this.open()
      }, 1000)
    })
  }

  /**
   * Asks to see something
   * @param request what to show
   */
  public ask(request: InspectorRequest): void {
    this.send(request)
  }

  /**
   * Asks for a recording
   * @param request which process and how long
   */
  public record(request: RecordRequest): void {
    this.send(request)
  }

  /**
   * Sends something if it's connected
   * @param message what to send
   */
  private send(message: InspectorRequest | RecordRequest): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return

    this.socket.send(JSON.stringify(message))
  }
}
