import { expect, test } from 'bun:test'

import {
  CommandArguments,
  type CommandOptions,
} from '../../../src/command/index.ts'

test('keeps its own options apart from the ones for the server', () => {
  expect(
    CommandArguments.read(['-p', '7000', '--watch', 'a.ts', '-p', '1']),
  ).toEqual({
    file: 'a.ts',
    rest: ['-p', '1'],
    runtime: null,
    watch: true,
    page: { port: 7000, hostname: '127.0.0.1', token: null, agents: null },
    join: null,
  })

  const secret = 'a long enough token'
  const joining = ['--join', '[::1]:7099', '--token', secret, 'a.ts']
  expect(CommandArguments.read(joining)?.join).toEqual({
    hostname: '::1',
    port: 7099,
    secret,
  })

  expect(CommandArguments.read(['a.ts', '--help'])?.rest).toEqual(['--help'])
  expect(CommandArguments.read(['--help'])).toBeNull()
})

test('says what is wrong with an option', () => {
  const read =
    (...words: string[]): (() => CommandOptions | null) =>
    (): CommandOptions | null =>
      CommandArguments.read(words)

  expect(read()).toThrow('File is missing')
  expect(read('-p', 'x', 'a.ts')).toThrow('Port is invalid')
  expect(read('--runtime', 'deno', 'a.ts')).toThrow('Runtime is unknown')
  expect(read('--host', '0.0.0.0', 'a.ts')).toThrow('need a token')
  expect(read('--join', 'game:7099', 'a.ts')).toThrow('Token is missing')
  expect(
    read('--join', 'game', '--token', 'a long enough token', 'a.ts'),
  ).toThrow('Address is invalid')
})
