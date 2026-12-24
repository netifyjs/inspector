<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import type { NamedPlace } from '../../types/place/index.ts'
import Segments from '../segments/index.vue'

/**
 * Worlds that fit in a row
 */
const FEW = 5

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Every world, and the one on show
 */
const { places, place } = storeToRefs<typeof inspector>(inspector)

/**
 * Names of the worlds
 */
const labels = computed<readonly string[]>(() =>
  places.value.map(({ label }: NamedPlace): string => label),
)

/**
 * Name of the world on show, or null
 */
const picked = computed<string | null>(
  () =>
    places.value.find(
      (one: NamedPlace): boolean =>
        one.process === place.value?.process && one.world === place.value.world,
    )?.label ?? null,
)

/**
 * Shows another world
 * @param label its name
 */
const pick = (label: string): void => {
  const found = places.value.find(
    (one: NamedPlace): boolean => one.label === label,
  )
  if (found === undefined) return

  inspector.pickWorld({ process: found.process, world: found.world })
}

/**
 * Shows the world picked from the list
 * @param event the change
 */
const change = (event: Event): void => {
  if (event.target instanceof HTMLSelectElement) pick(event.target.value)
}
</script>

<template>
  <Segments
    v-if="labels.length > 0 && labels.length <= FEW"
    label="World"
    :options="labels"
    :picked="picked"
    @pick="pick"
  />
  <select
    v-else-if="labels.length > 0"
    aria-label="World"
    :value="picked"
    @change="change"
  >
    <option v-for="label in labels" :key="label" :value="label">
      {{ label }}
    </option>
  </select>
</template>

<style scoped>
select {
  max-width: 260px;
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--edge);
  border-radius: 0;
  background: var(--surface);
  color: var(--fg);
  font: 12px var(--mono);
}
</style>
