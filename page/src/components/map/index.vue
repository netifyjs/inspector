<script lang="ts" setup>
import type { ProbedKind, ProbedWorld } from '@netifyjs/protocol'
import { Maximize, Minus, Plus } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { WorldMap } from '../../utils/map/index.ts'
import { Repaint } from '../../utils/repaint/index.ts'
import { MapShape } from '../../utils/shape/index.ts'
import Entity from '../entity/index.vue'

/**
 * A class in the legend
 */
type Entry = {
  /**
   * The class
   */
  readonly kind: ProbedKind
  /**
   * Its corners, or null for a circle
   */
  readonly points: string | null
  /**
   * How many there are
   */
  readonly count: number
  /**
   * Whether players follow entities of it
   */
  readonly isPlayer: boolean
}

/**
 * What the server says, and what's picked
 */
const inspector = useInspector()

/**
 * The parts the map shows
 */
const { hello, live, entity, picked, owners } =
  storeToRefs<typeof inspector>(inspector)

/**
 * Where it's drawn
 */
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')

/**
 * Entity under the pointer, or null
 */
const hovered = ref<number | null>(null)

/**
 * Classes left out
 */
const hidden = ref<ReadonlySet<number>>(new Set<number>())

/**
 * Every class with how many there are
 */
const legend = computed<readonly Entry[]>(() => {
  const places = live.value?.places ?? []
  const counts = new Map<number, number>()
  const followed = new Set<number>()
  for (let index = 0; index < places.length; index += 4) {
    const id = places[index] ?? 0
    const kind = places[index + 1] ?? 0
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
    if (owners.value.has(id)) followed.add(kind)
  }

  return (hello.value?.kinds ?? []).map(
    (kind: ProbedKind, index: number): Entry => ({
      kind,
      points: MapShape.points(index),
      count: counts.get(kind.number) ?? 0,
      isPlayer: followed.has(kind.number),
    }),
  )
})

let map: WorldMap | null = null
let repaint: Repaint | null = null
let request: number | null = null
let moved = false

const plan = (): void => {
  request ??= requestAnimationFrame(draw)
}

const draw = (): void => {
  request = null
  if (map === null) return

  map.draw({
    picked: entity.value,
    hovered: hovered.value,
    player: picked.value?.name ?? null,
    owners: owners.value,
    hidden: hidden.value,
    name: inspector.nameOf,
  })

  if (map.isMoving) plan()
}

const toggle = (kind: number): void => {
  const next = new Set<number>(hidden.value)
  if (!next.delete(kind)) next.add(kind)
  hidden.value = next
}

const press = (event: PointerEvent): void => {
  moved = false
  canvas.value?.setPointerCapture(event.pointerId)
}

const follow = (event: PointerEvent): void => {
  if (event.buttons === 0) {
    hovered.value = map?.closest(event.offsetX, event.offsetY) ?? null
    return
  }

  if (Math.hypot(event.movementX, event.movementY) > 0) moved = true
  map?.drag(event.movementX, event.movementY)
  plan()
}

const pick = (event: MouseEvent): void => {
  if (moved) return

  const id = map?.closest(event.offsetX, event.offsetY) ?? null
  const owner = id === null ? null : (owners.value.get(id) ?? null)
  if (id === null || owner !== null) inspector.pickPlayer(owner)
  else inspector.pickEntity(id)
}

const zoom = (event: WheelEvent): void => {
  map?.zoomAt(Math.exp(-event.deltaY / 400), event.offsetX, event.offsetY)
  plan()
}

const step = (factor: number): void => {
  map?.zoom(factor)
  plan()
}

const reset = (): void => {
  map?.reset()
  plan()
}

onMounted((): void => {
  if (canvas.value === null) return

  map = new WorldMap(canvas.value)
  map.start(inspector.kinds.keys())
  repaint = new Repaint(canvas.value, plan)
  if (live.value !== null) map.show(live.value)
  plan()
})

onBeforeUnmount((): void => {
  if (request !== null) cancelAnimationFrame(request)
  repaint?.end()
})

watch(
  (): string | null => hello.value?.world ?? null,
  (): void => {
    hidden.value = new Set<number>()
    map?.start(inspector.kinds.keys())
    plan()
  },
)

watch(live, (world: ProbedWorld | null): void => {
  if (world !== null) map?.show(world)
  plan()
})

watch([entity, hovered, hidden, picked, owners], plan)
</script>

<template>
  <section class="map" aria-label="Map">
    <header>
      <ul class="scroll">
        <li v-for="entry in legend" :key="entry.kind.number">
          <button
            type="button"
            :aria-pressed="!hidden.has(entry.kind.number)"
            :title="`Show or hide ${entry.kind.name}`"
            @click="toggle(entry.kind.number)"
          >
            <svg
              viewBox="-1.7 -1.7 3.4 3.4"
              :class="{ filled: entry.isPlayer }"
              aria-hidden="true"
            >
              <circle v-if="entry.points === null" r="1" />
              <polygon v-else :points="entry.points" />
            </svg>
            {{ entry.kind.name }}
            <span class="number">{{ Amount.count(entry.count) }}</span>
          </button>
        </li>
      </ul>
      <div class="zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Closer" @click="step(1.5)">
          <Plus :size="15" />
        </button>
        <button type="button" aria-label="Further" @click="step(1 / 1.5)">
          <Minus :size="15" />
        </button>
        <button type="button" aria-label="Whole world" @click="reset">
          <Maximize :size="14" />
        </button>
      </div>
    </header>
    <div class="stage">
      <canvas
        ref="canvas"
        role="img"
        aria-label="Where every entity stands"
        :class="{ pointing: hovered !== null }"
        @pointerdown="press"
        @pointermove="follow"
        @pointerleave="hovered = null"
        @click="pick"
        @wheel.prevent="zoom"
      ></canvas>
      <Entity />
    </div>
    <p v-if="picked === null" class="caption">
      Click a player to see what they see
    </p>
    <p v-else class="caption">
      {{ picked.name }} sees {{ Amount.count(picked.sees) }} of
      {{ Amount.count(live?.size ?? 0) }} entities
      <button type="button" @click="inspector.pickPlayer(null)">
        Show everything
      </button>
    </p>
  </section>
</template>

<style scoped>
.map {
  display: grid;
  min-width: 0;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 48px minmax(0, 1fr) 36px;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 24px 0 14px;
  border-bottom: 1px solid var(--line);
}

ul {
  display: flex;
}

li button {
  display: flex;
  height: 32px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
}

li button:hover {
  background: var(--chip);
}

li .number {
  color: var(--faint);
}

li button[aria-pressed='false'] {
  color: var(--faint);
  text-decoration: line-through;
}

svg {
  overflow: visible;
}

li svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: var(--muted);
  stroke-width: 0.3;
}

li svg.filled {
  fill: var(--fg);
  stroke: var(--fg);
}

li button[aria-pressed='false'] svg {
  opacity: 0.4;
}

.stage {
  position: relative;
  min-height: 0;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: none;
}

canvas:active {
  cursor: grabbing;
}

canvas.pointing {
  cursor: pointer;
}

.zoom {
  display: flex;
  flex: none;
  border: 1px solid var(--edge);
}

.zoom button {
  display: flex;
  width: 30px;
  height: 28px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  transition: color 0.15s;
}

.zoom button + button {
  border-left: 1px solid var(--edge);
}

.zoom button:hover {
  color: var(--fg);
}

button:focus-visible {
  outline-offset: -3px;
}

.caption {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 24px;
  color: var(--muted);
  font-size: 13px;
}

.caption button {
  color: var(--fg);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 1000px) {
  .map {
    grid-template-rows: 48px auto auto;
  }

  header {
    padding: 0 16px 0 6px;
  }

  .caption {
    padding: 10px 16px;
  }

  canvas {
    height: 60dvh;
  }
}
</style>
