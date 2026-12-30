<script lang="ts" setup>
import type { ProbedPacket } from '@netifyjs/protocol'
import { X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import type { Dated, InspectedEnding } from '../../../../src/report/index.ts'
import { useDiary } from '../../stores/diary/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import type { PlacedConnection } from '../../types/connection/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Bytes from '../bytes/index.vue'
import Pipeline from '../pipeline/index.vue'

/**
 * A connection up close
 */
type ClientProps = {
  /**
   * The connection
   */
  readonly connection: PlacedConnection
}

/**
 * Settings from the parent
 */
const props = defineProps<ClientProps>()

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the panel shows
 */
const { focus, isGone, isNarrowed, picked, hello, report, page, roster } =
  storeToRefs<typeof inspector>(inspector)

/**
 * Everything there is to know in a few words each
 */
const facts = computed<readonly (readonly [name: string, value: string])[]>(
  () => {
    const row = props.connection
    const isSpread = (roster.value?.processes.length ?? 0) > 1
    const all: readonly (readonly [name: string, value: string | null])[] = [
      ['Address', row.isNamed && row.address !== '' ? row.address : null],
      ['Server', row.server],
      ['Process', isSpread ? row.processName : null],
      ['Thread', row.thread === null ? null : String(row.thread)],
      ['World', row.world],
      ['Ping', row.rtt === null ? null : `${row.rtt.toFixed(0)} ms`],
      ['Waiting', Amount.waiting(row)],
      ['So far', Amount.size(row.total)],
      ['Reads', row.isPaused ? 'held back' : null],
    ]

    return all.flatMap(([name, value]): (readonly [string, string])[] =>
      value === null ? [] : [[name, value]],
    )
  },
)

/**
 * Packets of the connection
 */
const packets = computed<readonly ProbedPacket[]>(() =>
  (report.value?.packets ?? []).filter(
    ({ count }: ProbedPacket): boolean => count > 0,
  ),
)

/**
 * Opens one of its packet classes
 * @param one the class
 */
const open = (one: ProbedPacket): void => {
  inspector.pickPacket(one)
  page.value = 'Packets'
}

/**
 * What every process wrote down
 */
const diary = useDiary()
const { endings } = storeToRefs<typeof diary>(diary)

/**
 * How it ended, or null
 */
const ending = computed<Dated<InspectedEnding> | null>(() => {
  if (!isGone.value) return null

  const { process, name } = props.connection
  return (
    endings.value.findLast(
      (one): boolean => one.process === process && one.name === name,
    ) ?? null
  )
})
</script>

<template>
  <aside class="scroll" :aria-label="props.connection.name">
    <header>
      <h2>{{ props.connection.name }}</h2>
      <span v-if="isGone" class="gone">Closed</span>
      <button
        type="button"
        aria-label="Close"
        @click="inspector.pickConnection(null)"
      >
        <X :size="15" />
      </button>
    </header>
    <p v-if="ending !== null" class="summary reason">
      {{ ending.reason }}
      <span v-if="ending.place !== null" class="number">{{
        ending.place
      }}</span>
    </p>
    <dl>
      <div v-for="[name, value] in facts" :key="name">
        <dt>{{ name }}</dt>
        <dd class="number">{{ value }}</dd>
      </div>
    </dl>
    <p v-if="picked !== null" class="summary">
      Sees {{ Amount.count(picked.sees) }} entities and gets
      {{ Amount.size(picked.bytes) }} of changes a second.
      <button
        v-if="hello?.mapped === true"
        type="button"
        @click="page = 'World'"
      >
        Show on the map
      </button>
    </p>
    <p v-if="focus === null" class="none">
      {{ isGone ? 'It closed before it could be read' : 'Looking' }}
    </p>
    <template v-else>
      <Pipeline :handlers="focus.handlers" />
      <Bytes
        v-if="!isNarrowed"
        :bytes="focus.bytes"
        :name="props.connection.name"
        :owner="`${props.connection.process} ${props.connection.id}`"
      />
      <section v-else aria-labelledby="own">
        <h3 id="own" class="label">Packets</h3>
        <ul>
          <li v-for="one in packets" :key="one.direction + one.name">
            <button type="button" @click="open(one)">{{ one.name }}</button>
            <span class="way">{{
              one.direction === 'in' ? 'received' : 'sent'
            }}</span>
            <span class="number">{{ one.count.toFixed(0) }}/s</span>
            <span class="number">{{ Amount.size(one.bytes) }}/s</span>
          </li>
        </ul>
        <p v-if="packets.length === 0" class="none">None in the last second</p>
      </section>
    </template>
  </aside>
</template>

<style scoped>
aside {
  min-width: 0;
  min-height: 0;
}

header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 10px 10px 24px;
}

h2 {
  overflow: hidden;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gone {
  padding: 0 8px;
  border: 1px solid var(--edge);
  color: var(--muted);
  font-size: 12px;
}

header button {
  display: flex;
  width: 32px;
  height: 28px;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  color: var(--muted);
}

dl {
  padding: 0 24px;
}

dl div {
  display: flex;
  min-height: 26px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

dt {
  color: var(--muted);
}

dd {
  overflow-wrap: anywhere;
  text-align: right;
}

.summary {
  padding: 14px 24px 0;
  color: var(--muted);
}

.reason {
  padding: 0 24px 12px;
  color: var(--fg);
}

.summary button {
  border-bottom: 1px solid var(--edge);
  color: var(--fg);
}

.summary button:hover {
  border-color: var(--fg);
}

h3 {
  padding: 28px 24px 8px;
  margin: 0;
  font-weight: 400;
}

li {
  position: relative;
  display: grid;
  height: 40px;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) 80px 52px 80px;
  gap: 10px;
  padding: 0 24px;
  border-top: 1px solid var(--line);
}

li:hover {
  background: var(--chip);
}

li button {
  font-weight: 500;
  text-align: left;
}

li button::after {
  position: absolute;
  inset: 0;
  content: '';
}

.way {
  color: var(--faint);
}

li .number {
  text-align: right;
}

.none {
  padding: 14px 24px;
  color: var(--muted);
}
</style>
