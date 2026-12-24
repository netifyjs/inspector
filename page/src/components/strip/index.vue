<script lang="ts" setup>
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'

import { TickBars } from '../../utils/bars/index.ts'

/**
 * A number and how it got there
 */
type StripProps = {
  /**
   * What it is
   */
  readonly label: string
  /**
   * What a bar is once it's pointed at
   */
  readonly single: string
  /**
   * The number now
   */
  readonly now: number
  /**
   * Line under the number
   */
  readonly note: string
  /**
   * Every value, oldest first
   */
  readonly values: readonly number[]
  /**
   * Writes a value out
   */
  readonly write: (value: number) => string
}

/**
 * Settings from the parent
 */
const props = defineProps<StripProps>()

/**
 * Where the bars are drawn
 */
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

/**
 * Bar under the pointer, counted back from the newest, or null
 */
const hovered = ref<number | null>(null)

/**
 * Bars that fit
 */
const room = ref<number>(1)

/**
 * Tallest bar on show
 */
const top = computed<number>(() =>
  Math.max(0, ...props.values.slice(-Math.max(1, room.value))),
)

/**
 * Value to write out
 */
const shown = computed<number>(() =>
  hovered.value === null
    ? props.now
    : (props.values.at(-1 - hovered.value) ?? props.now),
)

let bars: TickBars | null = null

const draw = (): void => {
  if (bars === null) return

  room.value = bars.room
  bars.draw(props.values, Math.max(1e-6, top.value), hovered.value)
}

const point = (event: PointerEvent): void => {
  const place = bars?.placeOf(event.offsetX) ?? 0
  hovered.value = place < props.values.length ? place : null
}

const sizes = new ResizeObserver(draw)
const theme = new MutationObserver(draw)
const scheme = matchMedia('(prefers-color-scheme: dark)')

onMounted((): void => {
  if (canvas.value === null) return

  bars = new TickBars(canvas.value)
  sizes.observe(canvas.value)
  theme.observe(document.documentElement, { attributeFilter: ['style'] })
  scheme.addEventListener('change', draw)
})

onBeforeUnmount((): void => {
  sizes.disconnect()
  theme.disconnect()
  scheme.removeEventListener('change', draw)
})

watch([(): readonly number[] => props.values, hovered], draw)
</script>

<template>
  <section class="strip" :aria-label="props.label">
    <div class="figure">
      <h2 class="label">{{ hovered === null ? props.label : props.single }}</h2>
      <p class="value">{{ props.write(shown) }}</p>
      <p class="note">{{ props.note }}</p>
    </div>
    <div class="plot">
      <p class="top">{{ props.write(top) }}</p>
      <canvas
        ref="canvas"
        role="img"
        :aria-label="`${props.label} up to ${props.write(top)}`"
        @pointermove="point"
        @pointerleave="hovered = null"
      ></canvas>
    </div>
  </section>
</template>

<style scoped>
.strip {
  display: grid;
  height: 116px;
  grid-template-columns: 200px minmax(0, 1fr);
}

.figure {
  padding: 16px 24px;
  border-right: 1px solid var(--line);
}

.value {
  margin-top: 6px;
  font-size: 24px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 28px;
  white-space: nowrap;
}

.note {
  margin-top: 4px;
  color: var(--faint);
  font: 12px/16px var(--mono);
  white-space: nowrap;
}

.plot {
  position: relative;
  padding: 24px 24px 0;
}

.top {
  position: absolute;
  top: 7px;
  right: 24px;
  left: 24px;
  height: 17px;
  border-bottom: 1px dashed var(--line);
  color: var(--faint);
  font: 11px/14px var(--mono);
}

canvas {
  display: block;
  width: 100%;
  height: 91px;
}

@media (max-width: 600px) {
  .strip {
    grid-template-columns: 150px minmax(0, 1fr);
  }

  .figure {
    padding: 16px;
  }

  .plot {
    padding: 24px 16px 0;
  }

  .top {
    right: 16px;
    left: 16px;
  }
}
</style>
