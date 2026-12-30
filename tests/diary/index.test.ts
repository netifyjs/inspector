import { afterEach, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { connect } from 'node:net'
import { fileURLToPath } from 'node:url'

import type {
  Dated,
  InspectedEnding,
  InspectedLine,
  InspectorPast,
  InspectorProfile,
  InspectorReport,
} from '../../src/report/index.ts'
import { Page } from '../fixtures/page/index.ts'

const pathOf = (file: string): string =>
  fileURLToPath(new URL(file, import.meta.url))

const cleanups: (() => unknown)[] = []

afterEach(async (): Promise<void> => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

const until = async <T>(find: () => T | undefined): Promise<T> => {
  const end = performance.now() + 8000
  for (;;) {
    const found = find()
    if (found !== undefined) return found
    if (performance.now() > end) throw new Error('Timed out')

    await Bun.sleep(10)
  }
}

/**
 * Starts a server that gets into trouble, and says where its page is
 * @param runtime what to run it on
 */
const start = async (runtime: string): Promise<string> => {
  const child = spawn(
    process.execPath,
    [
      pathOf('../../src/command/start/index.ts'),
      '--runtime',
      runtime,
      '--port',
      '0',
      pathOf('../fixtures/trouble/index.ts'),
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )

  cleanups.push(async (): Promise<void> => {
    child.kill('SIGTERM')
    await once(child, 'exit')
  })

  let text = ''
  child.stderr.on('data', (part: Buffer): void => {
    text += part.toString()
  })

  return until((): string | undefined => /http:\S+/.exec(text)?.[0])
}

const written = (
  reports: readonly InspectorReport[],
): {
  lines: Dated<InspectedLine>[]
  endings: Dated<InspectedEnding>[]
} => {
  const told = reports.filter(
    (one) => one.type === 'past' || one.type === 'news',
  )

  return {
    lines: told.flatMap(({ lines }) => lines),
    endings: told.flatMap(({ endings }) => endings),
  }
}

for (const runtime of ['bun', 'node']) {
  test(`keeps what a worker on ${runtime} did before it crashed`, async () => {
    const url = await start(runtime)
    const { reports, socket } = Page.open(url)
    const line = (text: string): Promise<Dated<InspectedLine>> =>
      until(() => written(reports).lines.find((one) => one.text.includes(text)))

    const { text: greeting, process: worker } = await line('port ')
    const send = async (text: string): Promise<string> => {
      const client = connect(Number(greeting.slice(5)), '127.0.0.1')
      cleanups.push((): void => {
        client.destroy()
      })

      client.on('error', (): void => undefined)
      await once(client, 'connect')
      client.write(text)
      return `127.0.0.1:${String(client.localPort)}`
    }

    const loud = await send('throw')
    const kicked = await send('kick')
    expect(await line('Out of cheese')).toMatchObject({
      level: 'error',
      who: loud,
    })

    expect(
      await until(() =>
        written(reports).endings.find(({ name }) => name === kicked),
      ),
    ).toMatchObject({
      reason: 'Your code closed it',
      place: expect.stringContaining('trouble/index.ts:') as string,
      received: 4,
      cause: 'server',
    })

    socket.send(JSON.stringify({ record: worker, seconds: 1 }))
    const { profile } = await until(() =>
      reports.find((one): one is InspectorProfile => one.type === 'profile'),
    )

    expect(profile.failure).toBeNull()
    expect(profile.length).toBeGreaterThan(900)

    await send('crash')
    expect(await line('Lost the save')).toMatchObject({
      level: 'error',
      process: worker,
      stack: expect.stringContaining('trouble/index.ts:') as string,
    })

    const later = Page.open(url)
    const past = await until(() =>
      later.reports.find((one): one is InspectorPast => one.type === 'past'),
    )

    const life = past.processes.find(({ process }) => process === worker)
    expect(life?.stopped).toBeNumber()
    expect(life?.samples.length).toBeGreaterThan(0)
    expect(
      written([past]).lines.filter(({ text }) => /cheese|save/.test(text)),
    ).toHaveLength(2)
  }, 15_000)
}
