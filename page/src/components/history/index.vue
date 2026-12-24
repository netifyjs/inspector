<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Everything that happened, newest first
 */
const { happenings } = storeToRefs<typeof inspector>(inspector)

/**
 * Time of day
 * @param at the moment in ms since 1970
 */
const time = (at: number): string =>
  new Date(at).toLocaleTimeString('en-GB', { hour12: false })
</script>

<template>
  <aside class="history scroll" aria-labelledby="history">
    <h2 id="history">What happened</h2>
    <ol>
      <li v-for="{ key, at, who, what } in happenings" :key="key">
        <time class="number">{{ time(at) }}</time>
        <p>
          <strong>{{ who }}</strong> {{ what }}
        </p>
      </li>
    </ol>
  </aside>
</template>

<style scoped>
.history {
  min-height: 0;
  border-left: 1px solid var(--line);
}

h2 {
  padding: 16px 24px 12px;
  font-size: 14px;
  font-weight: 600;
}

ol {
  padding: 0;
  margin: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  padding: 9px 24px;
  border-top: 1px solid var(--line);
}

time {
  color: var(--faint);
  line-height: 20px;
}

p {
  color: var(--muted);
}

strong {
  color: var(--fg);
  font-weight: 500;
}

@media (max-width: 1000px) {
  .history {
    border-left: 0;
  }
}
</style>
