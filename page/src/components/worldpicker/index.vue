<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Choice from '../choice/index.vue'
import Focus from '../focus/index.vue'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the row shows
 */
const { stats, live } = storeToRefs<typeof inspector>(inspector)
</script>

<template>
  <header>
    <Choice />
    <Focus />
    <p>
      {{ Amount.count(stats?.players.length ?? 0) }} players,
      {{ Amount.count(live?.size ?? 0) }} entities
    </p>
  </header>
</template>

<style scoped>
header {
  display: flex;
  height: 60px;
  align-items: center;
  gap: 12px;
  padding: 0 24px;
  border-bottom: 1px solid var(--line);
}

p:last-child {
  margin-left: auto;
  color: var(--muted);
  white-space: nowrap;
}

@media (max-width: 700px) {
  header {
    height: auto;
    flex-wrap: wrap;
    padding: 14px 16px;
  }
}
</style>
