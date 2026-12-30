import type { Profiler } from 'node:inspector'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { ProfiledCall, ProfiledFunction } from '../../report/index.ts'

/**
 * A function with what it called, still being added up
 */
type Branch = {
  /**
   * Its name
   */
  readonly name: string

  /**
   * File and line, or empty
   */
  readonly place: string

  /**
   * Milliseconds in its own code
   */
  self: number

  /**
   * Milliseconds in it and what it called
   */
  total: number

  /**
   * What it called
   */
  readonly calls: Map<string, Branch>
}

/**
 * Adds up a recording by function
 * @class
 */
export class ProfileTree {
  /**
   * Most functions in the list
   */
  private static readonly most: number = 100

  /**
   * Smallest share of the busy time worth showing
   */
  private static readonly least: number = 0.002

  /**
   * Names of the time nothing ran
   */
  private static readonly quiet: ReadonlySet<string> = new Set<string>([
    '(idle)',
    '(program)',
  ])

  /**
   * Everything that ran
   */
  private readonly root: Branch

  /**
   * Each function over the whole recording
   */
  private readonly functions: Map<string, ProfiledFunction>

  /**
   * @param profile the recording
   */
  public constructor(profile: Profiler.Profile) {
    this.root = ProfileTree.branch('', '')
    this.functions = new Map<string, ProfiledFunction>()
    this.add(profile)
  }

  /**
   * Milliseconds something ran
   */
  public get busy(): number {
    return this.root.total
  }

  /**
   * Busiest functions first
   */
  public get list(): readonly ProfiledFunction[] {
    return [...this.functions.values()]
      .sort(
        (left: ProfiledFunction, right: ProfiledFunction): number =>
          right.self - left.self || right.total - left.total,
      )
      .slice(0, ProfileTree.most)
  }

  /**
   * What called what, longest first
   */
  public get calls(): readonly ProfiledCall[] {
    return this.trim(this.root)
  }

  /**
   * Adds every sample to the functions it was in
   * @param profile the recording
   */
  private add({
    nodes,
    samples = [],
    timeDeltas = [],
  }: Profiler.Profile): void {
    const known = new Map<number, Profiler.ProfileNode>()
    const parents = new Map<number, number>()
    for (const node of nodes) {
      known.set(node.id, node)
      for (const child of node.children ?? []) parents.set(child, node.id)
    }

    const most = ProfileTree.longestStep(timeDeltas)
    const spent = new Map<number, number>()
    samples.forEach((id: number, index: number): void => {
      const step = Math.max(0, timeDeltas[index] ?? 0)
      const time = Math.min(most, step) / 1000
      spent.set(id, (spent.get(id) ?? 0) + time)
    })

    for (const [id, time] of spent) {
      const path: Profiler.ProfileNode[] = []
      for (
        let node = known.get(id);
        node !== undefined;
        node = known.get(parents.get(node.id) ?? -1)
      ) {
        if (node.callFrame.functionName !== '(root)') path.unshift(node)
      }

      const last = path.at(-1)
      if (last === undefined) continue
      if (ProfileTree.quiet.has(last.callFrame.functionName)) continue
      if (path.some(ProfileTree.isOwn)) continue

      this.spend(path, time)
    }
  }

  /**
   * Adds time to every function on a path
   * @param path functions from the outside in
   * @param time milliseconds
   */
  private spend(path: readonly Profiler.ProfileNode[], time: number): void {
    const seen = new Set<string>()
    let branch = this.root
    branch.total += time
    path.forEach(({ callFrame }, index: number): void => {
      const name = callFrame.functionName || '(anonymous)'
      const place = ProfileTree.place(callFrame)
      const key = `${name} ${place}`
      const next = branch.calls.get(key) ?? ProfileTree.branch(name, place)
      const isLast = index === path.length - 1
      branch.calls.set(key, next)
      next.total += time
      if (isLast) next.self += time

      const sum = this.functions.get(key) ?? { name, place, self: 0, total: 0 }
      this.functions.set(key, {
        ...sum,
        self: sum.self + (isLast ? time : 0),
        total: sum.total + (seen.has(key) ? 0 : time),
      })

      seen.add(key)
      branch = next
    })
  }

  /**
   * Leaves out what took next to no time
   * @param branch what to trim
   */
  private trim(branch: Branch): readonly ProfiledCall[] {
    const least = this.root.total * ProfileTree.least
    return [...branch.calls.values()]
      .filter(({ total }: Branch): boolean => total >= least)
      .sort((left: Branch, right: Branch): number => right.total - left.total)
      .map((one: Branch): ProfiledCall => ({
        name: one.name,
        place: one.place,
        total: one.total,
        calls: this.trim(one),
      }))
  }

  /**
   * Longest a sample can count for, as Bun skips the time nothing runs
   * @param steps microseconds before each sample
   */
  private static longestStep(steps: readonly number[]): number {
    const sorted = [...steps].sort(
      (left: number, right: number): number => left - right,
    )

    return 'bun' in process.versions
      ? (sorted[sorted.length >> 1] ?? 0)
      : Number.POSITIVE_INFINITY
  }

  /**
   * Whether a function belongs to the recorder
   * @param node where it is in the recording
   */
  private static readonly isOwn = ({
    callFrame,
  }: Profiler.ProfileNode): boolean =>
    /profile\/recorder\/index\.[jt]s$/.test(callFrame.url)

  /**
   * An empty branch
   * @param name name of the function
   * @param place its file and line
   */
  private static branch(name: string, place: string): Branch {
    return { name, place, self: 0, total: 0, calls: new Map<string, Branch>() }
  }

  /**
   * File and line of a function, or empty
   * @param frame where it is
   */
  private static place({
    url,
    lineNumber,
  }: Profiler.ProfileNode['callFrame']): string {
    if (url === '') return ''
    if (url.startsWith('node:') || url.startsWith('bun:')) return url

    const file = url.startsWith('file:') ? fileURLToPath(url) : url
    const near = relative(process.cwd(), file)
    const packages = near.lastIndexOf('node_modules/')
    const short = packages < 0 ? near : near.slice(packages + 13)
    return `${short}:${String(lineNumber + 1)}`
  }
}
