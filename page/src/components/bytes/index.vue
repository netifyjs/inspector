<script lang="ts" setup>
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { ref } from 'vue'

import type { InspectedBytes } from '../../../../src/report/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Segments from '../segments/index.vue'

/**
 * What went over a connection
 */
type BytesProps = {
  /**
   * Reads and writes, newest first
   */
  readonly bytes: readonly InspectedBytes[]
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
    <ul>
      <li v-for="(one, index) in props.bytes" :key="index">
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
    <p v-if="props.bytes.length === 0" class="none">Nothing's gone by yet</p>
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
