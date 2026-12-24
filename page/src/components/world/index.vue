<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'
import Costs from '../costs/index.vue'
import WorldMap from '../map/index.vue'
import Ticks from '../ticks/index.vue'
import WorldPicker from '../worldpicker/index.vue'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The world on show
 */
const { hello } = storeToRefs<typeof inspector>(inspector)
</script>

<template>
  <main v-if="hello?.world == null" class="empty">
    <h2>No worlds yet</h2>
    <p>One shows up here as soon as your server opens a SyncWorld.</p>
  </main>
  <main v-else class="world">
    <div class="place">
      <WorldPicker />
      <WorldMap v-if="hello.mapped" />
      <div v-else class="empty">
        <h2>{{ hello.world }} has no positions</h2>
        <p>Give the world an <code>at</code> option to see it on a map.</p>
      </div>
      <Ticks class="ticks" />
    </div>
    <Costs />
  </main>
</template>

<style scoped>
.world {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr) 420px;
}

.place {
  display: grid;
  min-width: 0;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
}

.ticks {
  border-top: 1px solid var(--line);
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

code {
  padding: 1px 5px;
  border: 1px solid var(--edge);
  font: 12px var(--mono);
}

@media (max-width: 1000px) {
  .world {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
