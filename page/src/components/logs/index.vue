<script lang="ts" setup>
import { X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

import type { Dated, InspectedLine } from '../../../../src/report/index.ts'
import { useDiary } from '../../stores/diary/index.ts'
import { useInspector } from '../../stores/inspector/index.ts'
import type { LoggedGroup } from '../../types/logged/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import { Download } from '../../utils/download/index.ts'
import Line from '../line/index.vue'
import Search from '../search/index.vue'
import Segments from '../segments/index.vue'

/**
 * Which lines to show
 */
const KINDS: readonly string[] = ['Everything', 'Warnings', 'Errors']

/**
 * How to show them
 */
const FORMS: readonly string[] = ['Each line', 'Grouped']

/**
 * Most rows on the page
 */
const MOST = 300

/**
 * What every process wrote down
 */
const diary = useDiary()
const { lines, moment, missed } = storeToRefs<typeof diary>(diary)

/**
 * What the server says
 */
const inspector = useInspector()
const { only, roster } = storeToRefs<typeof inspector>(inspector)

/**
 * Picked kind of line
 */
const kind = ref<string>('Everything')

/**
 * Picked way to show them
 */
const form = ref<string>('Each line')

/**
 * What to look for
 */
const search = ref<string>('')

/**
 * Key of the picked row, or null
 */
const picked = ref<string | null>(null)

/**
 * Whether there's more than one process to tell apart
 */
const isSpread = computed<boolean>(
  () =>
    (roster.value?.processes.length ?? 0) > 1 ||
    lines.value.some(
      ({ process }): boolean => process !== lines.value[0]?.process,
    ),
)

/**
 * Whether a line is one of the picked kind
 * @param line the line
 */
const isKind = ({ level }: InspectedLine): boolean => {
  if (kind.value === 'Everything') return true

  return level === 'error' || (kind.value === 'Warnings' && level === 'warn')
}

/**
 * Lines that fit, oldest first
 */
const found = computed<readonly Dated<InspectedLine>[]>(() => {
  const text = search.value.trim().toLowerCase()
  return lines.value.filter(
    (line): boolean =>
      diary.isIn(line, only.value) &&
      isKind(line) &&
      `${line.text} ${line.who ?? ''} ${line.from}`
        .toLowerCase()
        .includes(text),
  )
})

/**
 * Rows of the list, newest first
 */
const rows = computed<readonly LoggedGroup[]>(() =>
  form.value === 'Grouped'
    ? diary.group(found.value).slice(0, MOST)
    : found.value
        .slice(-MOST)
        .map((line): LoggedGroup => ({
          key: String(line.id),
          last: line,
          since: line.at,
          count: 1,
        }))
        .reverse(),
)

/**
 * The picked row, or null
 */
const shown = computed<LoggedGroup | null>(
  () => rows.value.find(({ key }): boolean => key === picked.value) ?? null,
)

/**
 * What there is to say under the list
 */
const note = computed<string>(() => {
  if (rows.value.length === 0) {
    return lines.value.length === 0
      ? "Nothing's been logged yet"
      : 'Nothing found'
  }

  return missed.value > 0
    ? `${Amount.count(missed.value)} more came too fast to keep`
    : ''
})

/**
 * Saves the lines that fit
 */
const save = (): void => {
  Download.json('log.json', found.value)
}
</script>

<template>
  <main class="logs" :class="{ split: shown !== null }">
    <section class="list" aria-label="Log">
      <header>
        <Segments
          label="Kind"
          :options="KINDS"
          :picked="kind"
          @pick="kind = $event"
        />
        <Segments
          label="Rows"
          :options="FORMS"
          :picked="form"
          @pick="form = $event"
        />
        <p v-if="moment !== null" class="moment">
          Around {{ new Date(moment).toLocaleTimeString('en-GB') }}
          <button type="button" aria-label="Any time" @click="moment = null">
            <X :size="13" />
          </button>
        </p>
        <button
          type="button"
          class="save"
          :disabled="found.length === 0"
          @click="save"
        >
          Download
        </button>
        <Search v-model="search" label="Text, connection or process" />
      </header>
      <div class="scroll">
        <ul>
          <li
            v-for="row in rows"
            :key="row.key"
            :class="[row.last.level, { picked: row.key === picked }]"
          >
            <button
              type="button"
              :aria-pressed="row.key === picked"
              @click="picked = row.key === picked ? null : row.key"
            >
              <time class="number">{{ Amount.moment(row.last.at) }}</time>
              <span class="level number">{{ row.last.level }}</span>
              <span v-if="isSpread" class="from">{{ row.last.from }}</span>
              <span class="text">{{ row.last.text }}</span>
              <span v-if="row.count > 1" class="number"
                >{{ Amount.count(row.count) }} times</span
              >
              <span v-else-if="row.last.who !== null" class="who number">{{
                row.last.who
              }}</span>
            </button>
          </li>
        </ul>
        <p v-if="note !== ''" class="note">{{ note }}</p>
      </div>
    </section>
    <Line
      v-if="shown !== null"
      class="side"
      :group="shown"
      @close="picked = null"
    />
  </main>
</template>

<style scoped>
.logs {
  display: grid;
  min-height: 0;
  grid-template-columns: minmax(0, 1fr);
}

.split {
  grid-template-columns: minmax(0, 1fr) 440px;
}

.side {
  border-left: 1px solid var(--line);
}

.list {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

header {
  display: flex;
  min-height: 60px;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px 24px;
}

.moment {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 6px;
  padding-left: 10px;
  border: 1px solid var(--fg);
  font-size: 13px;
}

.moment button {
  display: flex;
  width: 26px;
  height: 28px;
  align-items: center;
  justify-content: center;
}

.save {
  margin-left: auto;
  color: var(--muted);
}

.save:hover:not(:disabled) {
  color: var(--fg);
}

.save:disabled {
  color: var(--faint);
}

.scroll {
  min-height: 0;
  flex: 1;
}

li {
  border-top: 1px solid var(--line);
}

li button {
  display: flex;
  width: 100%;
  height: 34px;
  align-items: center;
  gap: 16px;
  padding: 0 24px;
  text-align: left;
}

li:hover {
  background: var(--chip);
}

time,
.level,
.from,
.who {
  flex: none;
  color: var(--faint);
}

.level {
  width: 38px;
}

.from {
  overflow: hidden;
  width: 90px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.text {
  overflow: hidden;
  flex: 1;
  color: var(--muted);
  font: 12px/18px var(--mono);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.error .text,
.warn .text,
.error .level {
  color: var(--fg);
}

.error .level {
  font-weight: 700;
}

.picked,
.picked:hover {
  background: var(--fg);
}

li.picked .text,
li.picked .level,
li.picked span,
li.picked time {
  color: var(--surface);
}

.note {
  padding: 14px 24px;
  border-top: 1px solid var(--line);
  color: var(--muted);
}

@media (max-width: 1000px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }

  .side {
    border-top: 1px solid var(--line);
    border-left: 0;
  }

  .from,
  .who {
    display: none;
  }
}
</style>
