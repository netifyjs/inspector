import type {
  InspectedEvent,
  InspectedMember,
  InspectedProcess,
  InspectorReport,
  InspectorRequest,
  ProcessReport,
  ProcessRequest,
} from '../report/index.ts'

/**
 * How to reach a process
 */
export type HubChannel = {
  /**
   * Asks for something to show
   * @param visit number of the page
   * @param request what it wants
   */
  ask(visit: number, request: ProcessRequest): void

  /**
   * Says a page closed
   * @param visit number of the page
   */
  leave(visit: number): void
}

/**
 * A process and how to reach it
 */
type Member = {
  /**
   * What it is
   */
  process: InspectedProcess

  /**
   * How to reach it
   */
  readonly channel: HubChannel
}

/**
 * An open page
 */
type Page = {
  /**
   * Sends it a message
   */
  readonly send: (report: InspectorReport) => void

  /**
   * What it wants to see
   */
  request: InspectorRequest

  /**
   * What each process was last asked for
   */
  readonly asked: Map<number, string>
}

/**
 * Brings open pages and processes together
 * @class
 */
export class Hub {
  /**
   * Comings and goings it remembers
   */
  private static readonly memory: number = 200

  /**
   * What's asked of a process that isn't on show
   */
  private static readonly nothing: ProcessRequest = {
    world: null,
    connection: null,
    token: null,
    entity: null,
    packet: null,
    search: '',
    column: 'traffic',
  }

  /**
   * Processes by number
   */
  private readonly members: Map<number, Member>

  /**
   * Open pages by number
   */
  private readonly pages: Map<number, Page>

  /**
   * Those that came and went
   */
  private readonly events: InspectedEvent[]

  /**
   * Number for the next process or page
   */
  private next: number

  /**
   * Whether the pages are about to hear about the processes
   */
  private isStale: boolean

  /**
   * Starts with nobody
   */
  public constructor() {
    this.members = new Map<number, Member>()
    this.pages = new Map<number, Page>()
    this.events = []
    this.next = 1
    this.isStale = false
  }

  /**
   * How many pages are open
   */
  public get visitors(): number {
    return this.pages.size
  }

  /**
   * Whether any process ever showed up
   */
  public get hasMet(): boolean {
    return this.events.length > 0
  }

  /**
   * Lets a process in and returns its number
   * @param process what it is
   * @param channel how to reach it
   */
  public join(process: InspectedProcess, channel: HubChannel): number {
    const id = this.next++
    this.members.set(id, { process, channel })
    this.note('started', process)
    for (const visit of this.pages.keys()) this.ask(visit, id)

    return id
  }

  /**
   * Hears what a process is now
   * @param id its number
   * @param process what it is
   */
  public update(id: number, process: InspectedProcess): void {
    const member = this.members.get(id)
    if (member === undefined) return

    const { pid, name } = member.process
    member.process = process
    const index = this.events.findLastIndex(
      (event: InspectedEvent): boolean =>
        event.kind === 'started' && event.pid === pid && event.name === name,
    )

    const event = this.events[index]
    if (event !== undefined) {
      this.events[index] = { ...event, name: process.name }
    }

    this.change()
  }

  /**
   * Forgets a process that went away
   * @param id its number
   */
  public part(id: number): void {
    const member = this.members.get(id)
    if (member === undefined) return

    this.members.delete(id)
    for (const page of this.pages.values()) page.asked.delete(id)
    this.note('stopped', member.process)
  }

  /**
   * Passes on what a process has to say
   * @param id its number
   * @param visit number of the page
   * @param report what it has to say
   */
  public deliver(id: number, visit: number, report: ProcessReport): void {
    this.pages.get(visit)?.send({ type: 'note', process: id, report })
  }

  /**
   * Welcomes a page and returns its number
   * @param send sends it a message
   */
  public open(send: (report: InspectorReport) => void): number {
    const visit = this.next++
    const asked = new Map<number, string>()
    const request = { process: null, ...Hub.nothing }
    this.pages.set(visit, { send, request, asked })
    send(this.roster())
    for (const id of this.members.keys()) this.ask(visit, id)

    return visit
  }

  /**
   * Hears what a page wants to see
   * @param visit number of the page
   * @param request what it wants
   */
  public want(visit: number, request: InspectorRequest): void {
    const page = this.pages.get(visit)
    if (page === undefined) return

    page.request = request
    for (const id of this.members.keys()) this.ask(visit, id)
  }

  /**
   * Forgets a page
   * @param visit number of the page
   */
  public close(visit: number): void {
    if (!this.pages.delete(visit)) return

    for (const { channel } of this.members.values()) channel.leave(visit)
  }

  /**
   * Asks a process for its part of a page
   * @param visit number of the page
   * @param id number of the process
   */
  private ask(visit: number, id: number): void {
    const page = this.pages.get(visit)
    const member = this.members.get(id)
    if (page === undefined || member === undefined) return

    const { process, ...rest } = page.request
    const { packet, search, column } = rest
    const request =
      process === id ? rest : { ...Hub.nothing, packet, search, column }

    const text = JSON.stringify(request)
    if (page.asked.get(id) === text) return

    page.asked.set(id, text)
    member.channel.ask(visit, request)
  }

  /**
   * Writes down that a process came or went
   * @param kind which of the two
   * @param process the process
   */
  private note(kind: InspectedEvent['kind'], process: InspectedProcess): void {
    const { name, pid } = process
    this.events.push({ at: Date.now(), kind, name, pid })
    if (this.events.length > Hub.memory) this.events.shift()
    this.change()
  }

  /**
   * Tells the pages about the processes at the end of this turn
   */
  private change(): void {
    if (this.isStale) return

    this.isStale = true
    queueMicrotask((): void => {
      this.isStale = false
      const roster = this.roster()
      for (const page of this.pages.values()) page.send(roster)
    })
  }

  /**
   * Every process in order
   */
  private roster(): InspectorReport {
    const processes = [...this.members]
      .map(([id, { process }]: [number, Member]): InspectedMember => ({
        id,
        ...process,
      }))
      .sort(
        (left: InspectedMember, right: InspectedMember): number =>
          left.host.localeCompare(right.host, 'en-GB', { numeric: true }) ||
          left.name.localeCompare(right.name, 'en-GB', { numeric: true }) ||
          left.id - right.id,
      )

    return { type: 'roster', processes, events: this.events }
  }
}
