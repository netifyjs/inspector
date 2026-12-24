import { connect } from 'node:tls'

import type { PlayerNamer } from '@netifyjs/protocol'

import type { AgentMessage, HubMessage } from '../../message/index.ts'
import type { InspectedProcess, ProcessReport } from '../../report/index.ts'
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
  public static readonly version: number = 1

  /**
   * Milliseconds before it tries again
   */
  private static readonly delay: number = 1000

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
    this.isOpen = false
    this.hasFailed = false
    this.agent = new InspectorAgent(
      {
        report: (visit: number, report: ProcessReport): void => {
          if (report.type === 'live' && this.wire?.isBacked === true) return

          this.wire?.send({ type: 'report', visit, report })
        },
        describe: (process: InspectedProcess): void => {
          this.wire?.send({ type: 'process', process })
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
    this.dial()
  }

  /**
   * Dials the inspector
   */
  private dial(): void {
    const { hostname, port } = this.options
    const socket = connect({ ...this.seal.dialler, host: hostname, port })
    const wire = new LineWire<HubMessage, AgentMessage>(
      socket,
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
            ? 'Inspector turned this process away'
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
    } else if (message.type === 'leave') this.agent.leave(message.visit)
    else this.agent.ask(message.visit, message.request)
  }
}
