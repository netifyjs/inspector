import { expect, test } from 'bun:test'
import type { Profiler } from 'node:inspector'

import { ProfileTree } from '../../../src/profile/tree/index.ts'

const node = (
  id: number,
  functionName: string,
  children: number[] = [],
): Profiler.ProfileNode => ({
  id,
  children,
  callFrame: {
    functionName,
    url: functionName.startsWith('(') ? '' : `${process.cwd()}/src/main.ts`,
    lineNumber: id,
    columnNumber: 0,
    scriptId: '1',
  },
})

test('adds up a recording and leaves out the time nothing ran', () => {
  const tree = new ProfileTree({
    nodes: [
      node(1, '(root)', [2, 5]),
      node(2, 'tick', [3]),
      node(3, 'move', [4]),
      node(4, 'tick'),
      node(5, '(idle)'),
    ],
    startTime: 0,
    endTime: 50_000,
    samples: [2, 3, 4, 5, 3],
    timeDeltas: [1000, 1000, 1000, 1000, 40_000],
  })

  expect(tree.busy).toBe(4)
  expect(tree.list).toEqual([
    { name: 'move', place: 'src/main.ts:4', self: 2, total: 3 },
    { name: 'tick', place: 'src/main.ts:3', self: 1, total: 4 },
    { name: 'tick', place: 'src/main.ts:5', self: 1, total: 1 },
  ])

  expect(tree.calls).toMatchObject([
    { name: 'tick', total: 4, calls: [{ name: 'move', total: 3 }] },
  ])
})
