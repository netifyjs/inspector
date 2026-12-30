import { WorkerGroup } from '@netifyjs/netify'

const timer = setInterval((): void => undefined, 1000)

WorkerGroup.onStop((): void => {
  clearInterval(timer)
})
