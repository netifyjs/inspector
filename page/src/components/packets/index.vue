<script lang="ts" setup>
import type { ProbedPacket } from '@netifyjs/protocol'
import { ArrowDown, ArrowUp, Search } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { PacketWords } from '../../utils/words/index.ts'
import Focus from '../focus/index.vue'
import Messages from '../messages/index.vue'
import Segments from '../segments/index.vue'

/**
 * Which way the packets on show go
 */
const WAYS: readonly string[] = ['All', 'Received', 'Sent']

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the page shows
 */
const { report, packet: open } = storeToRefs<typeof inspector>(inspector)

/**
 * Which way they go
 */
const way = ref<string>('All')

/**
 * Narrows the list
 */
const search = ref<string>('')

/**
 * Everything that fits, by name so rows stay put
 */
const found = computed<readonly ProbedPacket[]>(() => {
  const wanted = search.value.trim().toLowerCase()
  return (report.value?.packets ?? [])
    .filter(
      ({ name, direction }: ProbedPacket): boolean =>
        name.toLowerCase().includes(wanted) &&
        (way.value === 'All' ||
          (way.value === 'Received') === (direction === 'in')),
    )
    .sort(
      (left: ProbedPacket, right: ProbedPacket): number =>
        left.direction.localeCompare(right.direction) ||
        left.name.localeCompare(right.name),
    )
})

/**
 * Bytes of the largest one
 */
const most = computed<number>(() =>
  Math.max(1, ...found.value.map(({ bytes }: ProbedPacket): number => bytes)),
)

/**
 * Whether a class is the open one
 * @param one the class
 */
const isOpen = (one: ProbedPacket): boolean =>
  one.name === open.value?.name && one.direction === open.value.direction

/**
 * The open class, or null
 */
const shown = computed<ProbedPacket | null>(
  () =>
    (report.value?.packets ?? []).find((one: ProbedPacket): boolean =>
      isOpen(one),
    ) ?? null,
)

/**
 * Opens a class, or closes it again
 * @param one the class
 */
const pick = (one: ProbedPacket): void => {
  inspector.pickPacket(isOpen(one) ? null : one)
}
</script>

<template>
  <main class="packets" :class="{ split: shown !== null }">
    <section class="list" aria-label="Packets">
      <header>
        <Segments
          label="Direction"
          :options="WAYS"
          :picked="way"
          @pick="way = $event"
        />
        <Focus />
        <label>
          <Search :size="14" aria-hidden="true" />
          <input v-model="search" type="search" placeholder="Find a packet" />
        </label>
      </header>
      <div class="scroll">
        <table>
          <thead>
            <tr class="label">
              <th scope="col">Packet</th>
              <th scope="col">Per second</th>
              <th scope="col">Size</th>
              <th scope="col">Bytes/s</th>
              <th scope="col">Handler</th>
              <th scope="col">Failed</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="one in found"
              :key="one.direction + one.name"
              :class="{ picked: isOpen(one) }"
            >
              <td>
                <component
                  :is="one.direction === 'in' ? ArrowDown : ArrowUp"
                  :size="14"
                  :aria-label="one.direction === 'in' ? 'Received' : 'Sent'"
                />
                <button
                  type="button"
                  :aria-pressed="isOpen(one)"
                  @click="pick(one)"
                >
                  {{ one.name }}
                </button>
                <span class="about">{{
                  one.isBuiltIn ? PacketWords.about(one.name) : ''
                }}</span>
              </td>
              <td class="number">{{ Amount.count(Math.round(one.count)) }}</td>
              <td class="number">
                {{ one.count === 0 ? '–' : Amount.size(one.bytes / one.count) }}
              </td>
              <td class="number bytes">
                <span
                  class="bar"
                  aria-hidden="true"
                  :style="{ width: `${(one.bytes / most) * 72}px` }"
                ></span>
                {{ Amount.size(one.bytes) }}
              </td>
              <td class="number">
                {{ one.time === 0 ? '–' : Amount.time(one.time) }}
              </td>
              <td class="number">
                {{ one.failures === 0 ? '–' : one.failures }}
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="found.length === 0" class="none">
          {{ search === '' ? "Nothing's gone by yet" : 'Nothing found' }}
        </p>
      </div>
    </section>
    <Messages v-if="shown !== null" :packet="shown" />
  </main>
</template>

<style scoped>
.packets {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
}

.packets.split {
  grid-template-columns: minmax(0, 3fr) minmax(420px, 2fr);
}

.list {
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
  width: 150px;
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
  font-weight: 400;
  text-align: right;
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

td svg {
  margin-right: 10px;
  color: var(--faint);
  vertical-align: -2px;
}

td button {
  font-weight: 500;
}

td button::after {
  position: absolute;
  inset: 0;
  content: '';
}

.about {
  margin-left: 10px;
  color: var(--faint);
}

.bar {
  display: inline-block;
  height: 3px;
  margin-right: 10px;
  background: currentColor;
  vertical-align: 3px;
}

.picked,
tbody .picked:hover {
  background: var(--fg);
  color: var(--surface);
}

.picked .about,
.picked svg {
  color: inherit;
}

.none {
  padding: 14px 24px;
  color: var(--muted);
}

@media (max-width: 1000px) {
  .packets.split {
    grid-template-columns: minmax(0, 1fr);
  }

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
