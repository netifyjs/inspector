import { expect, test } from 'bun:test'

import { Archive } from '../../src/archive/index.ts'
import type {
  InspectedProcess,
  InspectedSample,
} from '../../src/report/index.ts'

const worker = {
  name: 'worker',
  host: 'here',
  pid: 7,
  thread: null,
} as InspectedProcess

const sample = (at: number, delay: number): InspectedSample => ({
  at,
  delay,
  load: 0,
  memory: 0,
  heap: 0,
  buffers: 0,
  collected: null,
  connections: 0,
  opened: 0,
  closed: 1,
  errors: 0,
})

test('packs old seconds together and keeps the worst of them', () => {
  const archive = new Archive()
  archive.meet(1, worker)
  for (let second = 0; second < 7600; second++) {
    archive.add(1, {
      sample: sample(second * 1000, second === 3 ? 90 : 1),
      lines: [],
      endings: [],
      missed: 0,
    })
  }

  const [life] = archive.past.processes
  const samples = life?.samples ?? []
  expect(samples).toHaveLength(720 + 300)
  expect(samples.at(-1)?.at).toBe(7_599_000)
  expect(samples[0]).toMatchObject({ closed: 10 })
  expect(
    archive.add(2, { ...archive.past, sample: sample(0, 1), missed: 0 }),
  ).toBeNull()
})

test('forgets the processes that stopped longest ago', () => {
  const archive = new Archive()
  for (let process = 1; process <= 40; process++) {
    archive.meet(process, { ...worker, pid: process })
    if (process > 1) archive.bury(process)
  }

  const known = archive.past.processes.map(({ process }) => process)
  expect(known).toHaveLength(33)
  expect(known.slice(0, 2)).toEqual([1, 9])
  expect(archive.find('here', 40, 0)).toBe(40)
  expect(archive.find('here', 2, 0)).toBeNull()
})
