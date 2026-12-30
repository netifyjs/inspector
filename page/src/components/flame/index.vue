<script lang="ts" setup>
import { computed, ref, watch } from 'vue'

import type { ProfiledCall } from '../../../../src/report/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * What the graph shows
 */
type FlameProps = {
  /**
   * What called what
   */
  readonly calls: readonly ProfiledCall[]

  /**
   * Milliseconds in all of it
   */
  readonly busy: number
}

/**
 * A call with its place on the page
 */
type Block = {
  /**
   * The call
   */
  readonly call: ProfiledCall

  /**
   * How far down it is
   */
  readonly depth: number

  /**
   * Where it starts, from 0 to 1
   */
  readonly left: number

  /**
   * How wide it is, from 0 to 1
   */
  readonly width: number
}

/**
 * Narrowest block that's worth drawing
 */
const LEAST = 0.002

/**
 * Pixels a row takes
 */
const ROW = 24

const props = defineProps<FlameProps>()

/**
 * Calls it's zoomed in on, outermost first
 */
const path = ref<readonly ProfiledCall[]>([])

/**
 * Block pointed at, or null
 */
const pointed = ref<ProfiledCall | null>(null)

/**
 * Every block on show
 */
const blocks = computed<readonly Block[]>(() => {
  const placed: Block[] = []
  const last = path.value.at(-1)
  const whole = last?.total ?? props.busy
  const place = (
    calls: readonly ProfiledCall[],
    depth: number,
    start: number,
  ): void => {
    let left = start
    for (const call of calls) {
      const width = call.total / whole
      if (width < LEAST) continue

      placed.push({ call, depth, left, width })
      place(call.calls, depth + 1, left)
      left += width
    }
  }

  path.value.slice(0, -1).forEach((call, depth): void => {
    placed.push({ call, depth, left: 0, width: 1 })
  })

  place(
    last === undefined ? props.calls : [last],
    Math.max(0, path.value.length - 1),
    0,
  )

  return placed
})

/**
 * Pixels all rows take
 */
const height = computed<number>(
  () =>
    (Math.max(0, ...blocks.value.map(({ depth }): number => depth)) + 1) * ROW,
)

/**
 * What the pointer is on, in words
 */
const about = computed<string>(() => {
  const call = pointed.value
  if (call === null) return 'Wider is longer. Click a function to zoom in.'

  const share = Amount.share(call.total / Math.max(1e-9, props.busy))
  return [call.name, call.place, Amount.time(call.total), share]
    .filter((part): boolean => part !== '')
    .join('  ')
})

/**
 * Calls down to one, outermost first, or null
 * @param calls where to look
 * @param wanted the one
 */
const find = (
  calls: readonly ProfiledCall[],
  wanted: ProfiledCall,
): readonly ProfiledCall[] | null => {
  for (const call of calls) {
    if (call === wanted) return [call]

    const rest = find(call.calls, wanted)
    if (rest !== null) return [call, ...rest]
  }

  return null
}

/**
 * Zooms in on a call
 * @param call the call
 */
const zoom = (call: ProfiledCall): void => {
  path.value = find(props.calls, call) ?? []
}

watch(
  (): readonly ProfiledCall[] => props.calls,
  (): void => {
    path.value = []
    pointed.value = null
  },
)
</script>

<template>
  <section class="flame" aria-label="Flame graph">
    <p class="about">
      <span>{{ about }}</span>
      <button v-if="path.length > 0" type="button" @click="path = []">
        Show everything
      </button>
    </p>
    <div
      class="blocks"
      :style="{ height: `${height}px` }"
      @pointerleave="pointed = null"
    >
      <button
        v-for="({ call, depth, left, width }, index) in blocks"
        :key="index"
        type="button"
        :style="{
          top: `${depth * ROW}px`,
          left: `${left * 100}%`,
          width: `${width * 100}%`,
        }"
        :aria-label="`${call.name}, ${Amount.time(call.total)}`"
        @click="zoom(call)"
        @focus="pointed = call"
        @pointerenter="pointed = call"
      >
        <span>{{ call.name }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.about {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 24px;
  color: var(--muted);
  font: 12px/18px var(--mono);
}

.about button {
  flex: none;
  border-bottom: 1px solid var(--edge);
  color: var(--fg);
}

.blocks {
  position: relative;
  margin: 0 24px 24px;
}

.blocks button {
  position: absolute;
  overflow: hidden;
  height: 24px;
  border: 1px solid var(--edge);
  margin: 0;
  font: 11px/22px var(--mono);
  text-align: left;
  white-space: nowrap;
}

.blocks span {
  padding: 0 6px;
}

.blocks button:hover,
.blocks button:focus-visible {
  z-index: 1;
  border-color: var(--fg);
  background: var(--fg);
  color: var(--surface);
}
</style>
