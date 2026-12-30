<script lang="ts" setup>
import { X } from 'lucide-vue-next'
import { computed } from 'vue'

import type { Dated, InspectedEnding } from '../../../../src/report/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Stack from '../stack/index.vue'

/**
 * What the panel shows
 */
type EndingProps = {
  /**
   * The connection that ended
   */
  readonly ending: Dated<InspectedEnding>
}

const props = defineProps<EndingProps>()

/**
 * What it tells its parent
 */
const emit = defineEmits<(event: 'close') => void>()

/**
 * What there is to know about it
 */
const facts = computed<readonly (readonly [name: string, value: string])[]>(
  () => {
    const { ending } = props
    const all: readonly (readonly [name: string, value: string | null])[] = [
      ['Address', ending.address === ending.name ? null : ending.address],
      ['Server', ending.server],
      ['Process', ending.from],
      ['Closed at', Amount.moment(ending.at)],
      ['Open for', ending.lasted === null ? null : Amount.age(ending.lasted)],
      ['Received', Amount.size(ending.received)],
      ['Sent', Amount.size(ending.sent)],
      ['Code', ending.code === null ? null : String(ending.code)],
      ['Closed by', ending.place],
      ['Error before', ending.error],
    ]

    return all.flatMap(([name, value]): (readonly [string, string])[] =>
      value === null ? [] : [[name, value]],
    )
  },
)
</script>

<template>
  <aside class="scroll" :aria-label="props.ending.name">
    <header>
      <div>
        <h2>{{ props.ending.name }}</h2>
        <p>{{ props.ending.reason }}</p>
      </div>
      <button type="button" aria-label="Close" @click="emit('close')">
        <X :size="15" />
      </button>
    </header>
    <dl>
      <div v-for="[name, value] in facts" :key="name">
        <dt>{{ name }}</dt>
        <dd class="number">{{ value }}</dd>
      </div>
    </dl>
    <template v-if="props.ending.stack !== null">
      <h3 class="label">What closed it</h3>
      <Stack :text="props.ending.stack" />
    </template>
  </aside>
</template>

<style scoped>
aside {
  min-width: 0;
  min-height: 0;
  padding-bottom: 24px;
}

header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 10px 14px 24px;
}

h2 {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

header p {
  margin-top: 2px;
  color: var(--muted);
}

header button {
  display: flex;
  width: 32px;
  height: 28px;
  flex: none;
  align-items: center;
  justify-content: center;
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
  flex: none;
  color: var(--muted);
}

dd {
  overflow-wrap: anywhere;
  text-align: right;
}

h3 {
  padding: 24px 24px 8px;
  margin: 0;
  font-weight: 400;
}
</style>
