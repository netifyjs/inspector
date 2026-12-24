<script lang="ts" setup>
import { X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import { useInspector } from '../../stores/inspector/index.ts'
import { Amount } from '../../utils/amount/index.ts'

/**
 * What the server says, and what's picked
 */
const inspector = useInspector()

/**
 * The parts the card shows
 */
const { live, entity, kinds, owners } = storeToRefs<typeof inspector>(inspector)

/**
 * The entity right now, or null
 */
const shown = computed(() => live.value?.entity ?? null)

/**
 * Its class, or null
 */
const kind = computed(() => kinds.value.get(shown.value?.kind ?? -1) ?? null)

/**
 * Player it belongs to, or null
 */
const owner = computed(() => owners.value.get(entity.value ?? -1) ?? null)

/**
 * A number without the noise of its encoding
 * @param value the field as text
 */
const tidy = (value: string): string =>
  /^-?\d+\.\d{4,}$/.test(value) ? Number(value).toFixed(3) : value
</script>

<template>
  <section v-if="entity !== null" class="entity" aria-label="Entity">
    <header>
      <h2>
        {{ owner?.name ?? kind?.name ?? 'Entity' }}
        <span class="number"
          ><template v-if="owner !== null">{{
            `${kind?.name ?? ''} `
          }}</template
          >#{{ entity }}</span
        >
      </h2>
      <button
        type="button"
        aria-label="Close"
        @click="inspector.pickEntity(null)"
      >
        <X :size="15" />
      </button>
    </header>
    <p v-if="shown === null || kind === null" class="gone">
      {{ live === null ? 'Looking for it' : 'It left the world' }}
    </p>
    <template v-else>
      <dl class="scroll">
        <div v-for="(field, index) in kind.fields" :key="field">
          <dt>{{ field }}</dt>
          <dd :key="shown.values[index] ?? ''" class="number">
            {{ tidy(shown.values[index] ?? '') }}
          </dd>
        </div>
      </dl>
      <p class="seen">
        Seen by {{ Amount.count(shown.seen) }}
        {{ shown.seen === 1 ? 'player' : 'players' }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.entity {
  position: absolute;
  top: 18px;
  right: 24px;
  display: flex;
  width: 280px;
  max-width: calc(100% - 48px);
  max-height: calc(100% - 90px);
  flex-direction: column;
  border: 1px solid var(--edge);
  background: var(--surface);
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px 0 14px;
  border-bottom: 1px solid var(--edge);
}

h2 {
  font-size: 14px;
  font-weight: 600;
}

h2 .number {
  margin-left: 4px;
  color: var(--faint);
  font-weight: 400;
}

button {
  display: flex;
  width: 36px;
  height: 40px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
}

button:hover {
  color: var(--fg);
}

dl {
  padding: 6px 14px;
}

dl div {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  padding: 5px 0;
}

dt {
  color: var(--muted);
}

dd {
  min-width: 0;
  padding: 0 4px;
  margin-right: -4px;
  animation: changed 0.6s;
  overflow-wrap: anywhere;
  text-align: right;
}

@keyframes changed {
  from {
    background: var(--edge);
  }
}

.seen,
.gone {
  padding: 9px 14px 10px;
  color: var(--faint);
  font: 12px/16px var(--mono);
}

.seen {
  border-top: 1px solid var(--line);
}

@media (max-width: 600px) {
  .entity {
    position: static;
    width: auto;
    max-width: none;
    max-height: none;
    border-width: 1px 0 0;
  }
}
</style>
