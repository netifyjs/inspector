<script lang="ts" setup>
import type { ShardConnection } from '@netifyjs/netify'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import type { InspectedLink } from '../../../../src/scaling/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * What one shard sends another
 */
type LinkCell = {
  /**
   * Shard it goes to
   */
  readonly shard: number
  /**
   * What the cell says
   */
  readonly text: string
  /**
   * Whether the other shard can't be reached
   */
  readonly isDown: boolean
  /**
   * Share of the busiest connection, from 0 to 1
   */
  readonly share: number
}

/**
 * One shard's row
 */
type LinkRow = {
  /**
   * Its link
   */
  readonly link: InspectedLink
  /**
   * What it sends to each shard
   */
  readonly cells: readonly LinkCell[]
}

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * Every process on its own
 */
const { parts } = storeToRefs<typeof inspector>(inspector)

/**
 * Every link in order
 */
const links = computed<readonly InspectedLink[]>(() =>
  parts.value
    .flatMap(({ stats }): readonly InspectedLink[] => stats.scaling.links)
    .toSorted((left, right): number => left.shard - right.shard),
)

/**
 * Every shard anyone knows about
 */
const shards = computed<readonly number[]>(() =>
  [
    ...new Set<number>(
      links.value.flatMap(({ members }): readonly number[] => members),
    ),
  ].toSorted((left: number, right: number): number => left - right),
)

/**
 * Bytes on the busiest connection
 */
const most = computed<number>(() =>
  Math.max(
    1,
    ...links.value.flatMap(({ connections }): number[] =>
      connections.map(({ bytes }): number => bytes),
    ),
  ),
)

/**
 * What a shard sends another
 * @param link the shard's link
 * @param shard the other shard
 */
const cell = (link: InspectedLink, shard: number): LinkCell => {
  const found =
    link.connections.find(
      (one: ShardConnection): boolean => one.shard === shard,
    ) ?? null

  const isDown = found !== null && !found.isConnected && found.failures > 0
  const bytes = found?.bytes ?? 0
  const text =
    found === null
      ? '–'
      : isDown
        ? 'down'
        : found.isConnected
          ? `${Amount.size(bytes)}/s`
          : 'idle'

  return { shard, text, isDown, share: bytes / most.value }
}

/**
 * Every shard's row
 */
const rows = computed<readonly LinkRow[]>(() =>
  links.value.map((link): LinkRow => ({
    link,
    cells: shards.value.map((shard): LinkCell => cell(link, shard)),
  })),
)
</script>

<template>
  <section v-if="rows.length > 0" class="links" aria-labelledby="links">
    <h2 id="links">Links between shards</h2>
    <table>
      <thead>
        <tr class="label">
          <th scope="col">From</th>
          <th v-for="shard in shards" :key="shard" scope="col">
            to shard {{ shard }}
          </th>
          <th scope="col">Messages/s</th>
          <th scope="col">Requests/s</th>
          <th scope="col">Players moved</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ link, cells } in rows" :key="link.shard">
          <th scope="row">shard {{ link.shard }}</th>
          <td
            v-for="one in cells"
            :key="one.shard"
            class="number"
            :class="{ down: one.isDown }"
          >
            {{ one.text }}
            <span
              v-if="one.share > 0"
              class="share"
              aria-hidden="true"
              :style="{ width: `${one.share * 100}%` }"
            ></span>
          </td>
          <td class="number">{{ Amount.count(link.sent) }}</td>
          <td class="number">{{ Amount.count(link.requests) }}</td>
          <td class="number">
            {{ Amount.count(link.moved) }}
            <template v-if="link.departing > 0"
              >, {{ Amount.count(link.departing) }} on the way</template
            >
            <template v-if="link.expired > 0"
              >, {{ Amount.count(link.expired) }} lost</template
            >
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.links {
  overflow-x: auto;
  border-bottom: 1px solid var(--line);
}

h2 {
  padding: 16px 24px 12px;
  font-size: 14px;
  font-weight: 600;
}

thead th {
  padding: 0 14px 8px;
  font-weight: 400;
  text-align: right;
  white-space: nowrap;
}

tbody th {
  font-weight: 500;
}

tbody th,
td {
  position: relative;
  height: 40px;
  padding: 0 14px;
  border-top: 1px solid var(--line);
  text-align: right;
  white-space: nowrap;
}

td + td {
  border-left: 1px solid var(--line);
}

thead th:first-child,
tbody th {
  padding-left: 24px;
  text-align: left;
}

thead th:last-child,
td:last-child {
  padding-right: 24px;
}

.down {
  background: var(--fg);
  color: var(--surface);
}

.share {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 2px;
  background: var(--fg);
  transition: width 0.4s;
}

@media (max-width: 700px) {
  h2,
  thead th:first-child,
  tbody th {
    padding-left: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .share {
    transition: none;
  }
}
</style>
