<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'
import History from '../history/index.vue'
import Links from '../links/index.vue'
import Members from '../members/index.vue'
import Slots from '../slots/index.vue'
import Threads from '../threads/index.vue'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Every process
 */
const { roster } = storeToRefs<typeof inspector>(inspector)
</script>

<template>
  <main v-if="(roster?.processes.length ?? 0) === 0" class="empty">
    <h2>Nothing's running yet</h2>
    <p>Processes show up here once they open a server, a world or a link.</p>
  </main>
  <main v-else class="processes">
    <div class="scroll">
      <Members />
      <Links />
      <Slots />
      <Threads />
    </div>
    <History />
  </main>
</template>

<style scoped>
.processes {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr) 380px;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 24px;
  color: var(--muted);
  text-align: center;
}

.empty h2 {
  color: var(--fg);
  font-size: 24px;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 32px;
}

@media (max-width: 1000px) {
  .processes {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
