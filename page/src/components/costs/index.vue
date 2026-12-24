<script lang="ts" setup>
import type { ProbedCost, ProbedWeight } from '@netifyjs/protocol'
import { X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Meter from '../meter/index.vue'
import Segments from '../segments/index.vue'

/**
 * One line of the list
 */
type Line = {
  /**
   * Tells lines apart
   */
  readonly key: string
  /**
   * What it's for
   */
  readonly name: string
  /**
   * Bytes a second
   */
  readonly bytes: number
  /**
   * Whether it's a class or part of one
   */
  readonly isPart: boolean
}

/**
 * Two ways to split the bytes
 */
const VIEWS: readonly string[] = ['Fields', 'Entities']

/**
 * What the server says, and what's picked
 */
const inspector = useInspector()

/**
 * The parts the list shows
 */
const { costs, stats, kinds, picked, entity } =
  storeToRefs<typeof inspector>(inspector)

/**
 * How the bytes are split
 */
const view = ref<string>('Fields')

/**
 * Bytes in all
 */
const total = computed<number>(() =>
  (costs.value?.kinds ?? []).reduce(
    (sum: number, cost: ProbedCost): number => sum + cost.bytes,
    costs.value?.leaves ?? 0,
  ),
)

/**
 * Lines for a class and its fields
 * @param cost what it costs
 */
const split = (cost: ProbedCost): Line[] => {
  const kind = kinds.value.get(cost.kind)
  const key = String(cost.kind)
  const known = cost.fields.reduce(
    (sum: number, bytes: number): number => sum + bytes,
    0,
  )

  const parts = cost.fields.map((bytes: number, index: number): Line => ({
    key: `${key}.${String(index)}`,
    name: kind?.fields[index] ?? '',
    bytes,
    isPart: true,
  }))

  parts.push({
    key: `${key}.ids`,
    name: 'ids and headers',
    bytes: cost.bytes - known,
    isPart: true,
  })

  return [
    { key, name: kind?.name ?? '', bytes: cost.bytes, isPart: false },
    ...parts.sort(
      (left: Line, right: Line): number => right.bytes - left.bytes,
    ),
  ]
}

/**
 * Every class with its fields
 */
const lines = computed<readonly Line[]>(() => {
  const leaves = costs.value?.leaves ?? 0
  const all = (costs.value?.kinds ?? []).flatMap(split)
  if (leaves > 0) {
    all.push({
      key: 'leaves',
      name: 'Going out of view',
      bytes: leaves,
      isPart: false,
    })
  }

  return all
})

/**
 * The entities that cost the most
 */
const heaviest = computed<readonly ProbedWeight[]>(
  () => costs.value?.heaviest ?? [],
)

/**
 * A share of all bytes
 * @param bytes bytes a second
 */
const share = (bytes: number): string => {
  const percent = (bytes / Math.max(1, total.value)) * 100
  return percent > 0 && percent < 1 ? '<1%' : `${percent.toFixed(0)}%`
}
</script>

<template>
  <section class="costs" aria-labelledby="costs">
    <header>
      <div>
        <h2 id="costs">Where the bytes go</h2>
        <p v-if="picked !== null" class="whose">
          {{ picked.name }}
          <button
            type="button"
            aria-label="Back to every player"
            @click="inspector.pickPlayer(null)"
          >
            <X :size="13" />
          </button>
        </p>
        <p v-else class="whose">
          Every player<template v-if="(stats?.sampled ?? 1) > 1"
            >, from 1 in {{ stats?.sampled }} frames</template
          >
        </p>
      </div>
      <Segments
        label="Split by"
        :options="VIEWS"
        :picked="view"
        @pick="view = $event"
      />
    </header>
    <ul v-if="view === 'Fields'" class="scroll">
      <li v-for="line in lines" :key="line.key" :class="{ part: line.isPart }">
        <span class="name">{{ line.name }}</span>
        <span class="number share">{{ share(line.bytes) }}</span>
        <span class="number">{{ Amount.size(line.bytes) }}</span>
        <Meter :share="line.isPart ? line.bytes / Math.max(1, total) : 0" />
      </li>
    </ul>
    <ul v-else class="scroll">
      <li
        v-for="{ id, kind, bytes } in heaviest"
        :key="id"
        class="pickable"
        :class="{ picked: id === entity }"
      >
        <button
          type="button"
          class="name"
          :aria-pressed="id === entity"
          @click="inspector.pickEntity(id === entity ? null : id)"
        >
          {{ inspector.nameOf(id, kind) }}
        </button>
        <span class="number share">{{ share(bytes) }}</span>
        <span class="number">{{ Amount.size(bytes) }}</span>
        <Meter :share="bytes / Math.max(1, heaviest[0]?.bytes ?? 1)" />
      </li>
    </ul>
    <p v-if="lines.length === 0" class="note">Nothing was sent</p>
  </section>
</template>

<style scoped>
.costs {
  display: flex;
  min-height: 0;
  flex-direction: column;
  border-left: 1px solid var(--line);
}

header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 20px 12px;
}

h2 {
  font-size: 14px;
  font-weight: 600;
}

.whose {
  display: flex;
  height: 20px;
  align-items: center;
  gap: 4px;
  color: var(--faint);
  font: 12px/16px var(--mono);
}

.whose button {
  display: flex;
  padding: 3px;
  color: var(--muted);
}

.whose button:hover {
  color: var(--fg);
}

ul {
  min-height: 0;
  flex: 1;
  padding-bottom: 12px;
}

li {
  position: relative;
  display: grid;
  height: 34px;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) 48px 76px;
  margin: 0 20px;
  text-align: right;
}

.name {
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

li:not(.part) .name {
  font-weight: 500;
}

.part .name {
  padding-left: 16px;
  color: var(--muted);
}

.share {
  color: var(--faint);
}

.pickable .name::after {
  position: absolute;
  inset: 0;
  content: '';
}

.pickable:hover .name {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.picked .name {
  font-weight: 600;
}

.note {
  padding: 4px 20px 20px;
  color: var(--faint);
}

@media (max-width: 1000px) {
  .costs {
    border-top: 1px solid var(--line);
    border-left: 0;
  }
}
</style>
