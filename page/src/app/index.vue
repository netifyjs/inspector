<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import Connections from '../components/connections/index.vue'
import Logs from '../components/logs/index.vue'
import Navbar from '../components/navbar/index.vue'
import Overview from '../components/overview/index.vue'
import Packets from '../components/packets/index.vue'
import Processes from '../components/processes/index.vue'
import Processor from '../components/processor/index.vue'
import World from '../components/world/index.vue'
import { useInspector } from '../stores/inspector/index.ts'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Page on show
 */
const { shown } = storeToRefs<typeof inspector>(inspector)

inspector.open()
</script>

<template>
  <div class="app">
    <Navbar />
    <Overview v-if="shown === 'Overview'" />
    <Processes v-else-if="shown === 'Processes'" />
    <Packets v-else-if="shown === 'Packets'" />
    <World v-else-if="shown === 'World'" />
    <Logs v-else-if="shown === 'Logs'" />
    <Processor v-else-if="shown === 'Processor'" />
    <Connections v-else />
  </div>
</template>

<style scoped>
.app {
  display: grid;
  height: 100dvh;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
}

@media (max-width: 1000px) {
  .app {
    height: auto;
    min-height: 100dvh;
  }
}
</style>
