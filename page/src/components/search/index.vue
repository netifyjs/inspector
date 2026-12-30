<script lang="ts" setup>
import { Search } from 'lucide-vue-next'

/**
 * What the field says
 */
type SearchProps = {
  /**
   * What to look for
   */
  readonly label: string
}

const props = defineProps<SearchProps>()

/**
 * What was typed
 */
const text = defineModel<string>({ required: true })
</script>

<template>
  <label>
    <Search :size="14" aria-hidden="true" />
    <input
      v-model="text"
      type="search"
      maxlength="200"
      :placeholder="props.label"
      :aria-label="props.label"
    />
  </label>
</template>

<style scoped>
label {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid var(--edge);
  color: var(--faint);
}

label:focus-within {
  border-color: var(--fg);
}

input {
  width: 180px;
  color: var(--fg);
  font-size: 13px;
  outline: none;
}

input::placeholder {
  color: var(--faint);
}
</style>
