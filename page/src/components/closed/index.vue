<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

import type { Dated, InspectedEnding } from '../../../../src/report/index.ts'
import { useDiary } from '../../stores/diary/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Ending from '../ending/index.vue'
import Search from '../search/index.vue'

/**
 * Most rows on the page
 */
const MOST = 300

/**
 * What every process wrote down
 */
const diary = useDiary()
const { endings, moment } = storeToRefs<typeof diary>(diary)

/**
 * What the server says
 */
const inspector = useInspector()
const { only } = storeToRefs<typeof inspector>(inspector)

/**
 * What to look for
 */
const search = ref<string>('')

/**
 * Picked reason, or null
 */
const reason = ref<string | null>(null)

/**
 * Number of the picked row, or null
 */
const picked = ref<number | null>(null)

/**
 * Connections that fit, whatever the reason, newest first
 */
const known = computed<readonly Dated<InspectedEnding>[]>(() => {
  const text = search.value.trim().toLowerCase()
  return endings.value
    .filter(
      (one): boolean =>
        diary.isIn(one, only.value) &&
        `${one.name} ${one.address} ${one.reason} ${one.place ?? ''} ${one.error ?? ''}`
          .toLowerCase()
          .includes(text),
    )
    .reverse()
})

/**
 * How often each reason came up, most common first
 */
const reasons = computed<readonly (readonly [reason: string, count: number])[]>(
  () => {
    const counts = new Map<string, number>()
    for (const one of known.value) {
      counts.set(one.reason, (counts.get(one.reason) ?? 0) + 1)
    }

    return [...counts].sort(([, left], [, right]): number => right - left)
  },
)

/**
 * Rows of the list
 */
const rows = computed<readonly Dated<InspectedEnding>[]>(() =>
  known.value
    .filter(
      (one): boolean => reason.value === null || one.reason === reason.value,
    )
    .slice(0, MOST),
)

/**
 * The picked row, or null
 */
const shown = computed<Dated<InspectedEnding> | null>(
  () => rows.value.find(({ id }): boolean => id === picked.value) ?? null,
)
</script>

<template>
  <div class="closed" :class="{ split: shown !== null }">
    <section aria-label="Closed connections">
      <header>
        <slot></slot>
        <p>{{ Amount.count(known.length) }} closed</p>
        <button v-if="moment !== null" type="button" @click="moment = null">
          Around {{ new Date(moment).toLocaleTimeString('en-GB') }}, show any
          time
        </button>
        <Search v-model="search" label="Name, reason or file" />
      </header>
      <ul v-if="reasons.length > 1" class="reasons" aria-label="Reasons">
        <li v-for="[text, count] in reasons" :key="text">
          <button
            type="button"
            :aria-pressed="reason === text"
            @click="reason = reason === text ? null : text"
          >
            {{ text }} <span class="number">{{ Amount.count(count) }}</span>
          </button>
        </li>
      </ul>
      <div class="scroll">
        <table v-if="rows.length > 0">
          <thead>
            <tr>
              <th scope="col"><span class="label">Name</span></th>
              <th scope="col"><span class="label">Why</span></th>
              <th scope="col"><span class="label">Where</span></th>
              <th scope="col" class="number">
                <span class="label">Open for</span>
              </th>
              <th scope="col" class="number">
                <span class="label">Received</span>
              </th>
              <th scope="col" class="number">
                <span class="label">Sent</span>
              </th>
              <th scope="col" class="number"><span class="label">At</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.id"
              :class="{ picked: row.id === picked }"
            >
              <td>
                <button
                  type="button"
                  :aria-pressed="row.id === picked"
                  @click="picked = row.id === picked ? null : row.id"
                >
                  {{ row.name }}
                </button>
              </td>
              <td>{{ row.reason }}</td>
              <td class="mono">{{ row.place ?? row.error ?? '–' }}</td>
              <td class="number">
                {{ row.lasted === null ? '–' : Amount.age(row.lasted) }}
              </td>
              <td class="number">{{ Amount.size(row.received) }}</td>
              <td class="number">{{ Amount.size(row.sent) }}</td>
              <td class="number">
                {{ new Date(row.at).toLocaleTimeString('en-GB') }}
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="note">
          {{ endings.length === 0 ? "Nobody's left yet" : 'Nothing found' }}
        </p>
      </div>
    </section>
    <Ending
      v-if="shown !== null"
      class="side"
      :ending="shown"
      @close="picked = null"
    />
  </div>
</template>

<style scoped>
.closed {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
}

.split {
  grid-template-columns: minmax(0, 1fr) 440px;
}

.side {
  border-left: 1px solid var(--line);
}

section {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

header {
  display: flex;
  min-height: 60px;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px 24px;
}

header p {
  margin-right: auto;
  color: var(--muted);
}

header button {
  border-bottom: 1px solid var(--edge);
}

.reasons {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 24px 16px;
}

.reasons button {
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--edge);
  color: var(--muted);
  font-size: 13px;
}

.reasons button:hover {
  color: var(--fg);
}

.reasons button[aria-pressed='true'] {
  border-color: var(--fg);
  background: var(--fg);
  color: var(--surface);
}

.reasons .number {
  margin-left: 6px;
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

td {
  height: 40px;
  padding: 0 0 0 20px;
  border-top: 1px solid var(--line);
  white-space: nowrap;
}

.mono {
  overflow: hidden;
  max-width: 260px;
  font: 12px var(--mono);
  text-overflow: ellipsis;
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

@media (max-width: 1000px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }

  .side {
    border-top: 1px solid var(--line);
    border-left: 0;
  }
}
</style>
