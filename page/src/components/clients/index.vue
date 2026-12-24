<script lang="ts" setup>
import { Search } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import type { ConnectionColumn } from '../../../../src/report/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import type { PlacedConnection } from '../../types/connection/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * A column of the table
 */
type Column = {
  /**
   * What it sorts by, or null
   */
  readonly by: ConnectionColumn | null
  /**
   * Its heading
   */
  readonly text: string
  /**
   * Whether it's a number
   */
  readonly isNumber: boolean
  /**
   * What it says about a connection
   * @param row the connection
   */
  readonly write: (row: PlacedConnection) => string
}

/**
 * Columns that sort upwards
 */
const TEXTS: ReadonlySet<ConnectionColumn | null> =
  new Set<ConnectionColumn | null>(['name', 'server', 'world'])

/**
 * What the server says, and what's picked
 */
const inspector = useInspector()

/**
 * The parts the list shows
 */
const { connections, found, chosen, search, column, places, roster, report } =
  storeToRefs<typeof inspector>(inspector)

/**
 * Whether two connections say something different
 * @param read what to compare
 */
const differs = (read: (row: PlacedConnection) => string): boolean =>
  new Set<string>(connections.value.map(read)).size > 1

/**
 * Columns that have something to say
 */
const columns = computed<readonly Column[]>(() => {
  const rows = connections.value
  const all: readonly (readonly [isUseful: boolean, column: Column])[] = [
    [
      rows.some(({ isNamed }): boolean => isNamed),
      {
        by: null,
        text: 'Address',
        isNumber: false,
        write: ({ address, isNamed }): string =>
          isNamed && address !== '' ? address : '–',
      },
    ],
    [
      (roster.value?.processes.length ?? 0) > 1,
      {
        by: null,
        text: 'Process',
        isNumber: false,
        write: ({ processName }): string => processName,
      },
    ],
    [
      differs(({ server }): string => server),
      {
        by: 'server',
        text: 'Server',
        isNumber: false,
        write: ({ server }): string => server,
      },
    ],
    [
      places.value.length > 0,
      {
        by: 'world',
        text: 'World',
        isNumber: false,
        write: ({ world }): string => world ?? '–',
      },
    ],
    [
      rows.some(({ rtt }): boolean => rtt !== null),
      {
        by: 'rtt',
        text: 'Ping',
        isNumber: true,
        write: ({ rtt }): string =>
          rtt === null ? '–' : `${String(Math.round(rtt))} ms`,
      },
    ],
    [
      true,
      {
        by: 'waiting',
        text: 'Waiting',
        isNumber: true,
        write: (row): string => Amount.waiting(row),
      },
    ],
    [
      true,
      {
        by: 'received',
        text: 'Received/s',
        isNumber: true,
        write: ({ received }): string => Amount.size(received),
      },
    ],
    [
      true,
      {
        by: 'sent',
        text: 'Sent/s',
        isNumber: true,
        write: ({ sent }): string => Amount.size(sent),
      },
    ],
  ]

  return all.flatMap(([isUseful, one]): Column[] => (isUseful ? [one] : []))
})

/**
 * What to say under the list, or nothing
 */
const note = computed<string>(() => {
  const more = found.value - connections.value.length
  if (connections.value.length > 0) {
    return more > 0 ? `${Amount.count(more)} more, search to find them` : ''
  }

  if (report.value === null) return 'Looking'

  return search.value === '' ? 'Nobody is connected' : 'Nobody found'
})

/**
 * Which way a column sorts
 * @param by what it sorts by, or null
 */
const direction = (
  by: ConnectionColumn | null,
): 'none' | 'ascending' | 'descending' => {
  if (by !== column.value) return 'none'

  return TEXTS.has(by) ? 'ascending' : 'descending'
}

/**
 * Whether a connection is the picked one
 * @param row the connection
 */
const isPicked = ({ id, process }: PlacedConnection): boolean =>
  id === chosen.value?.id && process === chosen.value.process

/**
 * Picks a connection, or lets go of it
 * @param row the connection
 */
const pick = (row: PlacedConnection): void => {
  inspector.pickConnection(isPicked(row) ? null : row)
}
</script>

<template>
  <section class="clients" aria-label="Connections">
    <header>
      <p>{{ Amount.count(found) }} {{ search === '' ? 'open' : 'found' }}</p>
      <label>
        <Search :size="14" aria-hidden="true" />
        <input
          v-model="search"
          type="search"
          maxlength="200"
          placeholder="Name, address or world"
          aria-label="Find a connection"
        />
      </label>
    </header>
    <div class="scroll">
      <table v-if="connections.length > 0">
        <thead>
          <tr>
            <th scope="col" :aria-sort="direction('name')">
              <button type="button" class="label" @click="column = 'name'">
                Name
              </button>
            </th>
            <th
              v-for="{ by, text, isNumber } in columns"
              :key="text"
              scope="col"
              :class="{ number: isNumber }"
              :aria-sort="direction(by)"
            >
              <button
                v-if="by !== null"
                type="button"
                class="label"
                @click="column = by"
              >
                {{ text }}
              </button>
              <span v-else class="label">{{ text }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in connections"
            :key="`${row.process} ${row.id}`"
            :class="{ picked: isPicked(row) }"
          >
            <td>
              <button
                type="button"
                :aria-pressed="isPicked(row)"
                @click="pick(row)"
              >
                {{ row.name }}
              </button>
            </td>
            <td
              v-for="{ text, isNumber, write } in columns"
              :key="text"
              :class="{ number: isNumber }"
            >
              {{ write(row) }}
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="note !== ''" class="note">{{ note }}</p>
    </div>
  </section>
</template>

<style scoped>
.clients {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

header {
  display: flex;
  height: 60px;
  flex: none;
  align-items: center;
  gap: 12px;
  padding: 0 24px;
}

header p {
  color: var(--muted);
}

label {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid var(--edge);
  margin-left: auto;
  color: var(--faint);
}

label:focus-within {
  border-color: var(--fg);
}

input {
  width: 190px;
  color: var(--fg);
  font-size: 13px;
  outline: none;
}

input::placeholder {
  color: var(--faint);
}

.scroll {
  min-height: 0;
  flex: 1;
}

th {
  position: sticky;
  z-index: 1;
  top: 0;
  padding: 0 0 8px 20px;
  background: var(--surface);
  text-align: left;
  white-space: nowrap;
}

th button:hover,
th:not([aria-sort='none']) button {
  color: var(--fg);
}

td {
  height: 40px;
  padding: 0 0 0 20px;
  border-top: 1px solid var(--line);
  white-space: nowrap;
}

.number {
  text-align: right;
}

th:first-child,
td:first-child {
  padding-left: 24px;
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

.note {
  padding: 14px 24px;
  color: var(--muted);
}

@media (max-width: 700px) {
  header {
    height: auto;
    flex-wrap: wrap;
    padding: 14px 16px;
  }

  label {
    margin-left: 0;
  }

  th:first-child,
  td:first-child {
    padding-left: 16px;
  }
}
</style>
