import { expect, test } from 'bun:test'

import { Tape } from '../../../page/src/utils/tape/index.ts'

const fresh = (before: string, after: string): number =>
  Tape.fresh<string>(
    before.split(''),
    after.split(''),
    (left, right) => left === right,
  )

test('counts what went by since last time', () => {
  expect(fresh('', 'cba')).toBe(3)
  expect(fresh('cba', 'cba')).toBe(0)
  expect(fresh('cba', 'edc')).toBe(2)
  expect(fresh('aaa', 'baa')).toBe(1)
  expect(fresh('cba', 'fed')).toBe(3)
})
