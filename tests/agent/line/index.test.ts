import { afterEach, expect, test } from 'bun:test'
import { once } from 'node:events'
import { type AddressInfo, type Socket, connect, createServer } from 'node:net'

import {
  BinaryProtocol,
  Entity,
  Field,
  Opened,
  PacketDispatcher,
  ProtocolClient,
  ProtocolServer,
  type Session,
  SyncWorld,
  when,
  type Protocol,
  type Role,
} from '@netifyjs/protocol'

import { AgentLine } from '../../../src/agent/index.ts'
import { Inspector } from '../../../src/index.ts'
import type { InspectorHello } from '../../../src/report/index.ts'
import { Page } from '../../fixtures/page/index.ts'

/**
 * Something to look at
 * @class
 */
class Rock extends Entity.of({ x: Field.uint8(), y: Field.uint8() }) {}

/**
 * Lets players in
 * @class
 */
class Door {
  /**
   * Called with each player
   */
  private readonly greet: (session: Session) => void

  /**
   * @param greet called with each player
   */
  public constructor(greet: (session: Session) => void) {
    this.greet = greet
  }

  /**
   * Greets a player
   * @param session the player
   */
  @when(Opened)
  public opened(session: Session): void {
    this.greet(session)
  }
}

const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

const inspect = async (): Promise<Inspector> => {
  const inspector = await Inspector.listen({ port: 0 })
  cleanups.push((): void => {
    inspector.close()
  })

  return inspector
}

const until = async (check: () => boolean): Promise<void> => {
  const end = Date.now() + 4000
  while (!check()) {
    if (Date.now() > end) throw new Error('Timed out')

    await new Promise<void>((resolve): void => {
      setTimeout(resolve, 5)
    })
  }
}

test('finds a player who came from another shard by their ticket', async () => {
  const build = (role: Role): Protocol =>
    BinaryProtocol.of({ role, length: 2, opcode: 1 }).entity<Rock>(1, Rock)

  const protocol = build('server')
  const [cave, hall] = [SyncWorld.of(protocol), SyncWorld.of(protocol)]
  const server = await ProtocolServer.listen({
    protocol,
    dispatcher: PacketDispatcher.of().add<Door>(
      new Door((session: Session): void => {
        hall.watch(session)
        line.agent.addMove({ direction: 'in', session, shard: 3, token: '3.a' })
      }),
    ),
    tcp: { hostname: '127.0.0.1', port: 0 },
  })

  const inspector = await inspect()
  const line = new AgentLine(inspector.entrance, (): void => undefined)
  line.agent.addWorld('cave', cave)
  line.agent.addWorld('hall', hall)
  line.agent.addServer(server)
  line.open()

  const page = Page.open(inspector.url)
  const { processes } = await page.roster(
    ({ processes: all }): boolean => all.length === 1,
  )

  page.ask({ process: processes[0]?.id ?? null, token: '3.a' })

  const client = ProtocolClient.connect(
    `tcp://127.0.0.1:${String(server.tcp?.port)}`,
    { protocol: build('client') },
  )

  cleanups.push((): void => {
    client.close()
    page.socket.close()
    void server.close()
  })

  const hello = await page.next<InspectorHello>(
    'hello',
    ({ connection }: InspectorHello): boolean => connection !== null,
  )

  expect(hello.world).toBe('hall')
})

test('keeps going without an inspector and says why once', async () => {
  const inspector = await inspect()
  const said: string[] = []
  const say = (text: string): void => {
    said.push(text)
  }

  new AgentLine({ ...inspector.entrance, secret: 'wrong' }, say).open()
  await until((): boolean => said.length === 1)
  expect(said).toEqual([
    'Inspector turned this process away, its token or version is different',
  ])

  expect(inspector.hasFound).toBe(false)

  const { hostname, port } = inspector.entrance
  inspector.close()
  new AgentLine(inspector.entrance, say).open()
  await until((): boolean => said.length === 2)
  expect(said[1]).toBe(`Inspector is not at ${hostname}:${String(port)}`)
})

test('says nothing others on the network can read', async () => {
  const inspector = await inspect()
  const { entrance } = inspector
  const seen: Buffer[] = []
  const middle = createServer((socket: Socket): void => {
    const onward = connect(entrance.port, entrance.hostname)
    for (const [from, to] of [
      [socket, onward],
      [onward, socket],
    ] as const) {
      from.on('error', (): void => undefined)
      from.on('close', (): void => {
        to.destroy()
      })

      from.on('data', (bytes: Buffer): void => {
        seen.push(bytes)
        to.write(bytes)
      })
    }
  })

  middle.listen(0, '127.0.0.1')
  await once(middle, 'listening')
  cleanups.push((): void => {
    middle.close()
  })

  const { port } = middle.address() as AddressInfo
  const line = new AgentLine({ ...entrance, port }, (): void => undefined)
  line.open()
  await until((): boolean => inspector.hasFound)

  const text = Buffer.concat(seen).toString('latin1')
  expect(text).not.toContain('"type"')
  expect(text).not.toContain(entrance.secret)
})
