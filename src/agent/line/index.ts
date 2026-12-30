import { connect } from 'node:tls'
import { isMainThread, threadId } from 'node:worker_threads'

import type { PlayerNamer } from '@netifyjs/protocol'

import type { AgentMessage, HubMessage } from '../../message/index.ts'
import type {
  InspectedProcess,
  ProcessNews,
  ProcessProfile,
  ProcessReport,
} from '../../report/index.ts'
import { CrashNotes } from '../../diary/crash/index.ts'
import { MessageReader } from '../../reader/index.ts'
import { Seal } from '../../seal/index.ts'
import { LineWire } from '../../wire/index.ts'
import { InspectorAgent } from '../service/index.ts'
import type { AgentOptions } from '../settings/index.ts'

/**
 * Connects this process to the inspector, and again after it's lost
 * @class
 */
export class AgentLine {
  /**
   * Which messages it speaks
   */
  public static readonly version: number = 3

  /**
   * Milliseconds before it tries again
   */
  private static readonly delay: number = 1000

  /**
   * Most seconds kept while the inspector is away
   */
  private static readonly longest: number = 300

  /**
   * Milliseconds before it tries again after it was turned away
   */
  private static readonly penalty: number = 10_000

  /**
   * Watches this process
   */
  public readonly agent: InspectorAgent

  /**
   * Where the inspector is
   */
  private readonly options: AgentOptions

  /**
   * Encrypts what it says
   */
  private readonly seal: Seal

  /**
   * Writes a line for whoever started the server
   */
  private readonly say: (line: string) => void

  /**
   * Connection to the inspector, or null
   */
  private wire: LineWire<HubMessage, AgentMessage> | null

  /**
   * Last words of processes on this machine
   */
  private readonly notes: CrashNotes

  /**
   * Seconds from while the inspector was away
   */
  private readonly unsaid: ProcessNews[]

  /**
   * Whether it's connected or trying to be
   */
  private isOpen: boolean

  /**
   * Whether the last try failed
   */
  private hasFailed: boolean

  /**
   * @param options where the inspector is
   * @param say writes a line for whoever started the server
   * @param namer names the players, or null for the name on their user
   */
  public constructor(
    options: AgentOptions,
    say: (line: string) => void,
    namer: PlayerNamer | null = null,
  ) {
    this.options = options
    this.seal = new Seal(options.secret)
    this.say = say
    this.wire = null
    this.notes = new CrashNotes(options.secret)
    this.unsaid = []
    this.isOpen = false
    this.hasFailed = false
    this.agent = new InspectorAgent(
      {
        report: (visits: readonly number[], report: ProcessReport): void => {
          this.wire?.send({ type: 'report', visits, report })
        },
        isBacked: (): boolean => this.wire?.isBacked === true,
        describe: (process: InspectedProcess): void => {
          this.wire?.send({ type: 'process', process })
        },
        tell: (news: ProcessNews): void => {
          this.tell(news)
        },
        crash: (news: ProcessNews): void => {
          const thread = isMainThread ? 0 : threadId
          this.notes.write({ pid: process.pid, thread, news })
        },
        recorded: (visit: number, profile: ProcessProfile): void => {
          this.wire?.send({ type: 'profile', visit, profile })
        },
      },
      namer,
    )
  }

  /**
   * Connects, or does nothing if it already is
   */
  public open(): void {
    if (this.isOpen) return

    this.isOpen = true
    this.agent.start()
    this.dial()
  }

  /**
   * Passes on a second, or keeps it for later
   * @param news what happened in it
   */
  private tell(news: ProcessNews): void {
    if (this.wire !== null) {
      this.wire.send({ type: 'news', news })
      return
    }

    this.unsaid.push(news)
    if (this.unsaid.length > AgentLine.longest) this.unsaid.shift()
  }

  /**
   * Passes on what was kept, with the last words of anything that crashed
   * @param wire way to the inspector
   */
  private catchUp(wire: LineWire<HubMessage, AgentMessage>): void {
    for (const words of this.notes.takeAll()) {
      const message = MessageReader.agent({ type: 'words', ...words })
      if (message !== null) wire.send(message)
    }

    for (const news of this.unsaid.splice(0)) wire.send({ type: 'news', news })
  }

  /**
   * Dials the inspector
   */
  private dial(): void {
    const { hostname, port } = this.options
    const socket = connect({ ...this.seal.dialler, host: hostname, port })
    const wire = new LineWire<HubMessage, AgentMessage>(
      socket,
      (value: unknown): HubMessage | null => MessageReader.hub(value),
      (message: HubMessage): void => {
        this.hear(message, wire)
      },
    )

    socket.unref()
    let isGreeted = false
    socket.on('connect', (): void => {
      isGreeted = true
    })

    socket.on('secureConnect', (): void => {
      wire.send({
        type: 'join',
        version: AgentLine.version,
        process: this.agent.process,
      })
    })

    socket.on('close', (): void => {
      const wasIn = this.wire === wire
      if (!wasIn && !this.hasFailed) {
        this.hasFailed = true
        this.say(
          isGreeted
            ? 'Inspector turned this process away, its token or version is different'
            : `Inspector is not at ${hostname}:${String(port)}`,
        )
      }

      this.wire = null
      this.agent.end()
      const delay = isGreeted && !wasIn ? AgentLine.penalty : AgentLine.delay
      setTimeout((): void => {
        this.dial()
      }, delay).unref()
    })
  }

  /**
   * Does what the inspector asks
   * @param message what it said
   * @param wire connection it came over
   */
  private hear(
    message: HubMessage,
    wire: LineWire<HubMessage, AgentMessage>,
  ): void {
    if (message.type === 'welcome') {
      this.hasFailed = false
      this.wire = wire
      wire.send({ type: 'process', process: this.agent.process })
      this.catchUp(wire)
    } else if (message.type === 'leave') this.agent.leave(message.visit)
    else if (message.type === 'record') {
      void this.agent.record(message.visit, message.seconds)
    } else this.agent.ask(message.visit, message.request)
  }
}
