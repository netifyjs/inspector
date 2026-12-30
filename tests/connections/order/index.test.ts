import { expect, test } from 'bun:test'

import { ConnectionOrder } from '../../../src/connections/index.ts'
import type { InspectedConnection } from '../../../src/report/index.ts'

const row = (
  id: number,
  name: string,
  rtt: number | null,
): InspectedConnection =>
  ({ id, name, rtt, isNamed: true }) as InspectedConnection

test('takes the first few in order', () => {
  const rows = [3, 1, 12, 7, 2, 10].map((id: number): InspectedConnection =>
    row(id, `player ${String(id)}`, id === 7 ? null : id % 5),
  )

  const ids = (column: 'name' | 'rtt', most: number): readonly number[] =>
    ConnectionOrder.first(rows, column, most).map(({ id }): number => id)

  expect(ids('name', 4)).toEqual([1, 2, 3, 7])
  expect(ids('rtt', 9)).toEqual([3, 2, 12, 1, 10, 7])
  expect(ids('rtt', 2)).toEqual([3, 2])
})
