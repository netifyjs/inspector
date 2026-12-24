import { TargetFinder } from '../finder/index.ts'
import { AgentLine } from '../line/index.ts'
import { AgentSettings } from '../settings/index.ts'

const line = new AgentLine(
  AgentSettings.read(process.env),
  (text: string): void => {
    process.stderr.write(`${text}\n`)
  },
)

new TargetFinder(line).start()
