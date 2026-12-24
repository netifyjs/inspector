<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the tabs show
 */
const { page, pages, shown, problems } =
  storeToRefs<typeof inspector>(inspector)
</script>

<template>
  <nav aria-label="Pages">
    <button
      v-for="name in pages"
      :key="name"
      type="button"
      :aria-current="name === shown ? 'page' : undefined"
      @click="page = name"
    >
      {{ name }}
      <span v-if="name === 'Overview' && problems.length > 0" class="count">{{
        problems.length
      }}</span>
    </button>
  </nav>
</template>

<style scoped>
nav {
  display: flex;
  height: 100%;
}

button {
  display: flex;
  height: 100%;
  align-items: center;
  gap: 7px;
  padding: 0 14px;
  border-bottom: 1px solid transparent;
  margin-bottom: -1px;
  color: var(--muted);
  transition: color 0.15s;
}

button:hover {
  color: var(--fg);
}

button[aria-current='page'] {
  border-color: var(--fg);
  color: var(--fg);
}

button:focus-visible {
  outline-offset: -4px;
}

.count {
  min-width: 18px;
  padding: 0 5px;
  background: var(--fg);
  color: var(--surface);
  font: 11px/18px var(--mono);
  text-align: center;
}

@media (max-width: 700px) {
  nav {
    overflow-x: auto;
    scrollbar-width: none;
  }

  button {
    flex: none;
    padding: 0 8px;
    margin-bottom: 0;
  }
}
</style>
