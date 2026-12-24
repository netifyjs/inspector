import { fileURLToPath } from 'node:url'

import { Cluster, ShardLink, WorkerGroup } from '@netifyjs/netify'
import { BinaryProtocol, Entity, Field, SyncWorld } from '@netifyjs/protocol'

/**
 * Something to look at
 * @class
 */
class Rock extends Entity.of({ x: Field.uint8() }) {}

const script = fileURLToPath(import.meta.url)
const timer = setInterval((): void => undefined, 1000)

if (Cluster.workerId === null) {
  const cluster = new Cluster({ script, workers: 2 }).start()
  process.on('SIGTERM', (): void => {
    clearInterval(timer)
    void cluster.stop()
  })
} else if (process.env['THREADS'] === undefined) {
  const link = await ShardLink.open()
  if (link.id === 0) {
    new WorkerGroup({ script, workers: 1, env: { THREADS: 'yes' } }).start()
  }

  Cluster.ready()
} else {
  const protocol = BinaryProtocol.of({
    role: 'server',
    length: 2,
    opcode: 1,
  }).entity<Rock>(1, Rock)

  const world = SyncWorld.of(protocol, { name: 'attic' })
  setInterval((): void => {
    world.tick()
  }, 20)
}
