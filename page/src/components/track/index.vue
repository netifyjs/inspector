<script lang="ts" setup>
import {
  computed,
  onBeforeUnmount,
  onMounted,
  useTemplateRef,
  watch,
} from 'vue'

import { Curve } from '../../utils/curve/index.ts'
import { Repaint } from '../../utils/repaint/index.ts'

/**
 * What the track shows
 */
type TrackProps = {
  /**
   * What's measured
   */
  readonly label: string

  /**
   * Numbers over time, oldest first
   */
  readonly values: readonly (number | null)[]

  /**
   * Smallest number the top edge can be
   */
  readonly least: number

  /**
   * Place of the number pointed at, or null
   */
  readonly picked: number | null

  /**
   * Writes a number down
   */
  readonly write: (value: number) => string
}

const props = defineProps<TrackProps>()

/**
 * What it tells its parent
 */
const emit = defineEmits<{
  (event: 'point', place: number | null): void
  (event: 'pick' | 'room', count: number): void
}>()

/**
 * Where it's drawn
 */
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

/**
 * Number at the top edge
 */
const top = computed<number>(() =>
  Math.max(
    props.least,
    ...props.values.map((value: number | null): number => value ?? 0),
  ),
)

/**
 * The number on show
 */
const shown = computed<string>(() => {
  const value =
    props.picked === null
      ? props.values.findLast((one): boolean => one !== null)
      : props.values[props.picked]

  return value == null ? '–' : props.write(value)
})

/**
 * Draws the line, or null before it's on the page
 */
let curve: Curve | null = null

/**
 * Draws again after changes, or null
 */
let repaint: Repaint | null = null

/**
 * Draws everything
 */
const draw = (): void => {
  if (curve === null) return

  curve.measure()
  emit('room', curve.room)
  curve.draw(props.values, top.value, props.picked)
}

/**
 * Finds the number under the pointer
 * @param event where it is
 */
const placeOf = (event: PointerEvent | MouseEvent): number => {
  const width = canvas.value?.clientWidth ?? 1
  const place = Math.round((event.offsetX / width) * (props.values.length - 1))
  return Math.min(props.values.length - 1, Math.max(0, place))
}

onMounted((): void => {
  if (canvas.value === null) return

  curve = new Curve(canvas.value)
  repaint = new Repaint(canvas.value, draw)
})

onBeforeUnmount((): void => {
  repaint?.end()
})

watch(
  [
    (): readonly (number | null)[] => props.values,
    (): number | null => props.picked,
  ],
  draw,
)
</script>

<template>
  <section class="track" :aria-label="props.label">
    <div class="figure">
      <h3 class="label">{{ props.label }}</h3>
      <p>{{ shown }}</p>
    </div>
    <div class="plot">
      <span class="top">{{ props.write(top) }}</span>
      <canvas
        ref="canvas"
        role="img"
        :aria-label="`${props.label} up to ${props.write(top)}`"
        @pointermove="emit('point', placeOf($event))"
        @pointerleave="emit('point', null)"
        @click="emit('pick', placeOf($event))"
      ></canvas>
    </div>
  </section>
</template>

<style scoped>
.track {
  display: grid;
  height: 76px;
  grid-template-columns: 200px minmax(0, 1fr);
  border-top: 1px solid var(--line);
}

.figure {
  padding: 13px 24px;
  border-right: 1px solid var(--line);
}

h3 {
  margin: 0;
  font-weight: 400;
}

.figure p {
  margin-top: 4px;
  font-size: 18px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: -0.02em;
  line-height: 24px;
}

.plot {
  position: relative;
  padding: 22px 24px 8px;
}

.top {
  position: absolute;
  top: 5px;
  left: 24px;
  color: var(--faint);
  font: 11px/14px var(--mono);
}

canvas {
  display: block;
  width: 100%;
  height: 45px;
  cursor: crosshair;
}

@media (max-width: 600px) {
  .track {
    grid-template-columns: 130px minmax(0, 1fr);
  }

  .figure,
  .plot {
    padding-right: 16px;
    padding-left: 16px;
  }

  .top {
    left: 16px;
  }
}
</style>
