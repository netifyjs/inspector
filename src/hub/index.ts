import { Archive } from '../archive/index.ts'
import type {
  InspectedEvent,
  InspectedMember,
  InspectedProcess,
  InspectorReport,
  InspectorRequest,
  ProcessNews,
  ProcessProfile,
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

  /**
   * Records where its processor time goes
   * @param visit number of the page
   * @param seconds how long
   */
  record(visit: number, seconds: number): void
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
   * What every process did
   */
  private readonly archive: Archive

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
    this.archive = new Archive()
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
    this.archive.meet(id, process)
    this.note('started', id, process)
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

    member.process = process
    this.archive.meet(id, process)
    const index = this.events.findIndex(
      (event: InspectedEvent): boolean =>
        event.kind === 'started' && event.process === id,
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
    this.archive.bury(id)
    for (const page of this.pages.values()) page.asked.delete(id)
    this.note('stopped', id, member.process)
  }

  /**
   * Passes on what a process has to say
   * @param id its number
   * @param visits numbers of the pages
   * @param report what it has to say
   */
  public deliver(
    id: number,
    visits: readonly number[],
    report: ProcessReport,
  ): void {
    const note: InspectorReport = { type: 'note', process: id, report }
    for (const visit of visits) this.pages.get(visit)?.send(note)
  }

  /**
   * Takes down what a process did in a second
   * @param id number of the process
   * @param news what it did
   */
  public tell(id: number, news: ProcessNews): void {
    const report = this.archive.add(id, news)
    if (report === null) return

    for (const page of this.pages.values()) page.send(report)
  }

  /**
   * Takes down the last words of a process that crashed
   * @param host machine it ran on
   * @param pid number the system gave it
   * @param thread number of the thread, or 0
   * @param news what it said
   */
  public recall(
    host: string,
    pid: number,
    thread: number,
    news: ProcessNews,
  ): void {
    const id = this.archive.find(host, pid, thread)
    if (id !== null) this.tell(id, news)
  }

  /**
   * Asks a process for a recording
   * @param visit number of the page
   * @param id number of the process
   * @param seconds how long
   */
  public record(visit: number, id: number, seconds: number): void {
    this.members.get(id)?.channel.record(visit, seconds)
  }

  /**
   * Passes a recording on to the page that asked
   * @param id number of the process
   * @param visit number of the page
   * @param profile the recording
   */
  public recorded(id: number, visit: number, profile: ProcessProfile): void {
    this.pages.get(visit)?.send({ type: 'profile', process: id, profile })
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
    send(this.archive.past)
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
   * @param id its number
   * @param process the process
   */
  private note(
    kind: InspectedEvent['kind'],
    id: number,
    { name, pid }: InspectedProcess,
  ): void {
    this.events.push({ at: Date.now(), kind, process: id, name, pid })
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
