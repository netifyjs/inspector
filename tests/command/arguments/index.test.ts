import { expect, test } from 'bun:test'

import { TokenKeys } from '../../../src/keys/index.ts'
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
    page: {
      port: 7000,
      hostname: '127.0.0.1',
      token: null,
      agents: null,
      tls: null,
    },
    join: null,
  })

  const token = 'a long enough token'
  const joining = ['--join', '[::1]:7099', '--token', token, 'a.ts']
  const join = {
    hostname: '::1',
    port: 7099,
    secret: TokenKeys.agents(token),
  }

  expect(CommandArguments.read(joining)?.join).toEqual(join)

  const quiet = ['--join', '[::1]:7099', 'a.ts']
  const environment = { NETIFY_INSPECTOR_TOKEN: token }
  expect(CommandArguments.read(quiet, environment)?.join).toEqual(join)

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
  expect(read('--cert', 'a.pem', 'a.ts')).toThrow('Key is missing')
  for (const place of ['game', 'game:0']) {
    expect(
      read('--join', place, '--token', 'a long enough token', 'a.ts'),
    ).toThrow('Address is invalid')
  }
})
