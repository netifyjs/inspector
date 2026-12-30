import { expect, test } from 'bun:test'

import type { Life } from '../../../page/src/types/life/index.ts'
import { Timeline } from '../../../page/src/utils/timeline/index.ts'
import type { InspectedSample } from '../../../src/report/index.ts'

const sample = (
  at: number,
  load: number,
  more: Partial<InspectedSample> = {},
): InspectedSample => ({
  at,
  load,
  memory: 10,
  heap: 5,
  buffers: 1,
  opened: 0,
  delay: 1,
  collected: 0,
  connections: 2,
  closed: 0,
  errors: 0,
  ...more,
})

const life = (stopped: number | null, samples: InspectedSample[]): Life => ({
  name: 'worker',
  stopped,
  samples,
})

test('adds processes up and carries late ones over', () => {
  const parts = Timeline.cut(
    [
      life(null, [
        sample(1100, 0.2),
        sample(3100, 0.4, { closed: 1 }),
        sample(3900, 0.3, { closed: 2 }),
      ]),
      life(3000, [sample(1200, 0.5, { delay: 90 }), sample(2200, 0.1)]),
    ],
    0,
    6000,
    6,
  )

  expect(parts.map(({ load }) => load)).toEqual([null, 0.5, 0.4, 0.4, 0.3, 0.3])
  expect(parts.map(({ memory }) => memory)).toEqual([null, 20, 20, 10, 10, 10])
  expect(parts.map(({ closed }) => closed)).toEqual([0, 0, 0, 3, 0, 0])
  expect(parts[1]?.delay).toBe(90)
})

test('leaves a gap where nothing ran', () => {
  const parts = Timeline.cut(
    [life(null, [sample(500, 0.1), sample(20_500, 0.1)])],
    0,
    21_000,
    21,
  )

  expect(parts.filter(({ load }) => load !== null)).toHaveLength(2)
})
