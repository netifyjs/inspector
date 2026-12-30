#!/usr/bin/env node
import { CommandArguments, ServerRunner } from '../index.ts'

try {
  const options = CommandArguments.read(process.argv.slice(2), process.env)
  if (options === null) console.log(CommandArguments.help)
  else process.exitCode = await new ServerRunner(options).run()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
