<script lang="ts" setup>
import { Pause, Play, X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import Appearance from '../appearance/index.vue'
import Mark from '../mark/index.vue'
import Pager from '../pager/index.vue'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the bar shows
 */
const { connected, paused, only, roster } =
  storeToRefs<typeof inspector>(inspector)

/**
 * How it's going in a word or two
 */
const status = computed<string>(() => {
  if (!connected.value) return 'Waiting for the server'

  if (roster.value?.processes.length === 0) return 'Waiting for the server'

  return paused.value ? 'Paused' : 'Live'
})

/**
 * Process everything is narrowed down to, or null
 */
const narrowed = computed<string | null>(
  () =>
    roster.value?.processes.find(({ id }) => id === only.value)?.name ?? null,
)
</script>

<template>
  <header class="navbar">
    <h1>
      <Mark />
      <span>Netify</span>
      <span class="tag">Inspector</span>
    </h1>
    <Pager class="pager" />
    <p v-if="narrowed !== null" class="only">
      Only {{ narrowed }}
      <button
        type="button"
        aria-label="Back to every process"
        @click="inspector.pickProcess(null)"
      >
        <X :size="13" />
      </button>
    </p>
    <p class="status" role="status" :class="{ on: connected && !paused }">
      {{ status }}
    </p>
    <button
      type="button"
      class="pause"
      :disabled="!connected"
      @click="paused = !paused"
    >
      <component :is="paused ? Play : Pause" :size="14" aria-hidden="true" />
      {{ paused ? 'Carry on' : 'Pause' }}
    </button>
    <Appearance />
  </header>
</template>

<style scoped>
.navbar {
  display: flex;
  height: 60px;
  align-items: center;
  gap: 16px;
  padding: 0 14px 0 24px;
  border-bottom: 1px solid var(--line);
}

h1 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.013em;
}

.tag {
  margin-left: 4px;
  padding: 1px 6px;
  border: 1px solid var(--edge);
  color: var(--muted);
  font: 11px/16px var(--mono);
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.pager {
  margin-left: 12px;
}

.only {
  display: flex;
  height: 30px;
  align-items: center;
  padding-left: 12px;
  background: var(--fg);
  color: var(--surface);
  font-size: 13px;
  white-space: nowrap;
}

.only button {
  display: flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
}

.only button:focus-visible {
  outline-color: var(--surface);
  outline-offset: -4px;
}

.status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  color: var(--muted);
  font: 12px var(--mono);
  white-space: nowrap;
}

.status::before {
  width: 7px;
  height: 7px;
  border: 1px solid var(--faint);
  content: '';
}

.status.on::before {
  border-color: var(--fg);
  background: var(--fg);
}

.pause {
  display: flex;
  width: 96px;
  height: 30px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid var(--edge);
  font-size: 13px;
}

.pause:hover:enabled {
  border-color: var(--fg);
}

.pause:disabled {
  color: var(--faint);
}

@media (max-width: 860px) {
  .navbar {
    height: auto;
    flex-wrap: wrap;
    gap: 0 12px;
    padding: 12px 16px 0;
  }

  .pager {
    order: 1;
    width: calc(100% + 28px);
    height: 44px;
    margin: 0 -14px;
  }
}

@media (max-width: 480px) {
  .tag {
    display: none;
  }
}
</style>
