import { expect, test } from 'bun:test'

import { MapCamera } from '../../../page/src/utils/camera/index.ts'

test('fits the world and keeps the point it zooms on still', () => {
  const camera = new MapCamera()
  camera.fit([1, 1, 0, 0, 2, 1, 200, 100], 480, 480)
  expect([camera.across(0, 480), camera.across(200, 480)]).toEqual([40, 440])
  expect(camera.ruler(120)).toBe(50)

  camera.zoom(2, 200, 0)
  expect(camera.across(200, 480)).toBeCloseTo(440, 6)
  expect(camera.across(0, 480)).toBeCloseTo(-360, 6)

  camera.fit([1, 1, 900, 900], 480, 480)
  expect(camera.across(200, 480)).toBeCloseTo(440, 6)
  camera.reset()
  camera.fit([1, 1, 900, 900], 480, 480)
  expect(camera.across(900, 480)).toBe(240)
})
