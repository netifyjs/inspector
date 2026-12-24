<script lang="ts" setup>
import { Moon, Sun } from 'lucide-vue-next'
import { ref } from 'vue'

import { Theme, type ThemeName } from '../../utils/theme/index.ts'

/**
 * Light or dark
 */
const theme = ref<ThemeName>(Theme.current)

/**
 * Flips between light and dark
 */
const flip = (): void => {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  Theme.choose(theme.value)
}
</script>

<template>
  <button
    type="button"
    class="appearance"
    aria-label="Switch between light and dark"
    @click="flip"
  >
    <Sun v-if="theme === 'dark'" :size="17" :stroke-width="1.8" />
    <Moon v-else :size="17" :stroke-width="1.8" />
  </button>
</template>

<style scoped>
.appearance {
  display: flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  transition: color 0.15s;
}

.appearance:hover {
  color: var(--fg);
}
</style>
