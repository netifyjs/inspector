<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

import { useDiary } from '../../stores/diary/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import type { Life, Stretch } from '../../types/life/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { Timeline } from '../../utils/timeline/index.ts'
import Segments from '../segments/index.vue'
import Track from '../track/index.vue'

/**
 * How far back it can go, in minutes
 */
const SPANS: ReadonlyMap<string, number> = new Map<string, number>([
  ['5 min', 5],
  ['30 min', 30],
  ['2 hours', 120],
])

/**
 * Numbers with a track of their own
 */
const TRACKS: readonly {
  readonly by: 'load' | 'delay' | 'memory' | 'connections'
  readonly label: string
  readonly least: number
  readonly write: (value: number) => string
}[] = [
  {
    by: 'load',
    label: 'Busiest process',
    least: 1,
    write: (value: number): string => Amount.share(value),
  },
  {
    by: 'delay',
    label: 'Longest wait',
    least: 20,
    write: (value: number): string => Amount.time(value),
  },
  {
    by: 'memory',
    label: 'Memory',
    least: 1,
    write: (value: number): string => Amount.size(value),
  },
  {
    by: 'connections',
    label: 'Connections',
    least: 4,
    write: (value: number): string => Amount.count(value),
  },
]

/**
 * What every process wrote down
 */
const diary = useDiary()
const { lives, latest } = storeToRefs<typeof diary>(diary)

/**
 * What the server says
 */
const inspector = useInspector()
const { only } = storeToRefs<typeof inspector>(inspector)

/**
 * How far back it goes
 */
const span = ref<string>('5 min')

/**
 * How many parts fit
 */
const room = ref<number>(300)

/**
 * Part pointed at, or null
 */
const picked = ref<number | null>(null)

/**
 * Milliseconds on show
 */
const length = computed<number>(() => (SPANS.get(span.value) ?? 5) * 60_000)

/**
 * Processes on show
 */
const shown = computed<readonly Life[]>(() =>
  [...lives.value]
    .filter(
      ([process]): boolean => only.value === null || process === only.value,
    )
    .map(([, life]): Life => life),
)

/**
 * The stretch cut into parts, a second or more each
 */
const parts = computed<readonly Stretch[]>(() => {
  const count = Math.min(room.value, length.value / 1000)
  const width = length.value / count
  const end = Math.ceil((latest.value + 1) / width) * width
  return Timeline.cut(shown.value, end - length.value, end, count)
})

/**
 * Parts something went wrong in
 */
const marks = computed<readonly (readonly [place: number, part: Stretch])[]>(
  () =>
    parts.value.flatMap((part, place): (readonly [number, Stretch])[] =>
      part.errors > 0 || part.closed > 0 ? [[place, part]] : [],
    ),
)

/**
 * What the pointer is on, in words
 */
const about = computed<string>(() => {
  const part = parts.value[picked.value ?? -1]
  if (part === undefined) return 'Click a moment to see its log'

  const time = new Date(part.at).toLocaleTimeString('en-GB')
  return [
    time,
    `${Amount.count(part.errors)} ${part.errors === 1 ? 'error or warning' : 'errors and warnings'}`,
    `${Amount.count(part.closed)} closed`,
  ].join(', ')
})

/**
 * Shows what was logged in a part
 * @param place which part
 */
const visit = (place: number): void => {
  const part = parts.value[place]
  if (part !== undefined) inspector.goBack(part.at)
}
</script>

<template>
  <section class="past" aria-labelledby="past">
    <header>
      <h2 id="past">History</h2>
      <p>{{ about }}</p>
      <Segments
        label="How far back"
        :options="[...SPANS.keys()]"
        :picked="span"
        @pick="span = $event"
      />
    </header>
    <Track
      v-for="{ by, label, least, write } in TRACKS"
      :key="by"
      :label="label"
      :least="least"
      :picked="picked"
      :values="parts.map((part) => part[by])"
      :write="write"
      @pick="visit"
      @point="picked = $event"
      @room="room = $event"
    />
    <p class="ends label" aria-hidden="true">
      <span>{{ span }} ago</span>
      <span>Now</span>
    </p>
    <div class="marks">
      <h3 class="label">Errors and closed</h3>
      <div>
        <span
          v-for="[place, part] in marks"
          :key="part.at"
          :class="{ bad: part.errors > 0 }"
          :style="{ left: `${(place / Math.max(1, parts.length - 1)) * 100}%` }"
        ></span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.past {
  border-bottom: 1px solid var(--line);
}

header {
  display: flex;
  min-height: 52px;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 10px 24px;
}

h2 {
  font-size: 14px;
  font-weight: 600;
}

header p {
  margin-right: auto;
  color: var(--muted);
}

.ends {
  display: flex;
  justify-content: space-between;
  padding: 6px 24px 6px 224px;
  border-top: 1px solid var(--line);
}

.marks {
  display: grid;
  height: 32px;
  align-items: center;
  grid-template-columns: 200px minmax(0, 1fr);
  border-top: 1px solid var(--line);
}

.marks h3 {
  padding: 8px 24px;
  border-right: 1px solid var(--line);
  margin: 0;
  font-weight: 400;
}

.marks div {
  position: relative;
  height: 16px;
  margin: 0 24px;
}

.marks span {
  position: absolute;
  top: 4px;
  width: 7px;
  height: 7px;
  border: 1px solid var(--faint);
  border-radius: 50%;
  margin-left: -3px;
}

.marks .bad {
  z-index: 1;
  border-color: var(--fg);
  background: var(--fg);
}

@media (max-width: 600px) {
  header {
    padding: 10px 16px;
  }

  .ends {
    padding: 6px 16px 6px 146px;
  }

  .marks {
    grid-template-columns: 130px minmax(0, 1fr);
  }

  .marks h3 {
    overflow: hidden;
    padding: 8px 16px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .marks div {
    margin: 0 16px;
  }
}
</style>
