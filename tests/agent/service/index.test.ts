import { afterEach, expect, test } from 'bun:test'

import { Gateway, ShardLink, WorkerGroup, WorkerPool } from '@netifyjs/netify'
import {
  BinaryProtocol,
  Entity,
  Field,
  Packet,
  PacketDispatcher,
  ProtocolServer,
  SyncWorld,
} from '@netifyjs/protocol'

import { InspectorAgent } from '../../../src/agent/service/index.ts'
import type {
  InspectedProcess,
  ProcessReport,
  ProcessRequest,
} from '../../../src/report/index.ts'

/**
 * Something to look at
 * @class
 */
class Rock extends Entity.of({ x: Field.uint8() }) {}

/**
 * Something to send
 * @class
 */
class Ping extends Packet.of({}) {}

/**
 * Writes down what an agent says
 * @class
 */
class Diary {
  /**
   * The agent
   */
  public readonly agent: InspectorAgent

  /**
   * Reports and the pages they were for
   */
  public readonly reports: (readonly [readonly number[], ProcessReport])[]

  /**
   * What the process was called over time
   */
  public readonly shards: (number | null)[]

  /**
   * Starts an agent
   */
  public constructor() {
    this.reports = []
    this.shards = []
    this.agent = new InspectorAgent(
      {
        report: (visits: readonly number[], report: ProcessReport): void => {
          this.reports.push([visits, report])
        },
        describe: ({ shard }: InspectedProcess): void => {
          this.shards.push(shard)
        },
        isBacked: (): boolean => false,
        tell: (): void => undefined,
        crash: (): void => undefined,
        recorded: (): void => undefined,
      },
      null,
    )
  }

  /**
   * Waits for the next report that passes a check
   * @param check what it has to pass
   */
  public async next(
    check: (visits: readonly number[], report: ProcessReport) => boolean,
  ): Promise<ProcessReport> {
    const from = this.reports.length
    const end = Date.now() + 4000
    for (;;) {
      const found = this.reports.slice(from).find((one) => check(...one))
      if (found !== undefined) return found[1]
      if (Date.now() > end) throw new Error('Timed out')

      await Bun.sleep(5)
    }
  }
}

const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

const open = (): Diary => {
  const diary = new Diary()
  cleanups.push((): void => {
    diary.agent.end()
  })

  return diary
}

const nothing: ProcessRequest = {
  world: null,
  connection: null,
  token: null,
  entity: null,
  packet: null,
  search: '',
  column: 'traffic',
}

test('measures once for every open page', async () => {
  const protocol = BinaryProtocol.of({ role: 'server', length: 2, opcode: 1 })
    .add<Ping>(1, Ping)
    .entity<Rock>(1, Rock)

  const world = SyncWorld.of(protocol)
  const server = await ProtocolServer.listen({
    protocol,
    dispatcher: PacketDispatcher.of(),
    tcp: { hostname: '127.0.0.1', port: 0 },
  })

  const diary = open()
  const { agent } = diary
  agent.addServer(server)
  agent.addWorld('town', world)

  for (const visit of [1, 2]) agent.ask(visit, { ...nothing, world: 'town' })
  agent.ask(3, { ...nothing, packet: 'Ping' })
  expect(protocol.watchers).toHaveLength(1)
  expect(world.internals.observers.size).toBe(2)

  await diary.next(({ length }, { type }) => type === 'live' && length === 2)
  await diary.next(({ length }, { type }) => type === 'stats' && length === 2)

  await server.close()
  await diary.next((_, report) => report.type === 'hello' && !report.hasPackets)
  expect(protocol.watchers ?? []).toHaveLength(0)

  for (const visit of [1, 2, 3]) agent.leave(visit)
  expect(world.internals.observers.size).toBe(0)
})

test('drops closed links, gateways and pools, and hides stopped groups', async () => {
  const diary = open()
  const { agent } = diary
  const link = await ShardLink.open({ id: 7, secret: 'a long enough secret' })
  const gateway = new Gateway(link)
  const script = new URL('../../fixtures/thread/index.ts', import.meta.url)
  const pool = new WorkerPool<unknown, unknown>({ script, workers: 1 })
  const group = new WorkerGroup({ script, workers: 1 }).start()
  cleanups.push((): void => {
    void group.stop()
  })

  agent.addLink(link)
  agent.addGateway(gateway)
  agent.addPool(pool)
  agent.addGroup(group)
  agent.ask(1, nothing)

  const counts = async (expected: readonly number[]): Promise<void> => {
    await diary.next(
      (_, next) =>
        next.type === 'stats' &&
        [
          next.scaling.links,
          next.scaling.gateways,
          next.scaling.pools,
          next.scaling.groups,
        ].every(({ length }, index) => length === expected[index]),
    )
  }

  await counts([1, 1, 1, 1])
  gateway.close()
  await Promise.all([pool.close(), group.stop()])
  await counts([1, 0, 0, 0])

  await link.close()
  group.start()
  await counts([0, 0, 0, 1])
  expect(diary.shards).toEqual([7, null])
})
