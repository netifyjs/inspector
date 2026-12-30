<script lang="ts" setup>
import type { ProbedMessage, ProbedPacket } from '@netifyjs/protocol'
import { X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

import { useTape } from '../../composables/tape/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { Download } from '../../utils/download/index.ts'
import { PacketWords } from '../../utils/words/index.ts'
import Search from '../search/index.vue'

/**
 * A packet class up close
 */
type MessagesProps = {
  /**
   * The class
   */
  readonly packet: ProbedPacket
}

/**
 * Settings from the parent
 */
const props = defineProps<MessagesProps>()

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Which way it goes and what it's for
 */
const about = computed<string>(() => {
  const { name, direction, isBuiltIn } = props.packet
  const way = direction === 'in' ? 'Received' : 'Sent'
  const words = isBuiltIn ? PacketWords.about(name) : null
  return words === null ? way : `${way} by Netify itself: ${words}`
})

/**
 * Packet that's opened up and stays put, or null
 */
const kept = ref<ProbedMessage | null>(null)

/**
 * Packet to write out, or null
 */
const shown = computed<ProbedMessage | null>(
  () => kept.value ?? props.packet.recent[0] ?? null,
)

/**
 * Start of what's in a packet
 * @param message the packet
 */
const summary = (message: ProbedMessage): string =>
  message.fields.map(([name, value]): string => `${name} ${value}`).join(', ')

/**
 * Whether two packets are the same one
 * @param message one of them
 */
const isShown = (message: ProbedMessage): boolean =>
  message.at === kept.value?.at &&
  message.who === kept.value.who &&
  summary(message) === summary(kept.value)

watch(
  (): string => props.packet.direction + props.packet.name,
  (): void => {
    kept.value = null
  },
)

/**
 * What to look for
 */
const search = ref<string>('')

/**
 * Everything that went by while this was open
 */
const { entries, isTorn } = useTape<ProbedMessage>(
  (): readonly ProbedMessage[] => props.packet.recent,
  (): string => props.packet.direction + props.packet.name,
  (left, right): boolean =>
    left.at === right.at &&
    left.who === right.who &&
    summary(left) === summary(right),
)

/**
 * What fits the search
 */
const found = computed<readonly ProbedMessage[]>(() => {
  const text = search.value.trim().toLowerCase()
  if (text === '') return entries.value

  return entries.value.filter((message): boolean =>
    `${message.who} ${summary(message)}`.toLowerCase().includes(text),
  )
})

/**
 * Saves what fits the search
 */
const save = (): void => {
  Download.json(
    `${props.packet.name}.json`,
    found.value.map(({ fields, ...rest }) => ({
      ...rest,
      fields: Object.fromEntries(fields),
    })),
  )
}
</script>

<template>
  <aside class="messages" :aria-label="props.packet.name">
    <header>
      <div>
        <h2>{{ props.packet.name }}</h2>
        <p>{{ about }}</p>
      </div>
      <button
        type="button"
        class="close"
        aria-label="Close"
        @click="inspector.pickPacket(null)"
      >
        <X :size="15" />
      </button>
    </header>
    <p v-if="props.packet.error !== null" class="error">
      Threw “{{ props.packet.error }}”
    </p>
    <section class="open" aria-label="What's in it">
      <p class="label">{{ kept === null ? 'Latest' : 'Picked' }}</p>
      <button v-if="kept !== null" type="button" @click="kept = null">
        Follow the latest
      </button>
      <dl v-if="shown !== null">
        <div>
          <dt>{{ props.packet.direction === 'in' ? 'Sender' : 'Went to' }}</dt>
          <dd>{{ shown.who }}</dd>
        </div>
        <div v-for="[name, value] in shown.fields" :key="name">
          <dt>{{ name }}</dt>
          <dd class="number">{{ value }}</dd>
        </div>
      </dl>
      <p v-else class="none">None in a while</p>
    </section>
    <div class="tools">
      <Search v-model="search" label="Name or value" />
      <button type="button" :disabled="found.length === 0" @click="save">
        Download {{ Amount.count(found.length) }}
      </button>
    </div>
    <p v-if="isTorn" class="torn">
      More of these go by than the page can keep up with, and some are missing
    </p>
    <ul class="scroll" aria-label="Recent">
      <li
        v-for="(message, index) in found.slice(0, 300)"
        :key="index"
        :class="{ picked: isShown(message) }"
      >
        <button type="button" @click="kept = message">
          <span class="number">{{ Amount.moment(message.at) }}</span>
          <span class="who">{{ message.who }}</span>
          <span class="what number">{{ summary(message) }}</span>
          <span class="number">{{
            message.bytes === null ? '–' : Amount.size(message.bytes)
          }}</span>
        </button>
      </li>
    </ul>
  </aside>
</template>

<style scoped>
.messages {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  border-left: 1px solid var(--line);
}

header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px 10px 14px 24px;
}

h2 {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 24px;
}

header p {
  color: var(--muted);
}

.close {
  display: flex;
  width: 32px;
  height: 28px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
}

.close:hover {
  color: var(--fg);
}

.error {
  padding: 10px 24px;
  border-top: 1px solid var(--line);
}

.open {
  display: grid;
  max-height: 45%;
  flex: none;
  align-items: center;
  overflow: auto;
  grid-template-columns: 1fr auto;
  padding: 14px 24px;
  border-top: 1px solid var(--line);
}

.open > button {
  text-decoration: underline;
  text-underline-offset: 3px;
}

dl,
.none {
  grid-column: 1 / -1;
  margin-top: 8px;
}

dl div {
  display: grid;
  grid-template-columns: minmax(80px, 1fr) minmax(0, 3fr);
  gap: 16px;
  padding: 4px 0;
}

dt,
.none {
  color: var(--muted);
}

dd {
  overflow-wrap: anywhere;
}

ul {
  min-height: 0;
  flex: 1;
  border-top: 1px solid var(--line);
}

li button {
  display: grid;
  width: 100%;
  height: 32px;
  align-items: center;
  grid-template-columns: 96px 96px minmax(0, 1fr) 56px;
  gap: 12px;
  padding: 0 24px;
  text-align: left;
}

li button:hover {
  background: var(--chip);
}

li button:focus-visible {
  outline-offset: -2px;
}

li span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

li .number {
  color: var(--faint);
}

li .what {
  color: var(--muted);
}

li .number:last-child {
  text-align: right;
}

.picked button,
.picked button:hover {
  background: var(--fg);
}

.picked span,
.picked .number {
  color: var(--surface);
}

@media (max-width: 1000px) {
  .messages {
    border-top: 1px solid var(--line);
    border-left: 0;
  }

  .open {
    max-height: none;
  }

  ul {
    max-height: 400px;
  }
}

.tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 24px;
}

.tools button {
  color: var(--muted);
}

.tools button:hover:not(:disabled) {
  color: var(--fg);
}

.torn {
  padding: 0 24px 14px;
  color: var(--muted);
}
</style>
