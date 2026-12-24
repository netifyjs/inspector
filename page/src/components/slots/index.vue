<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import type { InspectedSlots } from '../../../../src/scaling/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * Slots in every table
 */
const TOTAL = 4096

/**
 * A table and the shards that hold it
 */
type SlotBoard = {
  /**
   * What the table is called
   */
  readonly name: string
  /**
   * Each shard's part
   */
  readonly shares: readonly InspectedSlots[]
  /**
   * What's left over in a few words
   */
  readonly note: string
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
 * Every table
 */
const boards = computed<readonly SlotBoard[]>(() => {
  const tables = new Map<string, InspectedSlots[]>()
  for (const { stats } of parts.value) {
    for (const one of stats.scaling.slots) {
      tables.set(one.name, [...(tables.get(one.name) ?? []), one])
    }
  }

  return [...tables].map(([name, shares]): SlotBoard => {
    const free = shares.reduce(
      (left: number, { held }): number => left - held,
      TOTAL,
    )

    return {
      name,
      shares: shares.toSorted(
        (left, right): number => left.shard - right.shard,
      ),
      note:
        free <= 0
          ? 'All of them have an owner'
          : `${Amount.count(free)} aren't held by a shard on this page`,
    }
  })
})
</script>

<template>
  <section
    v-for="board in boards"
    :key="board.name"
    class="slots"
    :aria-label="`Slots of ${board.name}`"
  >
    <header>
      <h2>Slots of {{ board.name }}</h2>
      <p>{{ board.note }}</p>
    </header>
    <ul>
      <li v-for="one in board.shares" :key="one.shard">
        <span class="name">shard {{ one.shard }}</span>
        <span class="bar" aria-hidden="true"
          ><span :style="{ width: `${(one.held / TOTAL) * 100}%` }"></span
        ></span>
        <span class="number">{{ Amount.count(one.held) }}</span>
        <span class="number moving">{{
          one.moving === 0
            ? 'none moving'
            : `${Amount.count(one.moving)} moving`
        }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.slots {
  border-bottom: 1px solid var(--line);
}

header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 24px 12px;
}

h2 {
  font-size: 14px;
  font-weight: 600;
}

p {
  color: var(--muted);
}

li {
  display: grid;
  height: 40px;
  align-items: center;
  grid-template-columns: 80px minmax(0, 1fr) 60px 96px;
  gap: 16px;
  padding: 0 24px;
  border-top: 1px solid var(--line);
}

.name {
  font-weight: 500;
}

.bar {
  height: 1px;
  background: var(--line);
}

.bar span {
  display: block;
  height: 3px;
  margin-top: -1px;
  background: var(--fg);
  transition: width 0.4s;
}

li .number {
  text-align: right;
}

.moving {
  color: var(--faint);
}

@media (max-width: 700px) {
  header,
  li {
    padding-right: 16px;
    padding-left: 16px;
  }

  li {
    grid-template-columns: 64px minmax(0, 1fr) 48px;
  }

  .moving {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bar span {
    transition: none;
  }
}
</style>
