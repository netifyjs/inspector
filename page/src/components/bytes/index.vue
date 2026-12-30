<script lang="ts" setup>
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import type { InspectedBytes } from '../../../../src/report/index.ts'
import { useTape } from '../../composables/tape/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { Download } from '../../utils/download/index.ts'
import Search from '../search/index.vue'
import Segments from '../segments/index.vue'

/**
 * What went over a connection
 */
type BytesProps = {
  /**
   * Reads and writes, newest first
   */
  readonly bytes: readonly InspectedBytes[]

  /**
   * What the connection is called
   */
  readonly name: string

  /**
   * Tells connections apart
   */
  readonly owner: string
}

/**
 * Ways to write bytes
 */
const FORMS: readonly string[] = ['Text', 'Hex']

/**
 * Settings from the parent
 */
const props = defineProps<BytesProps>()

/**
 * Way they're written
 */
const form = ref<string>('Text')

/**
 * Bytes as text or in hexadecimal
 * @param one the read or write
 */
const write = ({ text, hex, isCut }: InspectedBytes): string => {
  const body = form.value === 'Text' ? (text ?? hex) : hex
  return isCut ? `${body} …` : body
}

/**
 * What to look for
 */
const search = ref<string>('')

/**
 * Everything that went by while this was open
 */
const { entries, isTorn } = useTape<InspectedBytes>(
  (): readonly InspectedBytes[] => props.bytes,
  (): string => props.owner,
  (left, right): boolean =>
    left.at === right.at &&
    left.direction === right.direction &&
    left.size === right.size &&
    left.hex === right.hex,
)

/**
 * What fits the search
 */
const found = computed<readonly InspectedBytes[]>(() => {
  const text = search.value.trim().toLowerCase()
  if (text === '') return entries.value

  return entries.value.filter(({ text: body, hex }): boolean =>
    `${body ?? ''} ${hex}`.toLowerCase().includes(text),
  )
})

/**
 * Saves what fits the search
 */
const save = (): void => {
  Download.json(`${props.name} bytes.json`, found.value)
}
</script>

<template>
  <section aria-labelledby="bytes">
    <header>
      <h3 id="bytes" class="label">Bytes</h3>
      <Segments
        label="Show bytes as"
        :options="FORMS"
        :picked="form"
        @pick="form = $event"
      />
    </header>
    <div class="tools">
      <Search v-model="search" label="Text or hex" />
      <button type="button" :disabled="found.length === 0" @click="save">
        Download {{ Amount.count(found.length) }}
      </button>
    </div>
    <p v-if="isTorn" class="none">
      It's sending faster than the page can keep up with, and some are missing
    </p>
    <ul>
      <li v-for="(one, index) in found.slice(0, 200)" :key="index">
        <p class="number">
          <component
            :is="one.direction === 'in' ? ArrowDown : ArrowUp"
            :size="13"
            aria-hidden="true"
          />
          <span>{{ one.direction === 'in' ? 'received' : 'sent' }}</span>
          <span>{{ Amount.moment(one.at) }}</span>
          <span class="size">{{ Amount.size(one.size) }}</span>
        </p>
        <pre>{{ write(one) }}</pre>
      </li>
    </ul>
    <p v-if="found.length === 0" class="none">
      {{ entries.length === 0 ? "Nothing's gone by yet" : 'Nothing found' }}
    </p>
  </section>
</template>

<style scoped>
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24px 24px 12px;
}

h3 {
  margin: 0;
  font-weight: 400;
}

.tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 24px 14px;
}

.tools button {
  color: var(--muted);
}

.tools button:hover:not(:disabled) {
  color: var(--fg);
}

li {
  padding: 10px 24px 12px;
  border-top: 1px solid var(--line);
}

li p {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--faint);
}

.size {
  margin-left: auto;
}

pre {
  margin: 4px 0 0;
  font: 12px/18px var(--mono);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.none {
  padding: 0 24px 18px;
  color: var(--muted);
}
</style>
