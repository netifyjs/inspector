<script lang="ts" setup>
import type { ProbedPacket } from '@netifyjs/protocol'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import type { PlacedConnection } from '../../types/connection/index.ts'
import { Amount } from '../../utils/amount/index.ts'
import Focus from '../focus/index.vue'
import Figures from '../figures/index.vue'
import Past from '../past/index.vue'
import Problems from '../problems/index.vue'
import Strip from '../strip/index.vue'
import Worlds from '../worlds/index.vue'

/**
 * Rows in a list
 */
const FEW = 6

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the page shows
 */
const { report, received, sent, page, hasPackets, isNarrowed, busiest } =
  storeToRefs<typeof inspector>(inspector)

/**
 * Packet classes with the most bytes
 */
const packets = computed<readonly ProbedPacket[]>(() =>
  [...(report.value?.packets ?? [])]
    .sort(
      (left: ProbedPacket, right: ProbedPacket): number =>
        right.bytes - left.bytes,
    )
    .slice(0, FEW),
)

/**
 * Bytes of the largest one
 */
const most = computed<number>(() => Math.max(1, packets.value[0]?.bytes ?? 1))

/**
 * Packets a second one way, or nothing
 * @param direction which way they go
 */
const rate = (direction: 'in' | 'out'): string => {
  if (!hasPackets.value || isNarrowed.value) return ''

  let count = 0
  for (const packet of report.value?.packets ?? []) {
    if (packet.direction === direction) count += packet.count
  }

  return `${Amount.count(Math.round(count))} packets`
}

/**
 * Bytes as a rate
 * @param bytes bytes in a second
 */
const speed = (bytes: number): string => `${Amount.size(bytes)}/s`

/**
 * Whether there are any worlds
 */
const hasWorlds = computed<boolean>(
  () => (report.value?.worlds.length ?? 0) > 0,
)

/**
 * Bytes both ways in a second
 * @param row the connection
 */
const rateOf = ({ received: down, sent: up }: PlacedConnection): number =>
  down + up

/**
 * Bytes of the busiest connection
 */
const top = computed<number>(() =>
  Math.max(1, ...busiest.value.slice(0, 1).map(rateOf)),
)

/**
 * Opens a connection on its page
 * @param row the connection
 */
const show = (row: PlacedConnection): void => {
  inspector.pickConnection(row)
  page.value = 'Connections'
}

/**
 * Opens a packet class on its page
 * @param one the class
 */
const open = (one: ProbedPacket): void => {
  inspector.pickPacket(one)
  page.value = 'Packets'
}
</script>

<template>
  <main class="overview scroll">
    <Figures />
    <Problems />
    <Past />
    <div class="traffic">
      <Strip
        label="Sent"
        single="That second"
        :now="sent.at(-1) ?? 0"
        :note="rate('out')"
        :values="sent"
        :write="speed"
      />
      <Strip
        label="Received"
        single="That second"
        :now="received.at(-1) ?? 0"
        :note="rate('in')"
        :values="received"
        :write="speed"
      />
    </div>
    <div class="halves">
      <Worlds v-if="hasWorlds" />
      <section v-if="hasPackets" aria-labelledby="busiest">
        <h2 id="busiest">Busiest packets <Focus /></h2>
        <p v-if="packets.length === 0" class="none">Nothing's gone by yet</p>
        <ul>
          <li v-for="packet in packets" :key="packet.direction + packet.name">
            <button type="button" @click="open(packet)">
              {{ packet.name }}
            </button>
            <span class="way">{{
              packet.direction === 'in' ? 'received' : 'sent'
            }}</span>
            <span class="bar" aria-hidden="true"
              ><span
                :style="{ width: `${(packet.bytes / most) * 100}%` }"
              ></span
            ></span>
            <span class="number">{{ speed(packet.bytes) }}</span>
          </li>
        </ul>
      </section>
      <section v-if="!hasWorlds || !hasPackets" aria-labelledby="loudest">
        <h2 id="loudest">Busiest connections</h2>
        <p v-if="busiest.length === 0" class="none">Nobody is connected</p>
        <ul>
          <li
            v-for="row in busiest.slice(0, FEW)"
            :key="`${row.process} ${row.id}`"
          >
            <button type="button" @click="show(row)">{{ row.name }}</button>
            <span></span>
            <span class="bar" aria-hidden="true"
              ><span :style="{ width: `${(rateOf(row) / top) * 100}%` }"></span
            ></span>
            <span class="number">{{ speed(rateOf(row)) }}</span>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped>
.traffic,
.halves {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  border-bottom: 1px solid var(--line);
}

.traffic > * + *,
.halves > * + * {
  border-left: 1px solid var(--line);
}

h2 {
  display: flex;
  height: 48px;
  align-items: center;
  gap: 12px;
  padding: 4px 24px 0;
  font-size: 14px;
  font-weight: 600;
}

.none {
  padding: 0 24px 18px;
  color: var(--muted);
}

li {
  position: relative;
  display: grid;
  height: 40px;
  align-items: center;
  grid-template-columns: minmax(0, 1fr) 70px minmax(60px, 160px) 84px;
  gap: 16px;
  padding: 0 24px;
}

li:first-child {
  border-top: 1px solid var(--line);
}

li + li {
  border-top: 1px solid var(--line);
}

li:hover {
  background: var(--chip);
}

li button {
  overflow: hidden;
  font-weight: 500;
  text-align: left;
  text-overflow: ellipsis;
}

li button::after {
  position: absolute;
  inset: 0;
  content: '';
}

.way {
  color: var(--faint);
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

@media (max-width: 1000px) {
  .traffic,
  .halves {
    grid-auto-flow: row;
  }

  .traffic > * + *,
  .halves > * + * {
    border-top: 1px solid var(--line);
    border-left: 0;
  }

  h2,
  .none,
  li {
    padding-right: 16px;
    padding-left: 16px;
  }
}

@media (max-width: 600px) {
  li {
    grid-template-columns: minmax(0, 1fr) 70px 84px;
  }

  .bar {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bar span {
    transition: none;
  }
}
</style>
