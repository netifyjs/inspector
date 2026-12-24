<script lang="ts" setup>
import type { ProbedHandler } from '@netifyjs/netify'

/**
 * Handlers of a connection
 */
type PipelineProps = {
  /**
   * The handlers, socket end first
   */
  readonly handlers: readonly ProbedHandler[]
}

/**
 * Settings from the parent
 */
const props = defineProps<PipelineProps>()

/**
 * What a handler sees
 * @param handler the handler
 */
const sees = ({ reads, writes }: ProbedHandler): string => {
  if (reads && writes) return 'reads and writes'
  if (reads) return 'reads'

  return writes ? 'writes' : 'events'
}
</script>

<template>
  <section aria-labelledby="pipeline">
    <h3 id="pipeline" class="label">Pipeline</h3>
    <ol>
      <li v-for="handler in props.handlers" :key="handler.name">
        <span class="name">{{ handler.name }}</span>
        <span class="type number">{{
          handler.type === 'Object' ? '' : handler.type
        }}</span>
        <span class="sees">{{ sees(handler) }}</span>
      </li>
    </ol>
    <p v-if="props.handlers.length === 0">It has no handlers</p>
  </section>
</template>

<style scoped>
h3 {
  padding: 28px 24px 10px;
  margin: 0;
  font-weight: 400;
}

ol {
  padding: 0 24px;
  margin: 0;
  list-style: none;
}

li {
  position: relative;
  display: grid;
  min-height: 34px;
  align-items: center;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  padding-left: 20px;
}

li::before {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 3px;
  width: 1px;
  background: var(--edge);
  content: '';
}

li:first-child::before {
  top: 50%;
}

li:last-child::before {
  bottom: 50%;
}

li::after {
  position: absolute;
  top: calc(50% - 4px);
  left: 0;
  width: 7px;
  height: 7px;
  border: 1px solid var(--fg);
  background: var(--surface);
  content: '';
}

.name {
  font-weight: 500;
}

.type {
  overflow: hidden;
  color: var(--faint);
  text-overflow: ellipsis;
}

.sees {
  color: var(--muted);
}

p {
  padding: 0 24px;
  color: var(--muted);
}
</style>
