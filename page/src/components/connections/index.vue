<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { ref } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import Client from '../client/index.vue'
import Clients from '../clients/index.vue'
import Closed from '../closed/index.vue'
import Segments from '../segments/index.vue'

/**
 * What the server says, and what's picked
 */
const inspector = useInspector()

/**
 * The picked connection, or null
 */
const { chosen } = storeToRefs<typeof inspector>(inspector)

/**
 * Lists to switch between
 */
const LISTS: readonly string[] = ['Open', 'Closed']

/**
 * The list on show
 */
const list = ref<string>('Open')
</script>

<template>
  <main v-if="list === 'Closed'" class="connections">
    <Closed>
      <Segments
        label="Connections"
        :options="LISTS"
        :picked="list"
        @pick="list = $event"
      />
    </Closed>
  </main>
  <main v-else class="connections" :class="{ split: chosen !== null }">
    <Clients class="clients">
      <Segments
        label="Connections"
        :options="LISTS"
        :picked="list"
        @pick="list = $event"
      />
    </Clients>
    <Client v-if="chosen !== null" class="client" :connection="chosen" />
  </main>
</template>

<style scoped>
.connections {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
}

.connections.split {
  grid-template-columns: minmax(0, 1fr) 420px;
}

.client {
  border-left: 1px solid var(--line);
}

@media (max-width: 1000px) {
  .connections.split {
    grid-template-columns: minmax(0, 1fr);
  }

  .split .clients {
    display: none;
  }

  .client {
    border-left: 0;
  }
}
</style>
