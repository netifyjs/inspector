<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import type {
  InspectedMember,
  InspectedWorld,
} from '../../../../src/report/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import type { FleetPart } from '../../types/fleet/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * One process of the table
 */
type MemberRow = {
  /**
   * The process
   */
  readonly member: InspectedMember
  /**
   * What each column says
   */
  readonly cells: readonly string[]
}

/**
 * Columns after the name
 */
const COLUMNS: readonly string[] = [
  'Connected',
  'Slowest tick',
  'Sent/s',
  'Processor',
  'Memory',
  'Up',
  'Process id',
]

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the table shows
 */
const { roster, parts, only } = storeToRefs<typeof inspector>(inspector)

/**
 * Whether they're on more than one machine
 */
const isSpread = computed<boolean>(
  () =>
    new Set<string>((roster.value?.processes ?? []).map(({ host }) => host))
      .size > 1,
)

/**
 * Longest tick of the last second
 * @param worlds worlds of the process
 */
const tick = (worlds: readonly InspectedWorld[]): string => {
  const ticks = worlds.flatMap(({ ticks: all }) => all)
  return ticks.length === 0 ? '–' : Amount.time(Math.max(...ticks))
}

/**
 * What the columns say about a process
 * @param member the process
 * @param part its numbers, or null
 */
const describe = (
  member: InspectedMember,
  part: FleetPart | null,
): readonly string[] => {
  const life = [
    Amount.age(Date.now() - member.started),
    member.thread === null
      ? String(member.pid)
      : `${String(member.pid)}, thread ${String(member.thread)}`,
  ]
  if (part === null) return ['–', '–', '–', '–', '–', ...life]

  const { server, worlds } = part.stats
  return [
    Amount.count(server.tcp + server.websocket + server.udp),
    tick(worlds),
    Amount.size(server.sent),
    `${(server.load * 100).toFixed(0)}%`,
    Amount.size(server.memory),
    ...life,
  ]
}

/**
 * Every process with its numbers
 */
const rows = computed<readonly MemberRow[]>(() =>
  (roster.value?.processes ?? []).map((member): MemberRow => {
    const part =
      parts.value.find((one): boolean => one.member.id === member.id) ?? null

    return { member, cells: describe(member, part) }
  }),
)

/**
 * How the clusters are doing in a few words
 */
const note = computed<string>(() => {
  const workers = parts.value.flatMap(({ stats }) => [
    ...stats.scaling.clusters.map(({ size, restarts }) => ({ size, restarts })),
    ...stats.scaling.groups,
  ])
  if (workers.length === 0) return ''

  let size = 0
  let restarts = 0
  for (const one of workers) {
    size += one.size
    restarts += one.restarts
  }

  const crashes = restarts === 1 ? '1 restart' : `${String(restarts)} restarts`
  return `${String(size)} workers, ${restarts === 0 ? 'no restarts' : crashes}`
})
</script>

<template>
  <section class="members" aria-labelledby="members">
    <header>
      <h2 id="members">Processes</h2>
      <p>{{ note }}</p>
    </header>
    <table>
      <thead>
        <tr class="label">
          <th scope="col">Name</th>
          <th v-if="isSpread" scope="col">Machine</th>
          <th v-for="column in COLUMNS" :key="column" scope="col">
            {{ column }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ member, cells } in rows"
          :key="member.id"
          :class="{ picked: member.id === only }"
        >
          <td>
            <button
              type="button"
              :aria-pressed="member.id === only"
              :title="`${member.runtime}. Click to show only this one`"
              @click="
                inspector.pickProcess(member.id === only ? null : member.id)
              "
            >
              {{ member.name }}
            </button>
          </td>
          <td v-if="isSpread">{{ member.host }}</td>
          <td v-for="(cell, index) in cells" :key="index" class="number">
            {{ cell }}
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.members {
  overflow-x: auto;
  border-bottom: 1px solid var(--line);
}

header {
  display: flex;
  justify-content: space-between;
  padding: 16px 24px 12px;
}

h2 {
  font-size: 14px;
  font-weight: 600;
}

p {
  color: var(--muted);
}

th {
  padding: 0 0 8px 20px;
  font-weight: 400;
  text-align: right;
  white-space: nowrap;
}

td {
  height: 40px;
  padding: 0 0 0 20px;
  border-top: 1px solid var(--line);
  text-align: right;
  white-space: nowrap;
}

th:first-child,
td:first-child {
  padding-left: 24px;
  text-align: left;
}

th:last-child,
td:last-child {
  padding-right: 24px;
}

tbody tr {
  position: relative;
}

tbody tr:hover {
  background: var(--chip);
}

td button {
  font-weight: 500;
}

td button::after {
  position: absolute;
  inset: 0;
  content: '';
}

.picked,
tbody .picked:hover {
  background: var(--fg);
  color: var(--surface);
}

@media (max-width: 700px) {
  header {
    padding: 16px 16px 12px;
  }

  th:first-child,
  td:first-child {
    padding-left: 16px;
  }
}
</style>
