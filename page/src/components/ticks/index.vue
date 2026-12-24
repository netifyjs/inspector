<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Strip from '../strip/index.vue'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the strip shows
 */
const { stats, ticks } = storeToRefs<typeof inspector>(inspector)

/**
 * The usual tick of the last second in ms
 */
const usual = computed<number>(() => {
  const sorted = [...(stats.value?.ticks ?? [])].sort(
    (left: number, right: number): number => left - right,
  )

  return sorted[sorted.length >> 1] ?? 0
})

/**
 * Share of the time between ticks it takes
 */
const note = computed<string>(() => {
  const rate = stats.value?.rate ?? 0
  if (rate === 0) return 'Not ticking'

  const gap = 1000 / rate
  const percent = (usual.value / gap) * 100
  return `${percent.toFixed(percent < 10 ? 1 : 0)}% of ${gap.toFixed(0)} ms`
})
</script>

<template>
  <Strip
    label="Usual tick"
    single="That tick"
    :now="usual"
    :note="note"
    :values="ticks"
    :write="Amount.time"
  />
</template>
