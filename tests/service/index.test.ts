import { afterEach, expect, test } from 'bun:test'
import { once } from 'node:events'
import { type IncomingMessage, request as send } from 'node:http'
import { connect } from 'node:net'

import { ByteBuf, ServerBootstrap, type Channel } from '@netifyjs/netify'
import {
  BinaryProtocol,
  Entity,
  Field,
  Packet,
  PacketDispatcher,
  ProtocolClient,
  ProtocolServer,
  SyncWorld,
  on,
  type Protocol,
  type Role,
  type Session,
} from '@netifyjs/protocol'

import { Inspector, type InspectorOptions } from '../../src/index.ts'
import { TokenKeys } from '../../src/keys/index.ts'
import type {
  InspectorHello,
  InspectorLive,
  InspectorStats,
} from '../../src/report/index.ts'
import { createCertificate } from '../fixtures/certificate/index.ts'
import { Page } from '../fixtures/page/index.ts'

/**
 * Something to look at
 * @class
 */
class Rock extends Entity.of({ x: Field.uint8(), y: Field.uint8() }) {}

/**
 * What a player says
 * @class
 */
class Say extends Packet.of({ text: Field.string() }) {}

/**
 * Says everything back
 * @class
 */
class Echo {
  /**
   * Says it back
   * @param session who said it
   * @param packet what they said
   */
  @on(Say)
  public say(session: Session, packet: Say): void {
    session.send(packet)
  }
}

const token = 'open sesame; éa=1'
const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup()
})

const open = (
  url: string,
  headers: Readonly<Record<string, string>> = {},
): Page => {
  const page = Page.open(url, headers)
  cleanups.push((): void => {
    page.socket.close()
  })

  return page
}

const until = async (check: () => boolean): Promise<void> => {
  const end = Date.now() + 5000
  while (!check()) {
    if (Date.now() > end) throw new Error('Timed out')

    await new Promise<void>((resolve): void => {
      setTimeout(resolve, 5)
    })
  }
}

const build = (): SyncWorld =>
  SyncWorld.of(
    BinaryProtocol.of({ role: 'server', length: 2, opcode: 1 }).entity<Rock>(
      1,
      Rock,
    ),
  )

const inspect = async (
  options: Omit<InspectorOptions, 'port'> = {},
): Promise<Inspector> => {
  const inspector = await Inspector.listen({ port: 0, ...options })
  cleanups.push((): void => {
    inspector.close()
  })

  return inspector
}

const statusOf = async (
  url: string,
  headers: Readonly<Record<string, string>> = {},
): Promise<IncomingMessage> => {
  const request = send(url, { headers })
  request.end()

  const [response] = (await once(request, 'response')) as [IncomingMessage]
  response.resume()
  return response
}

test('keeps pages up to date with the worlds', async () => {
  const [town, cave] = [build(), build()]
  const inspector = await inspect()
  const page = open(inspector.url)
  const empty = await page.roster((): boolean => true)
  expect(empty.processes).toEqual([])

  const added = page.next<InspectorHello>('hello')
  inspector.add('town', town)
  expect(await added).toMatchObject({ worlds: ['town'], world: null })
  inspector.add('cave', cave)
  expect((): Inspector => inspector.add('cave', town)).toThrow('already used')

  const { processes } = await page.roster(({ events }) => events.length === 1)
  const [own] = processes
  expect(own).toMatchObject({ pid: process.pid, shard: null, worker: null })

  const rock = cave.add<Rock>(new Rock({ x: 3, y: 4 }))
  const place = { process: own?.id ?? null, world: 'cave' }
  page.ask({ ...place, entity: rock.id })
  await page.next<InspectorHello>(
    'hello',
    (hello: InspectorHello): boolean => hello.world === 'cave',
  )

  const other = open(inspector.url)
  await other.roster((): boolean => true)
  other.ask(place)
  await other.next<InspectorHello>(
    'hello',
    (hello: InspectorHello): boolean => hello.world === 'cave',
  )

  expect(town.internals.observers.size).toBe(1)
  expect(cave.internals.observers.size).toBe(2)

  const { world } = await page.next<InspectorLive>(
    'live',
    (live: InspectorLive): boolean => live.world.entity !== null,
  )

  expect(world.entity).toMatchObject({ kind: 1, values: ['3', '4'], seen: 0 })
  const stats = await page.next<InspectorStats>('stats')
  expect(stats.world?.players).toEqual([])
  expect(stats.worlds.map(({ name }): string => name)).toEqual(['town', 'cave'])
  expect(stats.server.memory).toBeGreaterThan(0)

  const moved = page.next<InspectorHello>('hello')
  expect(inspector.delete('cave')).toBe(true)
  expect(await moved).toMatchObject({ worlds: ['town'], world: null })
  expect(cave.internals.observers.size).toBe(0)

  inspector.close()
  expect(town.internals.observers.size).toBe(0)
})

test('counts the packets of a server', async () => {
  const build = (role: Role): Protocol =>
    BinaryProtocol.of({ role, length: 2, opcode: 1 }).add<Say>(1, Say)

  const server = await ProtocolServer.listen({
    protocol: build('server'),
    dispatcher: PacketDispatcher.of().add<Echo>(new Echo()),
    tcp: { hostname: '127.0.0.1', port: 0 },
  })

  const inspector = (await inspect()).serve(server)
  const page = open(inspector.url)
  await page.roster(({ processes }): boolean => processes.length === 1)
  page.ask({ packet: 'Say' })

  const client = ProtocolClient.connect(
    `tcp://127.0.0.1:${String(server.tcp?.port)}`,
    { protocol: build('client') },
  )

  cleanups.push((): void => {
    client.close()
    void server.close()
  })

  await until((): boolean => client.connected)
  client.send(Say.of({ text: 'hello' }))

  const stats = await page.next<InspectorStats>(
    'stats',
    ({ packets }: InspectorStats): boolean => packets.length === 2,
  )

  expect(stats.server.tcp).toBe(1)
  expect(
    stats.packets.map(({ direction }): string => direction).toSorted(),
  ).toEqual(['in', 'out'])

  for (const { recent } of stats.packets) {
    expect(recent[0]?.fields).toEqual([['text', 'hello']])
  }

  const [row] = stats.connections.rows
  expect(row).toMatchObject({ transport: 'tcp', world: null, isNamed: false })
  const { processes } = await page.roster((): boolean => true)
  page.ask({
    process: processes[0]?.id ?? null,
    connection: row?.id ?? null,
    packet: 'Say',
  })

  client.send(Say.of({ text: 'again' }))

  const { focus, packets } = await page.next<InspectorStats>(
    'stats',
    (next: InspectorStats): boolean =>
      next.focus !== null && next.packets.length === 2,
  )

  expect(focus).toMatchObject({ hasPackets: true, bytes: [] })
  expect(packets[0]?.recent[0]?.fields).toEqual([['text', 'again']])
})

test('lists the connections of a server without a protocol', async () => {
  const server = await new ServerBootstrap()
    .options({
      nameOf: ({ bytesRead }: Channel): string | null =>
        bytesRead === 0 ? null : 'talker',
    })
    .childHandler((channel: Channel): void => {
      channel.pipeline.addLast('echo', {
        channelRead: (context, message): void => {
          if (message instanceof ByteBuf) context.writeAndFlush(message)
        },
      })
    })
    .bind({ hostname: '127.0.0.1', port: 0 })

  const inspector = (await inspect()).serve(server)
  const page = open(inspector.url)
  const { processes } = await page.roster((all): boolean =>
    all.processes.some(({ pid }): boolean => pid === process.pid),
  )

  const sockets = [0, 1, 2].map(() => connect(server.port, '127.0.0.1'))
  cleanups.push((): void => {
    for (const socket of sockets) socket.destroy()
    void server.close()
  })

  await until((): boolean => server.connections === 3)
  sockets[1]?.write('hey')
  const ask = { process: processes[0]?.id ?? null, search: 'TALK' }
  page.ask(ask)

  const { connections, server: totals } = await page.next<InspectorStats>(
    'stats',
    (next: InspectorStats): boolean => next.connections.rows.length === 1,
  )

  const [row] = connections.rows
  expect(connections.found).toBe(1)
  expect(totals).toMatchObject({ tcp: 3, websocket: 0, udp: 0 })
  expect(row).toMatchObject({
    name: 'talker',
    isNamed: true,
    address: `127.0.0.1:${String(sockets[1]?.localPort)}`,
    server: `TCP 127.0.0.1:${String(server.port)}`,
    total: 6,
  })

  page.ask({ ...ask, connection: row?.id ?? null })
  const names = (): readonly string[] =>
    server.channels.flatMap(({ pipeline }) => pipeline.names())

  await until((): boolean => names().length === 4)
  sockets[1]?.write(Buffer.from([0, 255]))
  sockets[1]?.write('hello')

  const { focus } = await page.next<InspectorStats>(
    'stats',
    (next: InspectorStats): boolean => next.focus?.bytes.length !== 0,
  )

  expect(focus?.handlers.map(({ name }): string => name)).toEqual(['echo'])
  expect(focus?.hasPackets).toBe(false)
  const last = focus?.bytes.at(-1)
  expect(last).toMatchObject({ direction: 'in', text: null })
  expect(last?.hex.startsWith('00 ff')).toBe(true)

  page.socket.close()
  await until((): boolean => names().length === 3)
})

test('forgets worlds the server let go of', async () => {
  const inspector = await inspect()
  const page = open(inspector.url)
  inspector.add('kept', build())
  const kept = await page.next<InspectorHello>('hello')
  expect(kept.worlds).toEqual(['kept'])

  for (let index = 0; index < 20; index++) {
    inspector.add(`match ${String(index)}`, build())
  }

  const collect = setInterval((): void => {
    Bun.gc(true)
  }, 50)

  cleanups.push((): void => {
    clearInterval(collect)
  })

  await page.next<InspectorHello>(
    'hello',
    (hello: InspectorHello): boolean => hello.worlds.length < 15,
  )
})

test('serves every file the page loads', async () => {
  const { url } = await inspect()
  const html = await (await fetch(url)).text()
  const files = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(
    ([, path = '']): string => new URL(path, url).href,
  )

  for (const file of files) {
    if (!file.endsWith('.css')) continue

    const styles = await (await fetch(file)).text()
    for (const [, path = ''] of styles.matchAll(/url\((\/[^)]+)\)/g)) {
      files.push(new URL(path, url).href)
    }
  }

  const answers = await Promise.all(
    files.map((file: string): Promise<Response> => fetch(file)),
  )

  expect(answers.map(({ status }): number => status)).not.toContain(404)

  const font = answers.find(({ url: file }): boolean => file.endsWith('.woff2'))
  const bytes = new Uint8Array((await font?.arrayBuffer()) ?? [])
  expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('wOF2')
  expect(font?.headers.get('content-type')).toBe('font/woff2')
})

test('turns strangers away', async () => {
  const inspector = await inspect()
  const { url } = inspector
  const { port } = new URL(url)

  const rebound = await statusOf(url, { host: `evil.example:${port}` })
  expect(rebound.statusCode).toBe(403)
  for (const path of [
    '../service/index.ts',
    '%2e%2e/files/index',
    'tsconfig.json',
  ]) {
    expect((await fetch(new URL(path, url))).status).toBe(404)
  }

  const foreign = open(inspector.url, { origin: 'https://evil.example' })
  await foreign.closed
  expect(foreign.reports).toEqual([])

  const posted = await fetch(url, { method: 'POST' })
  expect(posted.status).toBe(405)
  expect(posted.headers.get('x-content-type-options')).toBe('nosniff')

  for (const wish of [{ entity: 1.5 }, { search: 'x'.repeat(201) }]) {
    const rude = open(inspector.url)
    await rude.roster((): boolean => true)
    rude.ask(wish)
    await rude.closed
  }

  expect(inspector.visitors).toBe(0)
})

test('asks other machines for a token', async () => {
  const anywhere = { port: 0, hostname: '0.0.0.0' }
  await expect(Inspector.listen(anywhere)).rejects.toThrow('need a token')
  await expect(
    Inspector.listen({ ...anywhere, token: 'short' }),
  ).rejects.toThrow('too short')

  const inspector = await inspect({ token })
  const { url } = inspector
  expect((await statusOf(url)).statusCode).toBe(403)
  expect((await statusOf(`${url}?token=wrong`)).statusCode).toBe(403)

  const admitted = await statusOf(`${url}?token=${encodeURIComponent(token)}`)
  expect(admitted.statusCode).toBe(303)
  const [cookie = ''] = admitted.headers['set-cookie'] ?? []
  expect(cookie).toContain('HttpOnly; SameSite=Strict')
  expect(cookie).not.toContain(encodeURIComponent(token))

  expect(cookie).not.toContain('Secure')

  const key = `${url}?token=${TokenKeys.page(token)}`
  const proxied = await statusOf(key, { 'x-forwarded-proto': 'https' })
  expect(proxied.headers['set-cookie']?.[0]).toContain('; Secure')
  const wrong = `${url}?token=${TokenKeys.agents(token)}`
  expect((await statusOf(wrong)).statusCode).toBe(403)

  const [pair = ''] = cookie.split(';')
  expect((await statusOf(url, { cookie: pair })).statusCode).toBe(200)
  const page = open(inspector.url, { cookie: pair })
  expect((await page.roster((): boolean => true)).processes).toEqual([])
})

test('serves the page over HTTPS', async () => {
  const tls = await createCertificate()
  const inspector = await inspect({ token, tls })
  const { url } = inspector
  expect(url).toStartWith('https:')

  const admitted = await fetch(`${url}?token=${TokenKeys.page(token)}`, {
    redirect: 'manual',
    tls: { rejectUnauthorized: false },
  })

  const cookie = admitted.headers.get('set-cookie') ?? ''
  expect(cookie).toContain('; Secure')

  const page = open(url, { cookie: cookie.split(';')[0] ?? '' })
  expect((await page.roster((): boolean => true)).processes).toEqual([])
})

test('shows the threads that hold connections', async () => {
  const inspector = await inspect()
  const server = await new ServerBootstrap()
    .options({ threads: 2 })
    .childHandler((): void => undefined)
    .bind({ hostname: '127.0.0.1', port: 0 })

  cleanups.push((): void => {
    void server.close()
  })

  inspector.serve(server)

  const socket = connect(server.port, '127.0.0.1')
  cleanups.push((): void => {
    socket.destroy()
  })

  const page = open(inspector.url)
  const { threads, connections } = await page.next<InspectorStats>(
    'stats',
    (stats): boolean =>
      stats.connections.found === 1 &&
      stats.threads.every(({ load }): boolean => load !== null),
  )

  const holder = connections.rows[0]?.thread ?? -1
  expect<(number | null)[]>(
    threads.map(({ connections: held }) => held),
  ).toEqual([0, 1].map((number): number => (number === holder ? 1 : 0)))
})
