import { BinaryProtocol, Entity, Field, SyncWorld } from '@netifyjs/protocol'

/**
 * Something to look at
 * @class
 */
class Rock extends Entity.of({ x: Field.uint8(), y: Field.uint8() }) {}

const build = (name?: string): SyncWorld =>
  SyncWorld.of(
    BinaryProtocol.of({ role: 'server', length: 2, opcode: 1 }).entity<Rock>(
      1,
      Rock,
    ),
    name === undefined ? {} : { name },
  )

const worlds = [build('cave'), build('cave'), build()]
const timer = setInterval((): void => {
  for (const world of worlds) world.tick()
}, 20)

console.log(process.argv.slice(2).join(' '))
process.on('SIGTERM', (): void => {
  clearInterval(timer)
  process.exitCode = 7
})
