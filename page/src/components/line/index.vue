<script lang="ts" setup>
import { X } from 'lucide-vue-next'

import type { LoggedGroup } from '../../types/logged/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Stack from '../stack/index.vue'

/**
 * What the panel shows
 */
type LineProps = {
  /**
   * The lines that were picked
   */
  readonly group: LoggedGroup
}

const props = defineProps<LineProps>()

/**
 * What it tells its parent
 */
const emit = defineEmits<(event: 'close') => void>()
</script>

<template>
  <aside class="scroll" aria-label="Picked line">
    <header>
      <h2>{{ props.group.last.level }}</h2>
      <button type="button" aria-label="Close" @click="emit('close')">
        <X :size="15" />
      </button>
    </header>
    <dl>
      <div>
        <dt>{{ props.group.count > 1 ? 'Last' : 'At' }}</dt>
        <dd class="number">{{ Amount.moment(props.group.last.at) }}</dd>
      </div>
      <div v-if="props.group.count > 1">
        <dt>First</dt>
        <dd class="number">{{ Amount.moment(props.group.since) }}</dd>
      </div>
      <div v-if="props.group.count > 1">
        <dt>Times</dt>
        <dd class="number">{{ Amount.count(props.group.count) }}</dd>
      </div>
      <div>
        <dt>Process</dt>
        <dd class="number">{{ props.group.last.from }}</dd>
      </div>
      <div v-if="props.group.last.who !== null">
        <dt>Connection</dt>
        <dd class="number">{{ props.group.last.who }}</dd>
      </div>
    </dl>
    <h3 class="label">Message</h3>
    <pre>{{ props.group.last.text }}</pre>
    <template v-if="props.group.last.stack !== null">
      <h3 class="label">Stack</h3>
      <Stack :text="props.group.last.stack" />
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
  align-items: center;
  justify-content: space-between;
  padding: 16px 10px 10px 24px;
}

h2 {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

h2::first-letter {
  text-transform: uppercase;
}

header button {
  display: flex;
  width: 32px;
  height: 28px;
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

pre {
  padding: 12px 24px;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  margin: 0;
  font: 12px/19px var(--mono);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
