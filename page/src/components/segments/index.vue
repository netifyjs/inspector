<script lang="ts" setup>
/**
 * A row of options with one picked
 */
type SegmentsProps = {
  /**
   * Name for screen readers
   */
  readonly label: string
  /**
   * What each option says
   */
  readonly options: readonly string[]
  /**
   * The picked one, or null
   */
  readonly picked: string | null
}

/**
 * Settings from the parent
 */
const props = defineProps<SegmentsProps>()

const emit = defineEmits<
  /**
   * Someone picked an option
   */
  (event: 'pick', option: string) => void
>()
</script>

<template>
  <div class="segments" role="group" :aria-label="props.label">
    <button
      v-for="option in props.options"
      :key="option"
      type="button"
      :aria-pressed="option === props.picked"
      @click="emit('pick', option)"
    >
      {{ option }}
    </button>
  </div>
</template>

<style scoped>
.segments {
  display: flex;
  overflow: auto;
  border: 1px solid var(--edge);
}

button {
  height: 28px;
  padding: 0 12px;
  color: var(--muted);
  font: 12px var(--mono);
  white-space: nowrap;
  transition: color 0.15s;
}

button + button {
  border-left: 1px solid var(--edge);
}

button:hover {
  color: var(--fg);
}

button[aria-pressed='true'] {
  background: var(--fg);
  color: var(--surface);
}

button:focus-visible {
  outline-offset: -3px;
}

button[aria-pressed='true']:focus-visible {
  outline-color: var(--surface);
}
</style>
