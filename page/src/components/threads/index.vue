<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * A table of things processes have
 */
type ThreadTable = {
  /**
   * Its heading
   */
  readonly title: string
  /**
   * Columns after the process
   */
  readonly columns: readonly string[]
  /**
   * The process, then what each column says
   */
  readonly rows: readonly (readonly string[])[]
}

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Every process on its own
 */
const { parts } = storeToRefs<typeof inspector>(inspector)

/**
 * Threads, routers, gateways and pools, if there are any
 */
const tables = computed<readonly ThreadTable[]>(() =>
  [
    {
      title: 'Connection threads',
      columns: [
        'Server',
        'Thread',
        'Connections',
        'Busy',
        'Waiting',
        'Restarts',
      ],
      rows: parts.value.flatMap(({ member, stats }) =>
        stats.threads.map((one): readonly string[] => [
          member.name,
          one.server,
          String(one.number),
          one.connections === null ? '–' : Amount.count(one.connections),
          one.isRunning ? Amount.share(one.load) : 'down',
          Amount.size(one.waiting),
          Amount.count(one.restarts),
        ]),
      ),
    },
    {
      title: 'Routers',
      columns: [
        'Asks/s',
        'Answers/s',
        'Retries/s',
        'Failed/s',
        'Sent/s',
        'Received/s',
        'Dropped/s',
        'Waiting',
        'Scatters/s',
      ],
      rows: parts.value.flatMap(({ member, stats }) =>
        stats.scaling.routers.map((one): readonly string[] => [
          member.name,
          Amount.count(one.asked),
          Amount.count(one.answered),
          Amount.count(one.retries),
          Amount.count(one.failures),
          Amount.count(one.sent),
          Amount.count(one.received),
          Amount.count(one.dropped),
          Amount.count(one.held),
          Amount.count(one.scattered),
        ]),
      ),
    },
    {
      title: 'Worker pools',
      columns: [
        'Threads',
        'Running',
        'Waiting',
        'Done/s',
        'Failed/s',
        'Restarts',
      ],
      rows: parts.value.flatMap(({ member, stats }) =>
        stats.scaling.pools.map((one): readonly string[] => [
          member.name,
          Amount.count(one.threads),
          Amount.count(one.running),
          Amount.count(one.queued),
          Amount.count(one.completed),
          Amount.count(one.failed),
          Amount.count(one.restarts),
        ]),
      ),
    },
    {
      title: 'Gateways',
      columns: [
        'Topics',
        'Listening',
        'Published/s',
        'Delivered/s',
        'Dropped/s',
      ],
      rows: parts.value.flatMap(({ member, stats }) =>
        stats.scaling.gateways.map((one): readonly string[] => [
          member.name,
          Amount.count(one.topics),
          Amount.count(one.channels),
          Amount.count(one.published),
          Amount.count(one.delivered),
          Amount.count(one.dropped),
        ]),
      ),
    },
  ].filter(({ rows }): boolean => rows.length > 0),
)
</script>

<template>
  <section
    v-for="{ title, columns, rows } in tables"
    :key="title"
    class="threads"
    :aria-label="title"
  >
    <h2>{{ title }}</h2>
    <table>
      <thead>
        <tr class="label">
          <th scope="col">Process</th>
          <th v-for="column in columns" :key="column" scope="col">
            {{ column }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in rows" :key="index">
          <td
            v-for="(cell, column) in row"
            :key="column"
            :class="{ number: column > 0 }"
          >
            {{ cell }}
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.threads {
  overflow-x: auto;
  border-bottom: 1px solid var(--line);
}

h2 {
  padding: 16px 24px 12px;
  font-size: 14px;
  font-weight: 600;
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

td:first-child {
  font-weight: 500;
}

th:last-child,
td:last-child {
  padding-right: 24px;
}

@media (max-width: 700px) {
  h2,
  th:first-child,
  td:first-child {
    padding-left: 16px;
  }
}
</style>
