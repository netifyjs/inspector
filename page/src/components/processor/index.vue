<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref } from 'vue'

import type {
  ProcessProfile,
  ProfiledFunction,
} from '../../../../src/report/index.ts'
import { useDiary } from '../../stores/diary/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { Download } from '../../utils/download/index.ts'
import Flame from '../flame/index.vue'
import Segments from '../segments/index.vue'

/**
 * How long a recording can take, in seconds
 */
const LENGTHS: ReadonlyMap<string, number> = new Map<string, number>([
  ['5 s', 5],
  ['15 s', 15],
  ['30 s', 30],
])

/**
 * Ways to look at a recording
 */
const FORMS: readonly string[] = ['Functions', 'Flame graph']

/**
 * What the server says
 */
const inspector = useInspector()
const { roster, only, connected } = storeToRefs<typeof inspector>(inspector)

/**
 * What every process wrote down
 */
const diary = useDiary()
const { busiest, recording, until, lives } = storeToRefs<typeof diary>(diary)

/**
 * Picked length
 */
const length = ref<string>('5 s')

/**
 * Picked way to look at it
 */
const form = ref<string>('Functions')

/**
 * Number of the picked process, or null
 */
const picked = ref<number | null>(recording.value?.process ?? only.value)

/**
 * What time it is
 */
const now = ref<number>(Date.now())

/**
 * Keeps the time
 */
const timer = setInterval((): void => {
  now.value = Date.now()
}, 200)

onBeforeUnmount((): void => {
  clearInterval(timer)
})

/**
 * Process to record, or null
 */
const target = computed<number | null>(() => {
  const running = roster.value?.processes ?? []
  const isThere = running.some(({ id }): boolean => id === picked.value)
  return isThere ? picked.value : (busiest.value ?? running[0]?.id ?? null)
})

/**
 * The last recording, or null
 */
const profile = computed<ProcessProfile | null>(
  () => recording.value?.profile ?? null,
)

/**
 * What the button says
 */
const action = computed<string>(() => {
  if (until.value === null) return 'Record'

  const left = Math.ceil((until.value - now.value) / 1000)
  return left > 0 ? `Recording, ${String(left)} s left` : 'Adding it up'
})

/**
 * What was recorded, in words
 */
const summary = computed<string>(() => {
  if (profile.value === null || recording.value === null) return ''

  const { busy, length: whole, at } = profile.value
  const name = lives.value.get(recording.value.process)?.name ?? ''
  const time = new Date(at).toLocaleTimeString('en-GB')
  return `${name} at ${time}: busy for ${Amount.time(busy)} of ${Amount.time(whole)}`
})

/**
 * Starts a recording
 */
const record = (): void => {
  if (target.value === null) return

  inspector.record(target.value, LENGTHS.get(length.value) ?? 5)
}

/**
 * Share of the busy time a function took
 * @param one the function
 */
const shareOf = ({ self }: ProfiledFunction): number =>
  self / Math.max(1e-9, profile.value?.busy ?? 0)

/**
 * That share in words
 * @param one the function
 */
const share = (one: ProfiledFunction): string => {
  if (one.self === 0) return '–'

  return shareOf(one) < 0.01 ? '<1%' : Amount.share(shareOf(one))
}

/**
 * Saves the recording for other tools
 */
const save = (): void => {
  const file = profile.value?.file ?? null
  if (file !== null) Download.save('netify.cpuprofile', file)
}
</script>

<template>
  <main class="processor scroll">
    <header>
      <label v-if="(roster?.processes.length ?? 0) > 1">
        <span>Process</span>
        <select
          :value="target"
          @change="picked = Number(($event.target as HTMLSelectElement).value)"
        >
          <option
            v-for="{ id, name } in roster?.processes"
            :key="id"
            :value="id"
          >
            {{ name }}
          </option>
        </select>
      </label>
      <Segments
        label="How long"
        :options="[...LENGTHS.keys()]"
        :picked="length"
        @pick="length = $event"
      />
      <button
        type="button"
        class="record"
        :disabled="!connected || target === null || until !== null"
        @click="record"
      >
        {{ action }}
      </button>
      <p>Recording slows that process down a little until it's done.</p>
    </header>
    <p v-if="profile === null" class="note">
      Record a process to see which functions its processor time goes to.
    </p>
    <p v-else-if="profile.failure !== null" class="note">
      {{ profile.failure }}
    </p>
    <template v-else>
      <div class="result">
        <h2>{{ summary }}</h2>
        <Segments
          label="Look at it as"
          :options="FORMS"
          :picked="form"
          @pick="form = $event"
        />
        <button v-if="profile.file !== null" type="button" @click="save">
          Download for Chrome or VS Code
        </button>
      </div>
      <p v-if="profile.functions.length === 0" class="note">
        It had nothing to do
      </p>
      <Flame
        v-else-if="form === 'Flame graph'"
        :calls="profile.calls"
        :busy="profile.busy"
      />
      <table v-else>
        <thead>
          <tr>
            <th scope="col"><span class="label">Function</span></th>
            <th scope="col"><span class="label">Where</span></th>
            <th scope="col" class="wide">
              <span class="label">Own time</span>
            </th>
            <th scope="col" class="number"><span class="label">Share</span></th>
            <th scope="col" class="number">
              <span class="label">With calls</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(one, index) in profile.functions" :key="index">
            <td class="name">{{ one.name }}</td>
            <td class="place">{{ one.place }}</td>
            <td class="wide">
              <span
                v-if="one.self > 0"
                class="bar"
                :style="{ width: `${shareOf(one) * 100}%` }"
              ></span>
              <span class="number">{{
                one.self === 0 ? '–' : Amount.time(one.self)
              }}</span>
            </td>
            <td class="number">{{ share(one) }}</td>
            <td class="number">{{ Amount.time(one.total) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </main>
</template>

<style scoped>
header,
.result {
  display: flex;
  min-height: 60px;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px 24px;
  border-bottom: 1px solid var(--line);
}

header p {
  color: var(--faint);
}

label {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--muted);
}

select {
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--edge);
  border-radius: 0;
  background: var(--surface);
  color: var(--fg);
  font: 12px var(--mono);
}

.record {
  height: 30px;
  padding: 0 14px;
  background: var(--fg);
  color: var(--surface);
  font-variant-numeric: tabular-nums;
}

.record:disabled {
  background: none;
  box-shadow: inset 0 0 0 1px var(--edge);
  color: var(--muted);
}

.result {
  border-bottom: 0;
}

.result h2 {
  margin-right: auto;
  font-size: 14px;
  font-weight: 600;
}

.result > button {
  border-bottom: 1px solid var(--edge);
}

.result > button:hover {
  border-color: var(--fg);
}

.note {
  padding: 20px 24px;
  color: var(--muted);
}

th {
  padding: 0 0 8px 20px;
  text-align: left;
  white-space: nowrap;
}

td {
  height: 34px;
  padding: 0 0 0 20px;
  border-top: 1px solid var(--line);
  white-space: nowrap;
}

tbody tr:hover {
  background: var(--chip);
}

.name {
  overflow: hidden;
  max-width: 280px;
  font: 500 12px var(--mono);
  text-overflow: ellipsis;
}

.place {
  overflow: hidden;
  max-width: 320px;
  color: var(--muted);
  font: 12px var(--mono);
  text-overflow: ellipsis;
}

.wide {
  position: relative;
  width: 30%;
}

.bar {
  position: absolute;
  bottom: 6px;
  left: 20px;
  height: 3px;
  background: var(--fg);
}

td.wide .bar + .number {
  position: relative;
  top: -3px;
}

td.number,
th.number {
  text-align: right;
}

th:first-child,
td:first-child {
  padding-left: 24px;
}

th:last-child,
td:last-child {
  padding-right: 24px;
}

@media (max-width: 700px) {
  .place,
  th:nth-child(2) {
    display: none;
  }
}
</style>
