import type { ProbedCosts, ProbedKind, ProbedWorld } from '@netifyjs/protocol'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'

import type {
  ConnectionColumn,
  InspectedConnection,
  InspectedFocus,
  InspectedMember,
  InspectedMove,
  InspectedPlayer,
  InspectedView,
  InspectorHello,
  InspectorNews,
  InspectorReport,
  InspectorRequest,
  InspectorRoster,
  InspectorStats,
} from '../../../../src/report/index.ts'
import { useDiary } from '../diary/index.ts'
import type { PlacedConnection } from '../../types/connection/index.ts'
import type { FleetPart, FleetReport } from '../../types/fleet/index.ts'
import type { Happening } from '../../types/happening/index.ts'
import type { PacketKey } from '../../types/packet/index.ts'
import type { PageName } from '../../types/page/index.ts'
import type { NamedPlace, Place } from '../../types/place/index.ts'
import type { PassedProblem, Problem } from '../../types/problem/index.ts'
import { Connection } from '../../utils/connection/index.ts'
import { Fleet } from '../../utils/fleet/index.ts'
import { ProblemFinder } from '../../utils/problems/index.ts'
import { TroubleProblems } from '../../utils/problems/trouble/index.ts'

/**
 * Ticks the page remembers
 */
const HISTORY = 1000

/**
 * Seconds a problem stays on the list
 */
const MEMORY = 10

/**
 * Players and processes on the list of what happened
 */
const EVENTS = 200

/**
 * Most problems kept after they stopped
 */
const PASSED = 20

/**
 * Pages in order
 */
const PAGES: readonly PageName[] = [
  'Overview',
  'Processes',
  'Connections',
  'Packets',
  'World',
  'Logs',
  'Processor',
]

/**
 * What the server says, and what's picked
 */
export const useInspector = defineStore('inspector', () => {
  /**
   * What every process wrote down
   */
  const diary = useDiary()

  /**
   * Seconds that came in while it was paused
   */
  const unread: InspectorNews[] = []

  /**
   * Whether the server is there
   */
  const connected = ref<boolean>(false)

  /**
   * Every process, or null before the first message
   */
  const roster = shallowRef<InspectorRoster | null>(null)

  /**
   * Worlds of each process
   */
  const hellos = shallowRef<ReadonlyMap<number, InspectorHello>>(
    new Map<number, InspectorHello>(),
  )

  /**
   * Last numbers of each process
   */
  const reports = shallowRef<ReadonlyMap<number, InspectorStats>>(
    new Map<number, InspectorStats>(),
  )

  /**
   * World on show, or null
   */
  const place = shallowRef<Place | null>(null)

  /**
   * Process everything is narrowed down to, or null
   */
  const only = ref<number | null>(null)

  /**
   * Players who changed shards, newest first
   */
  const moves = shallowRef<readonly Happening[]>([])

  /**
   * What the process of the world on show said about it, or null
   */
  const hello = computed<InspectorHello | null>(() => {
    const said = hellos.value.get(place.value?.process ?? -1) ?? null
    return said?.world === place.value?.world ? said : null
  })

  /**
   * The world right now, or null
   */
  const live = shallowRef<ProbedWorld | null>(null)

  /**
   * Page picked last
   */
  const page = ref<PageName>('Overview')

  /**
   * Whether the numbers stand still
   */
  const paused = ref<boolean>(false)

  /**
   * Every world there is
   */
  const places = computed<readonly NamedPlace[]>(() =>
    Fleet.places(
      (roster.value?.processes ?? []).map((member) => [
        member,
        hellos.value.get(member.id)?.worlds ?? [],
      ]),
    ),
  )

  /**
   * The processes on their own
   */
  const parts = computed<readonly FleetPart[]>(() =>
    (roster.value?.processes ?? []).flatMap((member): FleetPart[] => {
      const stats = reports.value.get(member.id)
      return stats === undefined ? [] : [{ member, stats }]
    }),
  )

  /**
   * The processes that count
   */
  const counted = computed<readonly FleetPart[]>(() =>
    only.value === null
      ? parts.value
      : parts.value.filter(({ member }): boolean => member.id === only.value),
  )

  /**
   * Whether any server speaks a protocol
   */
  const hasPackets = computed<boolean>(() =>
    [...hellos.value.values()].some((said): boolean => said.hasPackets),
  )

  /**
   * Pages with something on them
   */
  const pages = computed<readonly PageName[]>(() =>
    PAGES.filter((name: PageName): boolean => {
      if (name === 'World') return places.value.length > 0

      return name !== 'Packets' || hasPackets.value
    }),
  )

  /**
   * Page on show
   */
  const shown = computed<PageName>(() =>
    pages.value.includes(page.value) ? page.value : 'Overview',
  )

  /**
   * Every process added up, or null
   */
  const sum = computed<FleetReport | null>(() =>
    reports.value.size === 0 ? null : Fleet.sum(counted.value),
  )

  /**
   * Everything for the last second, or null
   */
  const report = computed<FleetReport | null>(() => {
    if (sum.value === null || !isNarrowed.value) return sum.value

    const own = reports.value.get(chosen.value?.process ?? -1)
    return { ...sum.value, packets: own?.packets ?? [] }
  })

  /**
   * Bytes received in each second, oldest first
   */
  const received = shallowRef<readonly number[]>([])

  /**
   * Bytes sent in each second, oldest first
   */
  const sent = shallowRef<readonly number[]>([])

  /**
   * Problems and how many seconds ago each was seen
   */
  const recent = shallowRef<ReadonlyMap<string, readonly [Problem, number]>>(
    new Map<string, readonly [Problem, number]>(),
  )

  /**
   * Direction and name of the open packet class, or null
   */
  const packet = ref<PacketKey | null>(null)

  /**
   * Numbers of the world on show, or null
   */
  const stats = computed<InspectedView | null>(
    () => reports.value.get(place.value?.process ?? -1)?.world ?? null,
  )

  /**
   * Problems that stopped, last one first
   */
  const passed = shallowRef<readonly PassedProblem[]>([])

  /**
   * What stands out
   */
  const problems = computed<readonly Problem[]>(() =>
    [...recent.value.values()].map(([problem]): Problem => problem),
  )

  /**
   * How long each tick took in ms, oldest first
   */
  const ticks = shallowRef<readonly number[]>([])

  /**
   * Part of a name or address to look for
   */
  const search = ref<string>('')

  /**
   * What the connections are sorted by
   */
  const column = ref<ConnectionColumn>('name')

  /**
   * The picked connection, or null
   */
  const chosen = shallowRef<PlacedConnection | null>(null)

  /**
   * Its handlers and bytes, or null before they're in
   */
  const focus = shallowRef<InspectedFocus | null>(null)

  /**
   * Whether it's closed
   */
  const isGone = ref<boolean>(false)

  /**
   * Whether the packets are only its own
   */
  const isNarrowed = computed<boolean>(() => focus.value?.hasPackets === true)

  /**
   * Connections that fit, in order
   */
  const connections = computed<readonly PlacedConnection[]>(() =>
    Fleet.connections(counted.value, search.value, column.value),
  )

  /**
   * The ones with the most traffic
   */
  const busiest = computed<readonly PlacedConnection[]>(() =>
    Fleet.connections(counted.value, '', 'traffic'),
  )

  /**
   * How many fit in all
   */
  const found = computed<number>(() => {
    let all = 0
    for (const one of counted.value) all += one.stats.connections.found
    return all
  })

  /**
   * Picked entity's id, or null
   */
  const entity = ref<number | null>(null)

  /**
   * Classes by number
   */
  const kinds = computed<ReadonlyMap<number, ProbedKind>>(
    () =>
      new Map<number, ProbedKind>(
        (hello.value?.kinds ?? []).map((kind): [number, ProbedKind] => [
          kind.number,
          kind,
        ]),
      ),
  )

  /**
   * The picked connection in the world on show, or null
   */
  const picked = computed<InspectedPlayer | null>(() => {
    const { process, id } = chosen.value ?? {}
    if (id === undefined || process !== place.value?.process) return null

    return (
      stats.value?.players.find(
        (one: InspectedPlayer): boolean => one.connection === id,
      ) ?? null
    )
  })

  /**
   * Players by the entity their view follows
   */
  const owners = computed<ReadonlyMap<number, InspectedPlayer>>(() => {
    const followed = new Map<number, InspectedPlayer>()
    for (const one of stats.value?.players ?? []) {
      if (one.entity !== null) followed.set(one.entity, one)
    }

    return followed
  })

  /**
   * Costs on show, or null
   */
  const costs = computed<ProbedCosts | null>(
    () => stats.value?.focus ?? stats.value?.costs ?? null,
  )

  /**
   * World picked by hand, or null
   */
  const wanted = shallowRef<Place | null>(null)

  /**
   * Ticket of a picked player between shards, or null
   */
  const ticket = ref<string | null>(null)

  /**
   * Seconds since they left
   */
  let away = 0

  /**
   * Whether the picked player's entity still has to be picked
   */
  let isBlind = false

  /**
   * Seconds the picked connection hasn't been there
   */
  let missed = 0

  /**
   * Processes players arrived at by ticket
   */
  const arrivals = new Map<string, number>()

  /**
   * Everything that happened, newest first
   */
  const happenings = computed<readonly Happening[]>(() =>
    [
      ...(roster.value?.events ?? []).map(
        ({ at, kind, name, process }): Happening => ({
          key: `${kind} ${String(process)}`,
          at,
          who: name,
          what: kind,
        }),
      ),
      ...moves.value,
    ]
      .sort((left: Happening, right: Happening): number => right.at - left.at)
      .slice(0, EVENTS),
  )

  const clear = (): void => {
    live.value = null
    ticks.value = []
    entity.value = null
  }

  const choose = (row: PlacedConnection | null): void => {
    ticket.value = null
    chosen.value = row
    focus.value = null
    isGone.value = false
    missed = 0
  }

  const connection = new Connection(
    (message: InspectorReport): void => {
      hear(message)
    },
    (isThere: boolean): void => {
      if (connected.value && !isThere) {
        clear()
        choose(null)
        diary.finish(null)
        roster.value = null
        hellos.value = new Map<number, InspectorHello>()
        reports.value = new Map<number, InspectorStats>()
        place.value = null
        only.value = null
        received.value = []
        sent.value = []
      }

      connected.value = isThere
      if (isThere) ask()
    },
  )

  const wishes = (): Pick<InspectorRequest, 'packet' | 'search' | 'column'> => {
    const isListed = shown.value === 'Connections'
    return {
      packet: packet.value?.name ?? null,
      search: isListed ? search.value : '',
      column: isListed ? column.value : 'traffic',
    }
  }

  const ask = (): void => {
    const at = place.value
    const process = chosen.value?.process ?? at?.process ?? null
    connection.ask({
      process,
      world: at?.process === process ? at.world : null,
      connection: chosen.value?.id ?? null,
      token: null,
      entity: entity.value,
      ...wishes(),
    })
  }

  const go = (to: Place | null): void => {
    clear()
    place.value = to
    ask()
  }

  const remember = (): void => {
    const known = new Map<string, readonly [Problem, number]>()
    const gone = new Map<string, PassedProblem>(
      passed.value.map((one): [string, PassedProblem] => [
        one.problem.key,
        one,
      ]),
    )

    for (const [key, [problem, age]] of recent.value) {
      if (age < MEMORY) known.set(key, [problem, age + 1])
      else gone.set(key, { problem, at: Date.now() - MEMORY * 1000 })
    }

    const found = [
      ...ProblemFinder.find(parts.value, kinds.value),
      ...TroubleProblems.find(diary.lines, diary.lives, diary.latest),
    ]

    for (const problem of found) {
      known.set(problem.key, [problem, 0])
      gone.delete(problem.key)
    }

    passed.value = [...gone.values()]
      .sort((left, right): number => right.at - left.at)
      .slice(0, PASSED)

    recent.value = known
  }

  const settle = (): void => {
    const isAt = (one: Place, other: Place | null): boolean =>
      one.world === other?.world && one.process === other.process

    const known = places.value
    const best =
      known.find((one): boolean => isAt(one, wanted.value)) ??
      known.find((one): boolean => one.world === wanted.value?.world) ??
      known.find((one): boolean => isAt(one, place.value)) ??
      known[0] ??
      null
    if (best === null && place.value === null) return
    if (best === null || !isAt(best, place.value)) go(best)
  }

  const chase = (): void => {
    const token = ticket.value
    const process = arrivals.get(token ?? '')
    if (token === null || process === undefined) return

    connection.ask({
      process,
      world: null,
      connection: null,
      token,
      entity: null,
      ...wishes(),
    })
  }

  const nameProcess = (process: number): string =>
    roster.value?.processes.find(
      ({ id }: InspectedMember): boolean => id === process,
    )?.name ?? ''

  const nameShard = (shard: number): string =>
    roster.value?.processes.find((one): boolean => one.shard === shard)?.name ??
    `shard ${String(shard)}`

  const track = (process: number, next: readonly InspectedMove[]): void => {
    if (next.length === 0) return

    const from = nameProcess(process)
    const left: Happening[] = []
    for (const { direction, name, shard, token, at, isPicked } of next) {
      if (direction === 'in') {
        arrivals.set(token, process)
        continue
      }

      const what = `went from ${from} to ${nameShard(shard)}`
      left.push({ key: token, at, who: name, what })
      if (!isPicked || process !== chosen.value?.process) continue

      ticket.value = token
      away = 0
    }

    for (const token of arrivals.keys()) {
      if (arrivals.size <= HISTORY) break
      arrivals.delete(token)
    }

    moves.value = [...left.reverse(), ...moves.value].slice(0, EVENTS)
    chase()
  }

  const follow = (process: number, next: InspectedFocus | null): void => {
    const one = chosen.value
    if (one?.process !== process || ticket.value !== null) return
    if (next === null) {
      missed += 1
      isGone.value = missed > 1
      return
    }

    if (next.connection.id !== one.id) return

    missed = 0
    isGone.value = false
    focus.value = next
    chosen.value = { ...one, ...next.connection }
    const { world } = next.connection
    const at = place.value
    if (world === null || (at?.process === process && at.world === world)) {
      return
    }

    wanted.value = { process, world }
    isBlind = true
    go(wanted.value)
  }

  const count = (process: number, next: InspectorStats): void => {
    reports.value = new Map<number, InspectorStats>(reports.value).set(
      process,
      next,
    )

    track(process, next.moves)
    follow(process, next.focus)
    if (process !== place.value?.process) return

    ticks.value = [...ticks.value, ...(next.world?.ticks ?? [])].slice(-HISTORY)
    if (!isBlind || picked.value === null) return

    isBlind = false
    pickEntity(picked.value.entity)
  }

  const meet = (process: number, next: InspectorHello): void => {
    hellos.value = new Map<number, InspectorHello>(hellos.value).set(
      process,
      next,
    )

    if (ticket.value === null) {
      settle()
      return
    }

    const isTheirs = arrivals.get(ticket.value) === process
    const before = chosen.value
    if (!isTheirs || next.connection === null || before === null) return

    const { connection: id, world } = next
    const name = nameProcess(process)
    choose({ ...before, id, process, processName: name, world })
    if (world !== null) wanted.value = { process, world }
    isBlind = true
    go(world === null ? place.value : wanted.value)
  }

  const attend = (next: InspectorRoster): void => {
    roster.value = next
    diary.settle(next.processes)
    const isHere = ([id]: readonly [number, unknown]): boolean =>
      next.processes.some((member): boolean => member.id === id)

    hellos.value = new Map<number, InspectorHello>(
      [...hellos.value].filter(isHere),
    )

    reports.value = new Map<number, InspectorStats>(
      [...reports.value].filter(isHere),
    )

    if (only.value !== null && !isHere([only.value, null])) only.value = null
    if (chosen.value !== null && !isHere([chosen.value.process, null])) {
      isGone.value = true
    }

    if (ticket.value === null) settle()
  }

  const hear = (message: InspectorReport): void => {
    if (message.type === 'roster') {
      attend(message)
      return
    }

    if (message.type === 'past') {
      diary.recall(message)
      return
    }

    if (message.type === 'news') {
      if (paused.value) unread.push(message)
      else diary.add(message)

      return
    }

    if (message.type === 'profile') {
      diary.finish(message)
      return
    }

    const { process, report: said } = message
    if (said.type === 'hello') meet(process, said)
    else if (paused.value) return
    else if (said.type === 'stats') count(process, said)
    else if (process === place.value?.process) live.value = said.world
  }

  const pulse = (): void => {
    if (paused.value || report.value === null) return

    remember()
    if (ticket.value !== null && ++away > MEMORY) {
      ticket.value = null
      isGone.value = true
      settle()
    }

    const { server } = report.value
    received.value = [...received.value, server.received].slice(-HISTORY)
    sent.value = [...sent.value, server.sent].slice(-HISTORY)
  }

  /**
   * Starts listening
   */
  const open = (): void => {
    connection.open()
    setInterval(pulse, 1000)
  }

  /**
   * Shows another world
   * @param to where it is
   */
  const pickWorld = (to: Place): void => {
    paused.value = false
    choose(null)
    wanted.value = to
    go(to)
  }

  /**
   * Narrows everything down to a process
   * @param id its number, or null for all of them
   */
  const pickProcess = (id: number | null): void => {
    only.value = id
    received.value = []
    sent.value = []
  }

  /**
   * Looks at a connection up close
   * @param row the connection, or null
   */
  const pickConnection = (row: PlacedConnection | null): void => {
    choose(row)
    if (row === null) {
      entity.value = null
      ask()
      return
    }

    paused.value = false
    const { process, world } = row
    const isHere = place.value?.process === process
    if (world !== null && (!isHere || place.value?.world !== world)) {
      wanted.value = { process, world }
      isBlind = true
      go(wanted.value)
      return
    }

    entity.value = picked.value?.entity ?? null
    isBlind = picked.value === null
    ask()
  }

  /**
   * Looks at a player on the map up close
   * @param one the player, or null
   */
  const pickPlayer = (one: InspectedPlayer | null): void => {
    const process = place.value?.process ?? -1
    const part = parts.value.find(({ member }) => member.id === process)
    if (one?.connection == null || part === undefined) {
      pickConnection(null)
      if (one !== null) pickEntity(one.entity)
      return
    }

    const { name, link, rtt, waiting, connection: id } = one
    const row =
      part.stats.connections.rows.find((other): boolean => other.id === id) ??
      ({
        id,
        name,
        rtt,
        waiting,
        isNamed: true,
        address: '',
        server: '',
        transport: link,
        world: place.value?.world ?? null,
        received: 0,
        sent: one.bytes,
        total: 0,
        isPaused: false,
        thread: null,
      } satisfies InspectedConnection)

    pickConnection(Fleet.placed(part, row))
  }

  /**
   * Opens a packet class
   * @param key direction and name, or null
   */
  const pickPacket = (key: PacketKey | null): void => {
    packet.value = key
    if (ticket.value === null) ask()
  }

  /**
   * Records where the processor time of a process goes
   * @param process number of the process
   * @param seconds how long
   */
  const record = (process: number, seconds: number): void => {
    diary.expect(process, seconds)
    connection.record({ record: process, seconds })
  }

  /**
   * Shows what was logged around a moment
   * @param at the moment
   */
  const goBack = (at: number): void => {
    diary.moment = at
    page.value = 'Logs'
  }

  /**
   * Goes to the page that shows a problem
   * @param problem the problem
   */
  const visit = (problem: Problem): void => {
    page.value = problem.page
    if (problem.packet !== null) {
      pickPacket({ name: problem.packet, direction: 'in' })
    }

    if (problem.place !== null) pickWorld(problem.place)
    if (problem.connection !== null) pickConnection(problem.connection)
  }

  /**
   * Looks at an entity up close
   * @param id its id, or null
   */
  const pickEntity = (id: number | null): void => {
    entity.value = id
    ask()
  }

  /**
   * What to call an entity
   * @param id its id
   * @param kind number of its class
   */
  const nameOf = (id: number, kind: number): string =>
    owners.value.get(id)?.name ??
    `${kinds.value.get(kind)?.name ?? ''} #${String(id)}`

  watch(shown, (name: PageName): void => {
    const { process } = chosen.value ?? {}
    if (name === 'World' && process !== place.value?.process) choose(null)
    if (ticket.value === null) ask()
  })

  watch(paused, (isPaused: boolean): void => {
    if (isPaused) return

    for (const news of unread.splice(0)) diary.add(news)
  })

  watch([search, column], (): void => {
    if (ticket.value === null) ask()
  })

  return {
    page,
    pages,
    shown,
    hasPackets,
    search,
    column,
    connections,
    busiest,
    found,
    chosen,
    focus,
    isGone,
    isNarrowed,
    pickConnection,
    paused,
    roster,
    parts,
    place,
    places,
    only,
    ticket,
    happenings,
    pickProcess,
    report,
    received,
    sent,
    problems,
    passed,
    packet,
    pickPacket,
    visit,
    record,
    goBack,
    connected,
    hello,
    live,
    stats,
    ticks,
    entity,
    kinds,
    picked,
    owners,
    costs,
    open,
    pickWorld,
    pickPlayer,
    pickEntity,
    nameOf,
  }
})
