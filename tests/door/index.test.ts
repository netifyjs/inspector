import { afterEach, expect, spyOn, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { type Socket, connect as reach } from 'node:net'
import {
  type ConnectionOptions,
  type PSKCallbackNegotation,
  connect,
} from 'node:tls'

import { AgentLine } from '../../src/agent/index.ts'
import { Inspector } from '../../src/index.ts'
import { Seal } from '../../src/seal/index.ts'
import { Page } from '../fixtures/page/index.ts'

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

const keep = <S extends Socket>(socket: S): S => {
  socket.on('error', (): void => undefined).resume()
  cleanups.push((): void => {
    socket.destroy()
  })

  return socket
}

const gone = (socket: Socket): Promise<void> =>
  new Promise<void>((resolve): void => {
    socket.on('close', (): void => {
      resolve()
    })
  })

const dial = async (
  { entrance }: Inspector,
  options: ConnectionOptions = {},
): Promise<Socket> => {
  const { hostname, port, secret } = entrance
  const seal = new Seal(secret).dialler
  const socket = connect({ ...seal, host: hostname, port, ...options })
  keep(socket)
  await once(socket, 'connect')
  return socket
}

const joining = (name: string): string => {
  const process = {
    name,
    host: 'far',
    runtime: 'Bun',
    pid: 1,
    started: 1,
    thread: null,
    worker: null,
    shard: null,
  }

  return JSON.stringify({ type: 'join', version: AgentLine.version, process })
}

test('hangs up on nonsense and keeps going', async () => {
  const inspector = await inspect()
  const page = Page.open(inspector.url)
  const names = ['a\u2028b', 'late']

  for (const words of [
    'null\n',
    '{"type":"join"}\n',
    `${joining('early')}\n{"type":"process"}\n`,
    `${joining('early')}\n{"type":"report","visits":[1],"report":{}}\n`,
    'x'.repeat(17 * 1024 * 1024),
  ]) {
    const socket = await dial(inspector)
    socket.write(words)
    await gone(socket)
  }

  for (const name of names) {
    const socket = await dial(inspector)
    const line = Buffer.from(`${joining(name)}\n`)
    socket.write(line.subarray(0, 60))
    await Bun.sleep(5)
    socket.write(line.subarray(60))
  }

  const { processes } = await page.roster((all): boolean =>
    all.processes.some(({ name }): boolean => name === 'late'),
  )

  expect(processes.map(({ name }): string => name)).toEqual(names)
})

test('drops strangers who say nothing', async () => {
  const inspector = await inspect()
  const { hostname, port } = inspector.entrance
  const sockets = [keep(reach(port, hostname)), await dial(inspector)]
  await Promise.all(sockets.map(gone))
  expect(inspector.hasFound).toBe(false)
}, 10_000)

test('warns about processes of the version before', async () => {
  const inspector = await inspect()
  const warn = spyOn(process, 'emitWarning').mockImplementation(() => undefined)
  cleanups.push((): void => {
    warn.mockRestore()
  })

  const psk = createHash('sha256').update(inspector.entrance.secret).digest()
  const old: ConnectionOptions = {
    pskCallback: (): PSKCallbackNegotation => ({ psk, identity: 'netify' }),
  }

  for (let index = 0; index < 2; index++) {
    await gone(await dial(inspector, old))
  }

  expect(warn.mock.calls).toEqual([
    ['A process with another version of the inspector was refused'],
  ])
})
