<script lang="ts" setup>
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * One cell of the row
 */
type Figure = {
  /**
   * What it is
   */
  readonly name: string
  /**
   * The number
   */
  readonly value: string
  /**
   * Line under it
   */
  readonly note: string
}

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the row shows
 */
const { report, only } = storeToRefs<typeof inspector>(inspector)

/**
 * How many use each kind of connection
 */
const links = computed<string>(() => {
  const { tcp = 0, websocket = 0, udp = 0 } = report.value?.server ?? {}
  const parts = [
    [tcp, 'TCP'],
    [websocket, 'WebSocket'],
    [udp, 'UDP'],
  ] as const

  const used = parts.filter(([count]): boolean => count > 0)
  return used.length === 0
    ? 'nobody yet'
    : used.map(([count, name]): string => `${String(count)} ${name}`).join(', ')
})

/**
 * How many processes the numbers are from
 */
const spread = computed<string>(() => {
  const pids = new Set<string>(
    (report.value?.parts ?? [])
      .filter(({ member }) => only.value === null || member.id === only.value)
      .map(({ member }) => `${member.host} ${String(member.pid)}`),
  )

  return pids.size === 1 ? 'process' : `${String(pids.size)} processes`
})

/**
 * Every cell
 */
const figures = computed<readonly Figure[]>(() => {
  const { server, worlds = [] } = report.value ?? {}
  const entities = worlds.reduce(
    (sum: number, world): number => sum + world.entities,
    0,
  )

  const all: readonly (Figure | null)[] = [
    {
      name: 'Connected',
      value: Amount.count(
        (server?.tcp ?? 0) + (server?.websocket ?? 0) + (server?.udp ?? 0),
      ),
      note: links.value,
    },
    worlds.length === 0
      ? null
      : {
          name: 'Worlds',
          value: Amount.count(worlds.length),
          note: `${Amount.count(entities)} entities`,
        },
    {
      name: 'Processor',
      value: `${((server?.load ?? 0) * 100).toFixed(0)}%`,
      note: 'where 100% is one core',
    },
    {
      name: 'Memory',
      value: Amount.size(server?.memory ?? 0),
      note: `for ${spread.value === 'process' ? 'the whole process' : spread.value}`,
    },
  ]

  return all.filter((one): one is Figure => one !== null)
})
</script>

<template>
  <dl class="figures">
    <div v-for="{ name, value, note } in figures" :key="name">
      <dt class="label">{{ name }}</dt>
      <dd class="value">{{ report === null ? '–' : value }}</dd>
      <dd class="note">{{ report === null ? '' : note }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.figures {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  border-bottom: 1px solid var(--line);
}

.figures div {
  padding: 16px 24px 18px;
}

.figures div + div {
  border-left: 1px solid var(--line);
}

.value {
  margin-top: 6px;
  font-size: 28px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: -0.03em;
  line-height: 32px;
  white-space: nowrap;
}

.note {
  height: 16px;
  margin-top: 4px;
  overflow: hidden;
  color: var(--faint);
  font: 12px/16px var(--mono);
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 700px) {
  .figures {
    grid-auto-flow: row;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .figures div {
    padding: 12px 16px;
  }

  .figures div:nth-child(odd) {
    border-left: 0;
  }

  .figures div:last-child:nth-child(odd) {
    grid-column: span 2;
  }

  .figures div:nth-child(n + 3) {
    border-top: 1px solid var(--line);
  }
}
</style>
