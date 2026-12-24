import { expect, test } from 'bun:test'
import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

import type {
  InspectedMember,
  InspectorHello,
  InspectorRoster,
} from '../../../src/report/index.ts'
import { Page } from '../../fixtures/page/index.ts'

const command = fileURLToPath(
  new URL('../../../src/command/start/index.ts', import.meta.url),
)

const server = fileURLToPath(
  new URL('../../fixtures/server/index.ts', import.meta.url),
)

const shards = fileURLToPath(
  new URL('../../fixtures/shards/index.ts', import.meta.url),
)

const start = (file: string, runtime: string, port: number): ChildProcess =>
  spawn(
    process.execPath,
    [
      command,
      '--runtime',
      runtime,
      '--port',
      String(port),
      file,
      '--port',
      '9',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )

const addressOf = (child: ChildProcess): Promise<string> =>
  new Promise<string>((resolve): void => {
    let text = ''
    child.stderr?.on('data', (part: Buffer): void => {
      text += part.toString()
      const [address] = /http:\S+/.exec(text) ?? []
      if (address !== undefined) resolve(address)
    })
  })

for (const runtime of ['bun', 'node']) {
  test(`runs a server on ${runtime} and stops with it`, async () => {
    const taken = createServer().listen(0, '127.0.0.1')
    await once(taken, 'listening')

    const address = taken.address()
    const port = typeof address === 'object' ? (address?.port ?? 0) : 0
    const child = start(server, runtime, port)
    const words = once(child.stdout ?? child, 'data')
    const page = await addressOf(child)
    expect(Number(new URL(page).port)).toBeGreaterThan(port)
    expect(String((await words)[0])).toBe('--port 9\n')
    const view = Page.open(page)
    const { worlds } = await view.next<InspectorHello>(
      'hello',
      (hello: InspectorHello): boolean => hello.worlds.length === 3,
    )

    expect(worlds).toEqual(['cave', 'cave 2', 'world 3'])

    child.kill('SIGTERM')
    const [code] = (await once(child, 'exit')) as [number]
    expect(code).toBe(7)
    taken.close()
  }, 10_000)

  test(`shows every process and thread of a cluster on ${runtime}`, async () => {
    const child = start(shards, runtime, 0)
    const page = Page.open(await addressOf(child))
    const names = ({ processes }: InspectorRoster): string =>
      processes.map(({ name }): string => name).join()

    const all = 'cluster,shard 0,shard 1,thread 0'
    const isFull = (roster: InspectorRoster): boolean => names(roster) === all

    const { processes } = await page.roster(isFull)
    const [, , old] = processes
    process.kill(old?.pid ?? 0, 'SIGKILL')
    await page.roster((roster): boolean => !isFull(roster))
    const { processes: later, events } = await page.roster(isFull)
    const [, , fresh]: readonly (InspectedMember | undefined)[] = later
    expect(fresh?.pid).not.toBe(old?.pid)
    expect(
      events
        .filter(({ name }): boolean => name === 'shard 1')
        .map(({ kind }): string => kind),
    ).toEqual(['started', 'stopped', 'started'])

    child.kill('SIGTERM')
    expect(await once(child, 'exit')).toEqual([0, null])
  }, 10_000)
}
