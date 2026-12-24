<script lang="ts" setup>
import { storeToRefs } from 'pinia'

import type { PlacedWorld } from '../../types/fleet/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the table shows
 */
const { report, page } = storeToRefs<typeof inspector>(inspector)

/**
 * Usual tick of a world as text
 * @param world the world
 */
const tick = (world: PlacedWorld): string => {
  if (world.ticks.length === 0) return 'not ticking'

  const sum = world.ticks.reduce(
    (total: number, one: number): number => total + one,
    0,
  )

  return Amount.time(sum / world.ticks.length)
}

/**
 * Shows a world on its page
 * @param world the world
 */
const open = (world: PlacedWorld): void => {
  inspector.pickWorld(world.place)
  page.value = 'World'
}
</script>

<template>
  <section class="worlds" aria-labelledby="worlds">
    <h2 id="worlds">Worlds</h2>
    <p v-if="(report?.worlds.length ?? 0) === 0" class="none">
      None yet. A SyncWorld shows up as soon as your server opens one.
    </p>
    <table v-else>
      <thead>
        <tr class="label">
          <th scope="col">Name</th>
          <th scope="col">Players</th>
          <th scope="col">Entities</th>
          <th scope="col">Ticks/s</th>
          <th scope="col">Usual tick</th>
          <th scope="col">Sent/s</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="world in report?.worlds" :key="world.label">
          <td>
            <button type="button" @click="open(world)">
              {{ world.label }}
            </button>
          </td>
          <td class="number">{{ Amount.count(world.players) }}</td>
          <td class="number">{{ Amount.count(world.entities) }}</td>
          <td class="number">{{ world.rate.toFixed(0) }}</td>
          <td class="number">{{ tick(world) }}</td>
          <td class="number">{{ Amount.size(world.bytes) }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.worlds {
  overflow-x: auto;
}

h2 {
  padding: 16px 24px 12px;
  font-size: 14px;
  font-weight: 600;
}

.none {
  padding: 0 24px 18px;
  color: var(--muted);
}

th {
  padding: 0 0 8px 24px;
  font-weight: 400;
  text-align: right;
  white-space: nowrap;
}

td {
  height: 40px;
  padding: 0 0 0 24px;
  border-top: 1px solid var(--line);
  text-align: right;
  white-space: nowrap;
}

th:first-child,
td:first-child {
  text-align: left;
}

th:last-child,
td:last-child {
  padding-right: 24px;
}

tbody tr {
  position: relative;
}

tbody tr:hover {
  background: var(--chip);
}

td button {
  font-weight: 500;
}

td button::after {
  position: absolute;
  inset: 0;
  content: '';
}

@media (max-width: 700px) {
  h2,
  .none,
  th:first-child,
  td:first-child {
    padding-left: 16px;
  }
}
</style>
