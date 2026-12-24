<script lang="ts" setup>
import { X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Picked connection, and whether there are only its packets
 */
const { chosen, isNarrowed } = storeToRefs<typeof inspector>(inspector)
</script>

<template>
  <p v-if="chosen !== null && isNarrowed" class="focus">
    Only {{ chosen.name }}
    <button
      type="button"
      aria-label="Back to every connection"
      @click="inspector.pickConnection(null)"
    >
      <X :size="13" />
    </button>
  </p>
</template>

<style scoped>
.focus {
  display: flex;
  height: 30px;
  align-items: center;
  padding-left: 12px;
  background: var(--fg);
  color: var(--surface);
  font-size: 13px;
  white-space: nowrap;
}

button {
  display: flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
}

button:focus-visible {
  outline-color: var(--surface);
  outline-offset: -4px;
}
</style>
