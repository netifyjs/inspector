import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import type {
  Dated,
  InspectedEnding,
  InspectedLine,
  InspectedMember,
  InspectorNews,
  InspectorPast,
  InspectorProfile,
} from '../../../../src/report/index.ts'
import type { Life } from '../../types/life/index.ts'
import type { LoggedGroup } from '../../types/logged/index.ts'

/**
 * Most lines and most endings kept on the page
 */
const MOST = 2000

/**
 * Milliseconds of samples kept on the page
 */
const LONGEST = 2 * 60 * 60 * 1000

/**
 * Milliseconds either side of a moment that count as then
 */
const AROUND = 5000

/**
 * What every process wrote down, live and from before the page opened
 */
export const useDiary = defineStore('diary', () => {
  /**
   * Processes by number, stopped ones included
   */
  const lives = shallowRef<ReadonlyMap<number, Life>>(new Map<number, Life>())

  /**
   * What was logged, oldest first
   */
  const lines = shallowRef<readonly Dated<InspectedLine>[]>([])

  /**
   * Connections that ended, oldest first
   */
  const endings = shallowRef<readonly Dated<InspectedEnding>[]>([])

  /**
   * Lines and endings there was no room for
   */
  const missed = ref<number>(0)

  /**
   * Last recording
   */
  const recording = shallowRef<InspectorProfile | null>(null)

  /**
   * When the running recording is done, or null
   */
  const until = ref<number | null>(null)

  /**
   * Number of the process being recorded, or null
   */
  const recorded = ref<number | null>(null)

  /**
   * Moment the lists are narrowed down to, or null
   */
  const moment = ref<number | null>(null)

  /**
   * Time of the newest sample
   */
  const latest = computed<number>(() => {
    let at = 0
    for (const { samples } of lives.value.values()) {
      at = Math.max(at, samples.at(-1)?.at ?? 0)
    }

    return at
  })

  /**
   * Number of the process with the most to do, or null
   */
  const busiest = computed<number | null>(() => {
    let found: number | null = null
    let most = -1
    for (const [process, { stopped, samples }] of lives.value) {
      const load = samples.at(-1)?.load ?? 0
      if (stopped !== null || load <= most) continue

      found = process
      most = load
    }

    return found
  })

  /**
   * Reads everything from before the page opened
   * @param past what there is
   */
  const recall = (past: InspectorPast): void => {
    lives.value = new Map<number, Life>(
      past.processes.map(({ process, ...life }): [number, Life] => [
        process,
        life,
      ]),
    )

    lines.value = join<Dated<InspectedLine>>([], past.lines)
    endings.value = join<Dated<InspectedEnding>>([], past.endings)
    missed.value = 0
  }

  /**
   * Adds things to a list, oldest first
   * @param known what's in it
   * @param next what to add
   */
  const join = <T extends { readonly at: number }>(
    known: readonly T[],
    next: readonly T[],
  ): readonly T[] =>
    [...known, ...next]
      .sort((left: T, right: T): number => left.at - right.at)
      .slice(-MOST)

  /**
   * Adds a second to a process
   * @param news what happened in it
   */
  const add = (news: InspectorNews): void => {
    const { process, sample } = news
    const life = lives.value.get(process)
    const samples = [...(life?.samples ?? []), sample]
    const old = samples.findIndex(({ at }): boolean => at > sample.at - LONGEST)
    lives.value = new Map<number, Life>(lives.value).set(process, {
      name: life?.name ?? '',
      stopped: life?.stopped ?? null,
      samples: old > 0 ? samples.slice(old) : samples,
    })

    missed.value += news.missed
    if (news.lines.length > 0) {
      lines.value = join<Dated<InspectedLine>>(lines.value, news.lines)
    }

    if (news.endings.length > 0) {
      endings.value = join<Dated<InspectedEnding>>(endings.value, news.endings)
    }
  }

  /**
   * Takes a finished recording
   * @param profile the recording, or null if its process stopped
   */
  const finish = (profile: InspectorProfile | null): void => {
    recording.value = profile
    recorded.value = null
    until.value = null
  }

  /**
   * Notes which processes are running and what they're called
   * @param running the ones that are
   */
  const settle = (running: readonly InspectedMember[]): void => {
    const names = new Map<number, string>(
      running.map(({ id, name }): [number, string] => [id, name]),
    )

    const known = [...lives.value].map(([process, life]): [number, Life] => {
      const name = names.get(process)
      if (name !== undefined) return [process, { ...life, name }]

      return [process, { ...life, stopped: life.stopped ?? Date.now() }]
    })

    const fresh = running
      .filter(({ id }): boolean => !lives.value.has(id))
      .map(({ id, name }): [number, Life] => [
        id,
        { name, stopped: null, samples: [] },
      ])

    lives.value = new Map<number, Life>([...known, ...fresh])
    if (recorded.value !== null && !names.has(recorded.value)) finish(null)
  }

  /**
   * Waits for a recording
   * @param process number of the process
   * @param seconds how long it takes
   */
  const expect = (process: number, seconds: number): void => {
    recording.value = null
    recorded.value = process
    until.value = Date.now() + seconds * 1000
  }

  /**
   * Whether something is from the picked process and moment
   * @param thing a line or an ending
   * @param process number of the picked process, or null
   */
  const isIn = (
    thing: Dated<object> & { at: number },
    process: number | null,
  ): boolean =>
    (process === null || thing.process === process) &&
    (moment.value === null || Math.abs(thing.at - moment.value) <= AROUND)

  /**
   * Puts lines that say the same together, newest first
   * @param all the lines, oldest first
   */
  const group = (
    all: readonly Dated<InspectedLine>[],
  ): readonly LoggedGroup[] => {
    const groups = new Map<string, LoggedGroup>()
    for (const line of all) {
      const key = `${line.level} ${line.text.replaceAll(/'[^']*'|"[^"]*"|\d+/g, '#')}`
      const known = groups.get(key)
      groups.delete(key)
      groups.set(key, {
        key,
        last: line,
        since: known?.since ?? line.at,
        count: (known?.count ?? 0) + 1,
      })
    }

    return [...groups.values()].reverse()
  }

  return {
    lives,
    lines,
    endings,
    missed,
    recording,
    until,
    moment,
    latest,
    busiest,
    recall,
    add,
    settle,
    expect,
    finish,
    isIn,
    group,
  }
})
